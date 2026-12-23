import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encryptBytes } from "@/frontend/lib/crypto/format";

const dbUrl = process.env.WIPE_INTEGRATION_DB ?? "";
let dbName = "";
try {
  dbName = dbUrl ? new URL(dbUrl).pathname.replace(/^\//, "") : "";
} catch {
  dbName = "";
}
const enabled = Boolean(dbUrl) && /^(next_notes_|.*_test)/.test(dbName);

let prisma: PrismaClient;
const userId = randomUUID();
const email = `wipe-${userId}@example.com`;
const v1Id = randomUUID();
const v1bId = randomUUID();
const unlockedId = randomUUID();
const v2Id = randomUUID();
const v3Id = randomUUID();
const nullId = randomUUID();
const plainId = randomUUID();
const vaultId = randomUUID();

function runWipe(
  args: string[] = [],
  envOverrides: Record<string, string | undefined> = {}
): string {
  return execFileSync(process.execPath, ["scripts/wipe-legacy-vault.mjs", ...args], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: dbUrl,
      VAULT_MIGRATION_MODE: "1",
      ...envOverrides,
    },
    encoding: "utf8",
  });
}

function runWipeFailure(
  args: string[] = [],
  envOverrides: Record<string, string | undefined> = {}
): { status: number; stdout: string } {
  try {
    const stdout = runWipe(args, envOverrides);
    return { status: 0, stdout };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string };
    return { status: failure.status ?? -1, stdout: failure.stdout ?? "" };
  }
}

