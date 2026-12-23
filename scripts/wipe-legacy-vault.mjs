#!/usr/bin/env node
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dryRun = !apply || args.includes("--dry-run");
const willApply = apply && !dryRun;
const expectedDatabase = args
  .find((arg) => arg.startsWith("--database="))
  ?.slice("--database=".length);

const NXV_MAGIC = [0x4e, 0x58, 0x56];
const V1_MIN_BYTES = 44; // 16-byte salt + 12-byte IV + 16-byte tag

function decodeBase64(value) {
  if (typeof value !== "string" || value.length === 0) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) return null;
  try {
    const bytes = Buffer.from(value, "base64");
    return bytes.length > 0 ? bytes : null;
  } catch {
    return null;
  }
}

function isNxv(bytes) {
  return (
    bytes !== null &&
    bytes.length >= NXV_MAGIC.length &&
    NXV_MAGIC.every((byte, index) => bytes[index] === byte)
  );
}

function classify(note) {
  const bytes = decodeBase64(note.encryptedData);
  if (isNxv(bytes)) return "newFormat";
  if (
    bytes !== null &&
    bytes.length >= V1_MIN_BYTES &&
    note.title === "" &&
    note.content === ""
  ) {
    return "v1";
  }
  return "unknown";
}

async function main() {
  const [{ name: database }] = await prisma.$queryRawUnsafe(
    `SELECT current_database() AS name`
  );
  const base = { database, apply, dryRun, expectedDatabase: expectedDatabase ?? null };

  if (willApply && process.env.VAULT_MIGRATION_MODE !== "1") {
    console.log(JSON.stringify({ ...base, error: "Set VAULT_MIGRATION_MODE=1 for --apply." }));
    process.exitCode = 5;
    return;
  }
  if (willApply && !expectedDatabase) {
    console.log(JSON.stringify({ ...base, error: "Pass --database=<name> with --apply." }));
    process.exitCode = 5;
    return;
  }
  if (willApply && expectedDatabase !== database) {
    console.log(JSON.stringify({ ...base, error: "Target database does not match --database." }));
    process.exitCode = 5;
    return;
  }

  const vaultRows = await prisma.vault.count();
  const candidates = await prisma.note.findMany({
    where: { OR: [{ isLocked: true }, { encryptedData: { not: null } }] },
    select: { id: true, title: true, content: true, encryptedData: true, isLocked: true },
  });
  const v1 = candidates.filter((note) => classify(note) === "v1");
  const newFormat = candidates.filter((note) => classify(note) === "newFormat");
  const unknown = candidates.filter((note) => classify(note) === "unknown");
  const v1Locked = v1.filter((note) => note.isLocked).length;
  const v1Unlocked = v1.length - v1Locked;

  const columnRows = await prisma.$queryRawUnsafe(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'User' AND column_name = 'vaultPassword'`
  );
  const hasLegacyColumn = columnRows.length > 0;
  const legacyUsers = hasLegacyColumn
    ? (
        await prisma.$queryRawUnsafe(
          `SELECT count(*)::int AS count FROM "User" WHERE "vaultPassword" IS NOT NULL`
        )
      )[0].count
    : 0;

  const summary = {
    ...base,
    v1: v1.length,
    v1Locked,
    v1Unlocked,
    newFormat: newFormat.length,
    unknown: unknown.length,
    usersWithLegacyPassword: legacyUsers,
    vaultRows,
  };
  console.log(JSON.stringify(summary));

  if (vaultRows > 0) {
    console.error("Refusing: Vault rows exist. The new vault is already in use.");
    process.exitCode = 2;
    return;
  }
  if (newFormat.length > 0) {
    console.error("Refusing: new-format (NXV) notes exist. Refusing to touch a new-vault database.");
    process.exitCode = 3;
    return;
  }
  if (unknown.length > 0) {
    console.error(
      "Refusing: locked or ciphertext rows do not match the legacy v1 shape. Inspect them first."
    );
    process.exitCode = 4;
    return;
  }
  if (dryRun) return;

  if (v1.length === 0 && (!hasLegacyColumn || legacyUsers === 0)) return;

  await prisma.$transaction(async (tx) => {
    if (v1.length > 0) {
      await tx.note.deleteMany({ where: { id: { in: v1.map((note) => note.id) } } });
    }
    if (hasLegacyColumn) {
      await tx.$executeRawUnsafe(
        `UPDATE "User" SET "vaultPassword" = NULL WHERE "vaultPassword" IS NOT NULL`
      );
    }
  });
}

main()
  .catch((error) => {
    console.error("Wipe failed:", error instanceof Error ? error.message : "unknown");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
