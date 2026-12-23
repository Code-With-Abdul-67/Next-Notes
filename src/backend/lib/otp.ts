import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { prisma } from "./prisma";

export type OtpPurpose =
  | "vault_reset"
  | "vault_recover"
  | "vault_delete"
  | "note_delete"
  | "empty_bin"
  | "account_delete";

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export class OtpError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "OtpError";
    this.status = status;
  }
}

function pepper(): string {
  const value = process.env.OTP_PEPPER;
  if (!value || value.length < 32) {
    throw new OtpError("OTP_PEPPER is not configured", 500);
  }
  return value;
}

/** Purpose-scoped key while the legacy VerificationCode table is still email-unique. */
export function otpKey(email: string, purpose: OtpPurpose): string {
  return `${email}#${purpose}`;
}

function codeHash(email: string, purpose: OtpPurpose, code: string): string {
  return createHmac("sha256", pepper())
    .update(`${purpose}:${email}:${code}`)
    .digest("base64");
}

/** Issue a six-digit OTP and store only its HMAC. */
export async function issueOtp(email: string, purpose: OtpPurpose): Promise<string> {
  const key = otpKey(email, purpose);
  const existing = await prisma.verificationCode.findUnique({ where: { email: key } });
  if (existing && Date.now() - existing.createdAt.getTime() < OTP_COOLDOWN_MS) {
    throw new OtpError("Please wait before requesting another code.", 429);
  }

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const hash = codeHash(email, purpose, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await prisma.verificationCode.upsert({
    where: { email: key },
    update: { code: hash, expiresAt, createdAt: new Date(), attempts: 0 },
    create: { email: key, code: hash, expiresAt, attempts: 0 },
  });

  return code;
}

/**
 * Consume an OTP. A wrong code increments a persisted attempt counter outside
 * any wrap transaction; five wrong codes lock the code until a new one is
 * requested. This must never run inside the rewrap transaction, because a
 * rollback would erase the attempt and reopen brute force.
 */
export async function consumeOtp(
  email: string,
  purpose: OtpPurpose,
  code: string
): Promise<boolean> {
  const key = otpKey(email, purpose);
  const row = await prisma.verificationCode.findUnique({ where: { email: key } });
  if (!row) return false;

  if (row.expiresAt.getTime() <= Date.now()) {
    await prisma.verificationCode.delete({ where: { email: key } }).catch(() => {});
    return false;
  }

  if (row.attempts >= MAX_OTP_ATTEMPTS) {
    throw new OtpError("Too many attempts. Request a new code.", 429);
  }

  const expected = Buffer.from(row.code);
  const actual = Buffer.from(codeHash(email, purpose, code));
  const matches = expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!matches) {
    const updated = await prisma.verificationCode.updateMany({
      where: { email: key, attempts: { lt: MAX_OTP_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (updated.count === 0) {
      throw new OtpError("Too many attempts. Request a new code.", 429);
    }
    const after = await prisma.verificationCode.findUnique({ where: { email: key } });
    if (after && after.attempts >= MAX_OTP_ATTEMPTS) {
      throw new OtpError("Too many attempts. Request a new code.", 429);
    }
    return false;
  }

  await prisma.verificationCode.delete({ where: { email: key } });
  return true;
}
