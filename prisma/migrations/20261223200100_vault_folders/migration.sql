-- AlterTable
ALTER TABLE "Folder" ADD COLUMN     "encryptedName" TEXT;

-- AlterTable
ALTER TABLE "VerificationCode" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Vault" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 2,
    "kdfAlgo" TEXT NOT NULL DEFAULT 'PBKDF2-SHA512',
    "kdfIterations" INTEGER NOT NULL,
    "salt" TEXT NOT NULL,
    "wrappedDek" TEXT NOT NULL,
    "wrappedDekIv" TEXT NOT NULL,
    "verifierCipher" TEXT NOT NULL,
    "authPublicKey" TEXT,
    "authPrivateKeyWrapped" TEXT,
    "authPrivateKeyIv" TEXT,
    "recoveryWrappedDek" TEXT,
    "recoveryIv" TEXT,
    "previousWrappedDek" TEXT,
    "previousWrappedDekIv" TEXT,
    "wrapChangedAt" TIMESTAMP(3),
    "challengeNonce" TEXT,
    "challengeExpiresAt" TIMESTAMP(3),
    "challengeWindowStart" TIMESTAMP(3),
    "challengeCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vault_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vault_userId_key" ON "Vault"("userId");

-- AddForeignKey
ALTER TABLE "Vault" ADD CONSTRAINT "Vault_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
