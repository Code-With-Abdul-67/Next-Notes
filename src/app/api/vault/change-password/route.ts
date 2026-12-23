import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { sendVaultChangedEmail } from "@/backend/lib/email";
import {
  canonicalKdf,
  challengeMessage,
  endpointDigest,
  kdfMatches,
  noStore,
  ROTATE_CONFIRM,
  validateChangePayload,
  vaultError,
  verifyChallengeHmac,
  verifySignature,
} from "@/backend/lib/vault";

/** POST /api/vault/change-password: re-wrap the DEK with proof of possession. */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;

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

    const payload = validateChangePayload(body);
    const vault = await prisma.vault.findUnique({ where: { userId } });
    if (!vault) {
      return noStore(NextResponse.json({ error: "Vault not found" }, { status: 404 }));
    }
    if (
      !vault.authPublicKey ||
      !vault.authPrivateKeyWrapped ||
      !vault.authPrivateKeyIv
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
      "change-password",
      canonicalKdf(storedKdf),
      payload.wrappedDek,
      payload.wrappedDekIv,
      ROTATE_CONFIRM,
    ]);
    const message = challengeMessage(payload.challenge, digest);
    if (!(await verifySignature(vault.authPublicKey, payload.signature, message))) {
      return noStore(
        NextResponse.json({ error: "Proof of DEK possession failed." }, { status: 403 })
      );
    }

    const result = await prisma.vault.updateMany({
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
        wrapChangedAt: now,
        challengeNonce: null,
        challengeExpiresAt: null,
      },
    });
    if (result.count !== 1) {
      return noStore(
        NextResponse.json(
          { error: "The vault changed while this request was in flight." },
          { status: 409 }
        )
      );
    }

    let notificationSent = true;
    if (session.user.email) {
      try {
        await sendVaultChangedEmail(session.user.email, "changed");
      } catch (error) {
        notificationSent = false;
        console.error(
          "Vault change email failed:",
          error instanceof Error ? error.message : "unknown"
        );
      }
    }

    return noStore(NextResponse.json({ ok: true, notificationSent }));
  } catch (error) {
    return vaultError(error);
  }
}
