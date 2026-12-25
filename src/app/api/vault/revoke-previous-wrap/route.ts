import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import {
  canonicalKdf,
  challengeMessage,
  endpointDigest,
  kdfMatches,
  noStore,
  ROTATE_CONFIRM,
  validateChangePayload,
  VaultValidationError,
  vaultError,
  verifyChallengeHmac,
  verifySignature,
} from "@/backend/lib/vault";

/**
 * POST /api/vault/revoke-previous-wrap: clear the grace-window wrap immediately.
 * Requires the same proof of DEK possession as a password change so a stolen
 * session alone cannot remove the owner's rollback path.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;

  try {
    const body = await request.json().catch(() => null);
    if (body && typeof body === "object" && ("password" in body || "newPassword" in body)) {
      throw new VaultValidationError("This endpoint does not accept passwords.", 400);
    }

    const payload = validateChangePayload(body);
    const vault = await prisma.vault.findUnique({ where: { userId } });
    if (!vault) {
      return noStore(NextResponse.json({ error: "Vault not found" }, { status: 404 }));
    }
    if (!vault.authPublicKey) {
      return noStore(NextResponse.json({ error: "Vault is incomplete" }, { status: 403 }));
    }

    const storedKdf = {
      algo: vault.kdfAlgo as "PBKDF2-SHA512",
      iterations: vault.kdfIterations,
      salt: vault.salt,
    };
    if (!kdfMatches(storedKdf, payload.kdf)) {
      throw new VaultValidationError("KDF parameters do not match the vault.", 409);
    }
    if (
      payload.wrappedDek !== vault.wrappedDek ||
      payload.wrappedDekIv !== vault.wrappedDekIv
    ) {
      throw new VaultValidationError("The wrapped DEK does not match the current wrap.", 409);
    }

    const now = new Date();
    if (
      !vault.challengeNonce ||
      !vault.challengeExpiresAt ||
      vault.challengeNonce !== payload.challenge
    ) {
      throw new VaultValidationError("Challenge does not match.", 409);
    }
    if (vault.challengeExpiresAt.getTime() <= now.getTime()) {
      throw new VaultValidationError("Challenge expired.", 403);
    }
    if (!verifyChallengeHmac(payload.challenge, vault.challengeExpiresAt, payload.challengeHmac)) {
      throw new VaultValidationError("Challenge proof failed.", 403);
    }

    const digest = endpointDigest([
      "revoke-previous-wrap",
      canonicalKdf(storedKdf),
      payload.wrappedDek,
      payload.wrappedDekIv,
      ROTATE_CONFIRM,
    ]);
    const message = challengeMessage(payload.challenge, digest);
    if (!(await verifySignature(vault.authPublicKey, payload.signature, message))) {
      throw new VaultValidationError("Signature proof failed.", 403);
    }

    const result = await prisma.vault.updateMany({
      where: {
        id: vault.id,
        challengeNonce: payload.challenge,
        challengeExpiresAt: { gt: now },
        wrapChangedAt: vault.wrapChangedAt,
      },
      data: {
        previousWrappedDek: null,
        previousWrappedDekIv: null,
        challengeNonce: null,
        challengeExpiresAt: null,
      },
    });
    if (result.count !== 1) {
      throw new VaultValidationError("Challenge was already used or the vault changed.", 409);
    }

    return noStore(NextResponse.json({ ok: true }));
  } catch (error) {
    return vaultError(error);
  }
}
