import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { isPreviousWrapExpired, noStore, vaultError } from "@/backend/lib/vault";

/** GET /api/vault/status: read-only metadata for the owner. */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;

  try {
    const vault = await prisma.vault.findUnique({ where: { userId } });
    if (!vault) {
      return noStore(
        NextResponse.json({
          hasVault: false,
          migrationMode: process.env.VAULT_MIGRATION_MODE === "1",
        })
      );
    }

    const expired = isPreviousWrapExpired(vault.wrapChangedAt);

    return noStore(
      NextResponse.json({
        hasVault: true,
        version: vault.version,
        status: vault.status,
        kdf: {
          algo: vault.kdfAlgo,
          iterations: vault.kdfIterations,
          salt: vault.salt,
        },
        wrappedDek: vault.wrappedDek,
        wrappedDekIv: vault.wrappedDekIv,
        verifierCipher: vault.verifierCipher,
        authPublicKey: vault.authPublicKey,
        authPrivateKeyWrapped: vault.authPrivateKeyWrapped,
        authPrivateKeyIv: vault.authPrivateKeyIv,
        recoveryWrappedDek: vault.recoveryWrappedDek,
        recoveryIv: vault.recoveryIv,
        previousWrappedDek: expired ? null : vault.previousWrappedDek,
        previousWrappedDekIv: expired ? null : vault.previousWrappedDekIv,
        wrapChangedAt: vault.wrapChangedAt,
      })
    );
  } catch (error) {
    return vaultError(error);
  }
}
