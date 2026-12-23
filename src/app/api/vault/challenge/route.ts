import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import {
  CHALLENGE_RATE_MAX,
  CHALLENGE_RATE_WINDOW_MS,
  CHALLENGE_TTL_MS,
  challengeHmac,
  isPreviousWrapExpired,
  noStore,
  requireSecret,
  vaultError,
} from "@/backend/lib/vault";

/** POST /api/vault/challenge: issue or re-issue a single-use challenge. */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;

  try {
    const vault = await prisma.vault.findUnique({ where: { userId } });
    if (!vault) {
      return noStore(NextResponse.json({ error: "Vault not found" }, { status: 404 }));
    }
    if (!vault.authPublicKey) {
      return noStore(NextResponse.json({ error: "Vault is incomplete" }, { status: 403 }));
    }

    // Fail before any write when the challenge secret is missing.
    requireSecret("VAULT_CHALLENGE_SECRET");

    if (vault.previousWrappedDek && isPreviousWrapExpired(vault.wrapChangedAt)) {
      await prisma.vault.update({
        where: { id: vault.id },
        data: { previousWrappedDek: null, previousWrappedDekIv: null },
      });
    }

    const now = new Date();
    const withinWindow =
      vault.challengeWindowStart !== null &&
      now.getTime() - vault.challengeWindowStart.getTime() < CHALLENGE_RATE_WINDOW_MS;

    if (withinWindow && vault.challengeCount >= CHALLENGE_RATE_MAX) {
      return noStore(
        NextResponse.json(
          { error: "Too many challenge requests. Try again in a minute." },
          { status: 429 }
        )
      );
    }

    const windowStart = withinWindow ? vault.challengeWindowStart! : now;
    const counter = withinWindow ? { increment: 1 } : 1;

    if (
      vault.challengeNonce &&
      vault.challengeExpiresAt &&
      vault.challengeExpiresAt.getTime() > now.getTime()
    ) {
      const hmac = challengeHmac(vault.challengeNonce, vault.challengeExpiresAt);
      await prisma.vault.update({
        where: { id: vault.id },
        data: { challengeWindowStart: windowStart, challengeCount: counter },
      });
      return noStore(
        NextResponse.json({
          nonce: vault.challengeNonce,
          expiresAt: vault.challengeExpiresAt.toISOString(),
          hmac,
        })
      );
    }

    const nonce = randomBytes(32).toString("base64");
    const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
    const hmac = challengeHmac(nonce, expiresAt);
    await prisma.vault.update({
      where: { id: vault.id },
      data: {
        challengeNonce: nonce,
        challengeExpiresAt: expiresAt,
        challengeWindowStart: windowStart,
        challengeCount: counter,
      },
    });

    return noStore(
      NextResponse.json({
        nonce,
        expiresAt: expiresAt.toISOString(),
        hmac,
      })
    );
  } catch (error) {
    return vaultError(error);
  }
}