describe.skipIf(!enabled)("legacy vault wipe", () => {
  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    const [row] = await prisma.$queryRawUnsafe<{ current_database: string }[]>(
      `SELECT current_database() AS current_database`
    );
    expect(row.current_database).toBe(dbName);
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.vault.deleteMany({ where: { userId } });
    await prisma.note.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("deletes only confirmed v1 notes and refuses unsafe rows", async () => {
    const columns = await prisma.$queryRawUnsafe<unknown[]>(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'User' AND column_name = 'vaultPassword'`
    );
    if (columns.length === 0) {
      throw new Error(
        "WIPE_INTEGRATION_DB must point to a pre-drop database with User.vaultPassword."
      );
    }

    await prisma.$executeRaw`
      INSERT INTO "User" ("id", "email", "vaultPassword")
      VALUES (${userId}, ${email}, ${"legacy-hash"})
    `;

    const v1Ciphertext = Buffer.alloc(44, 0x11).toString("base64");
    await prisma.note.create({
      data: {
        id: v1Id,
        title: "",
        content: "",
        encryptedData: v1Ciphertext,
        isLocked: true,
        userId,
      },
    });
    await prisma.note.create({
      data: {
        id: plainId,
        title: "plain",
        content: "plain",
        isLocked: false,
        userId,
      },
    });

    const dry = JSON.parse(runWipe(["--dry-run"]));
    expect(dry).toMatchObject({
      database: dbName,
      apply: false,
      dryRun: true,
      v1: 1,
      v1Locked: 1,
      v1Unlocked: 0,
      newFormat: 0,
      unknown: 0,
      usersWithLegacyPassword: 1,
      vaultRows: 0,
    });
    expect(await prisma.note.count({ where: { userId } })).toBe(2);

    const missingDatabase = runWipeFailure(["--apply"]);
    expect(missingDatabase.status).toBe(5);
    expect(JSON.parse(missingDatabase.stdout)).toMatchObject({
      error: expect.stringContaining("--database"),
    });
    const wrongDatabase = runWipeFailure(["--apply", "--database=not-the-target"]);
    expect(wrongDatabase.status).toBe(5);
    expect(JSON.parse(wrongDatabase.stdout)).toMatchObject({
      error: expect.stringContaining("does not match"),
    });
    const noMode = runWipeFailure(["--apply", `--database=${dbName}`], {
      VAULT_MIGRATION_MODE: "",
    });
    expect(noMode.status).toBe(5);
    expect(JSON.parse(noMode.stdout)).toMatchObject({
      error: expect.stringContaining("VAULT_MIGRATION_MODE"),
    });

    const actual = JSON.parse(runWipe(["--apply", `--database=${dbName}`]));
    expect(actual).toMatchObject({
      database: dbName,
      apply: true,
      dryRun: false,
      v1: 1,
      v1Locked: 1,
      v1Unlocked: 0,
    });
    expect(await prisma.note.count({ where: { id: v1Id } })).toBe(0);
    expect(await prisma.note.count({ where: { id: plainId } })).toBe(1);

    const rows = await prisma.$queryRaw<{ legacy: string | null }[]>`
      SELECT "vaultPassword" AS legacy FROM "User" WHERE id = ${userId}
    `;
    expect(rows[0]?.legacy).toBeNull();

    const second = JSON.parse(runWipe(["--dry-run"]));
    expect(second).toMatchObject({
      v1: 0,
      v1Locked: 0,
      v1Unlocked: 0,
      newFormat: 0,
      unknown: 0,
      usersWithLegacyPassword: 0,
    });

    await prisma.note.create({
      data: {
        id: unlockedId,
        title: "",
        content: "",
        encryptedData: v1Ciphertext,
        isLocked: false,
        userId,
      },
    });
    const unlockedDry = JSON.parse(runWipe(["--dry-run"]));
    expect(unlockedDry).toMatchObject({ v1: 1, v1Locked: 0, v1Unlocked: 1 });
    JSON.parse(runWipe(["--apply", `--database=${dbName}`]));
    expect(await prisma.note.count({ where: { id: unlockedId } })).toBe(0);

    await prisma.note.create({
      data: {
        id: nullId,
        title: "plain",
        content: "plain",
        encryptedData: null,
        isLocked: true,
        userId,
      },
    });
    const nullRefusal = runWipeFailure(["--dry-run"]);
    expect(nullRefusal.status).toBe(4);
    expect(JSON.parse(nullRefusal.stdout)).toMatchObject({ v1: 0, unknown: 1 });
    expect(await prisma.note.count({ where: { id: nullId } })).toBe(1);
    await prisma.note.delete({ where: { id: nullId } });

    await prisma.$executeRaw`
      INSERT INTO "Vault" ("id", "userId", "kdfIterations", "salt", "wrappedDek", "wrappedDekIv", "verifierCipher", "updatedAt")
      VALUES (${vaultId}, ${userId}, ${1000000}, ${"salt"}, ${"wrapped"}, ${"iv"}, ${"verifier"}, NOW())
    `;
    const vaultRefusal = runWipeFailure(["--dry-run"]);
    expect(vaultRefusal.status).toBe(2);
    expect(JSON.parse(vaultRefusal.stdout)).toMatchObject({ vaultRows: 1 });
    expect(await prisma.note.count({ where: { id: plainId } })).toBe(1);
    await prisma.vault.delete({ where: { id: vaultId } });

    await prisma.note.create({
      data: {
        id: v1bId,
        title: "",
        content: "",
        encryptedData: v1Ciphertext,
        isLocked: true,
        userId,
      },
    });
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
      "encrypt",
    ]);
    const v2Ciphertext = await encryptBytes(
      new Uint8Array(new TextEncoder().encode("vault payload")),
      key,
      new Uint8Array(new TextEncoder().encode("aad"))
    );
    await prisma.note.create({
      data: {
        id: v2Id,
        title: "",
        content: "",
        encryptedData: v2Ciphertext,
        isLocked: true,
        userId,
      },
    });

    const mixed = runWipeFailure(["--dry-run"]);
    expect(mixed.status).toBe(3);
    expect(JSON.parse(mixed.stdout)).toMatchObject({ v1: 1, newFormat: 1 });
    expect(await prisma.note.count({ where: { id: v1bId } })).toBe(1);

    await prisma.note.delete({ where: { id: v2Id } });
    const v3Ciphertext = Buffer.concat([
      Buffer.from([0x4e, 0x58, 0x56, 0x03, 0x00]),
      Buffer.alloc(12),
      Buffer.alloc(16),
    ]).toString("base64");
    await prisma.note.create({
      data: {
        id: v3Id,
        title: "",
        content: "",
        encryptedData: v3Ciphertext,
        isLocked: true,
        userId,
      },
    });
    const v3Refusal = runWipeFailure(["--dry-run"]);
    expect(v3Refusal.status).toBe(3);
    expect(JSON.parse(v3Refusal.stdout)).toMatchObject({ newFormat: 1 });
    expect(await prisma.note.count({ where: { id: v3Id } })).toBe(1);
  });
});
