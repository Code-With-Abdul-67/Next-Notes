import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import {
  noStore,
  validateSetupPayload,
  vaultError,
  VAULT_VERSION,
} from "@/backend/lib/vault";

/** POST /api/vault/setup: store metadata only. No password field is accepted. */
export async function POST(request: Request) {
  if (process.env.VAULT_MIGRATION_MODE === "1") {
    return noStore(
      NextResponse.json(
        { error: "Vault setup is temporarily disabled during migration." },
        { status: 503 }
      )
    );
  }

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

    const payload = validateSetupPayload(body);
    const existing = await prisma.vault.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (existing) {
      return noStore(
        NextResponse.json({ error: "A vault already exists." }, { status: 409 })
      );
    }

    await prisma.vault.create({
      data: {
        userId,
        version: VAULT_VERSION,
        kdfAlgo: payload.kdf.algo,
        kdfIterations: payload.kdf.iterations,
        salt: payload.kdf.salt,
        wrappedDek: payload.wrappedDek,
        wrappedDekIv: payload.wrappedDekIv,
        verifierCipher: payload.verifierCipher,
        authPublicKey: payload.authPublicKey,
        authPrivateKeyWrapped: payload.authPrivateKeyWrapped,
        authPrivateKeyIv: payload.authPrivateKeyIv,
        recoveryWrappedDek: payload.recoveryWrappedDek,
        recoveryIv: payload.recoveryIv,
      },
    });

    return noStore(NextResponse.json({ ok: true }));
  } catch (error) {
    return vaultError(error);
  }
}
