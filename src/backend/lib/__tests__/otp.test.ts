import { beforeEach, describe, expect, it, vi } from "vitest";

interface StoredOtp {
  email: string;
  purpose: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  createdAt: Date;
}

const mocks = vi.hoisted(() => {
  const store = new Map<string, StoredOtp>();
  return {
    store,
    findUnique: vi.fn(),
    upsert: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  };
});

vi.mock("../prisma", () => ({
  prisma: {
    verificationCode: {
      findUnique: mocks.findUnique,
      upsert: mocks.upsert,
      updateMany: mocks.updateMany,
      delete: mocks.delete,
    },
  },
}));

import { consumeOtp, issueOtp, otpKey, OtpError } from "../otp";

function key(email: string, purpose: string) {
  return otpKey(email, purpose as never);
}

describe("otp service", () => {
  beforeEach(() => {
    mocks.store.clear();
    mocks.findUnique.mockImplementation(
      async ({ where }: { where: { email_purpose: { email: string; purpose: string } } }) => {
        const { email, purpose } = where.email_purpose;
        return mocks.store.get(key(email, purpose)) ?? null;
      }
    );
    mocks.upsert.mockImplementation(
      async ({
        where,
        update,
        create,
      }: {
        where: { email_purpose: { email: string; purpose: string } };
        update: Record<string, unknown>;
        create: Record<string, unknown>;
      }) => {
        const { email, purpose } = where.email_purpose;
        const storeKey = key(email, purpose);
        const existing = mocks.store.get(storeKey);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { createdAt: new Date(), ...create } as StoredOtp;
        mocks.store.set(storeKey, row);
        return row;
      }
    );
    mocks.delete.mockImplementation(
      async ({ where }: { where: { email_purpose: { email: string; purpose: string } } }) => {
        const { email, purpose } = where.email_purpose;
        mocks.store.delete(key(email, purpose));
        return {};
      }
    );
    mocks.updateMany.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { email: string; purpose: string; attempts?: { lt: number } };
        data: { attempts: { increment: number } };
      }) => {
        const row = mocks.store.get(key(where.email, where.purpose));
        if (!row) return { count: 0 };
        if (where.attempts && row.attempts >= where.attempts.lt) return { count: 0 };
        row.attempts += data.attempts.increment;
        return { count: 1 };
      }
    );
    process.env.OTP_PEPPER = "test-otp-pepper-".padEnd(32, "x");
  });

  it("stores only a hash and consumes the code once", async () => {
    const code = await issueOtp("a@example.com", "vault_recover");
    expect(code).toMatch(/^\d{6}$/);

    const row = mocks.store.get(key("a@example.com", "vault_recover"));
    expect(row).toBeDefined();
    expect(row?.codeHash).not.toBe(code);

    expect(await consumeOtp("a@example.com", "vault_recover", code)).toBe(true);
    expect(await consumeOtp("a@example.com", "vault_recover", code)).toBe(false);
  });

  it("counts wrong attempts and locks after five without deleting the code", async () => {
    const code = await issueOtp("b@example.com", "vault_reset");
    for (let i = 0; i < 4; i++) {
      expect(await consumeOtp("b@example.com", "vault_reset", "000000")).toBe(false);
    }
    await expect(consumeOtp("b@example.com", "vault_reset", "000000")).rejects.toMatchObject({
      status: 429,
    });
    const row = mocks.store.get(key("b@example.com", "vault_reset"));
    expect(row?.attempts).toBe(5);
    await expect(consumeOtp("b@example.com", "vault_reset", code)).rejects.toMatchObject({
      status: 429,
    });
  });

  it("enforces the 60-second cooldown", async () => {
    await issueOtp("c@example.com", "vault_delete");
    await expect(issueOtp("c@example.com", "vault_delete")).rejects.toMatchObject({
      status: 429,
    });
  });

  it("rejects an expired code", async () => {
    const code = await issueOtp("d@example.com", "vault_recover");
    const row = mocks.store.get(key("d@example.com", "vault_recover"));
    if (row) row.expiresAt = new Date(Date.now() - 1_000);
    expect(await consumeOtp("d@example.com", "vault_recover", code)).toBe(false);
  });

  it("fails closed when OTP_PEPPER is unset", async () => {
    delete process.env.OTP_PEPPER;
    await expect(issueOtp("e@example.com", "vault_recover")).rejects.toBeInstanceOf(OtpError);
  });
});
