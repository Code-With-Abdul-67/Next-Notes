import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { sendVaultChangedEmail } from "@/backend/lib/email";
import { consumeOtp } from "@/backend/lib/otp";
import {
  canonicalKdf,
  challengeMessage,
  endpointDigest,
  kdfMatches,
  noStore,
  ROTATE_CONFIRM,
  validateRecoverPayload,
  VaultValidationError,
  vaultError,
  verifyChallengeHmac,
  verifySignature,
} from "@/backend/lib/vault";

/** POST /api/vault/recover: rotate the wrap with a recovery key and OTP. */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.email) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  const email = session.user.email;

  try {
    const body = await request.json().catch(() => null);
    if (body && typeof body === "object" && ("password" in body || "newPassword" in body)) {
      return noStore(
        NextResponse.json(
          { error: "The server does not accept a vault password." },
          { status: 400 }
        )
      );
    }

    const payload = validateRecoverPayload(body);
    const vault = await prisma.vault.findUnique({ where: { userId } });
    if (!vault) {
      return noStore(NextResponse.json({ error: "Vault not found" }, { status: 404 }));
    }
    if (
      !vault.authPublicKey ||
      !vault.authPrivateKeyWrapped ||
      !vault.authPrivateKeyIv ||
      !vault.recoveryWrappedDek ||
      !vault.recoveryIv
    ) {
      return noStore(
        NextResponse.json({ error: "Vault is incomplete" }, { status: 403 })
      );
    }

    const storedKdf = {
      algo: vault.kdfAlgo,
      iterations: vault.kdfIterations,
      salt: vault.salt,
    };
    if (!kdfMatches(storedKdf, payload.kdf)) {
      return noStore(
        NextResponse.json(
          { error: "KDF parameters are immutable for this vault." },
          { status: 409 }
        )
      );
    }

    const now = new Date();
    if (
      !vault.challengeNonce ||
      !vault.challengeExpiresAt ||
      vault.challengeNonce !== payload.challenge
    ) {
      return noStore(
        NextResponse.json({ error: "Challenge is invalid or already used." }, { status: 409 })
      );
    }
    if (vault.challengeExpiresAt.getTime() <= now.getTime()) {
      return noStore(
        NextResponse.json({ error: "Challenge has expired." }, { status: 403 })
      );
    }
    if (!verifyChallengeHmac(payload.challenge, vault.challengeExpiresAt, payload.challengeHmac)) {
      return noStore(
        NextResponse.json({ error: "Challenge signature is invalid." }, { status: 403 })
      );
    }

    const digest = endpointDigest([
      "recover",
      canonicalKdf(storedKdf),
      payload.wrappedDek,
      payload.wrappedDekIv,
      payload.recoveryWrappedDek,
      payload.recoveryIv,
      ROTATE_CONFIRM,
    ]);
    const message = challengeMessage(payload.challenge, digest);
    if (!(await verifySignature(vault.authPublicKey, payload.signature, message))) {
      return noStore(
        NextResponse.json({ error: "Proof of DEK possession failed." }, { status: 403 })
      );
    }

    const otpOk = await consumeOtp(email, "vault_recover", payload.code);
    if (!otpOk) {
      return noStore(
        NextResponse.json({ error: "Invalid or expired recovery code." }, { status: 403 })
      );
    }

    await prisma.$transaction(async (tx) => {
      const result = await tx.vault.updateMany({
        where: {
          id: vault.id,
          challengeNonce: payload.challenge,
          challengeExpiresAt: { gt: now },
          wrapChangedAt: vault.wrapChangedAt,
        },
        data: {
          previousWrappedDek: vault.wrappedDek,
          previousWrappedDekIv: vault.wrappedDekIv,
          wrappedDek: payload.wrappedDek,
          wrappedDekIv: payload.wrappedDekIv,
          recoveryWrappedDek: payload.recoveryWrappedDek,
          recoveryIv: payload.recoveryIv,
          wrapChangedAt: now,
          challengeNonce: null,
          challengeExpiresAt: null,
        },
      });
      if (result.count !== 1) {
        throw new VaultValidationError(
          "The recovery code was used and the vault changed. Request a new code.",
          409
        );
      }
    });

    let notificationSent = true;
    try {
      await sendVaultChangedEmail(email, "recovered");
    } catch (error) {
      notificationSent = false;
      console.error(
        "Vault recovery email failed:",
        error instanceof Error ? error.message : "unknown"
      );
    }

    return noStore(NextResponse.json({ ok: true, notificationSent }));
  } catch (error) {
    return vaultError(error);
  }
}
