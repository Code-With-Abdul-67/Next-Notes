import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "../prisma";
import { consumeOtp, issueOtp, otpKey } from "../otp";

const email = `otp-integration-${Date.now()}@example.com`;
const purpose = "vault_delete" as const;
const key = otpKey(email, purpose);

describe.skipIf(!process.env.OTP_INTEGRATION_DB)("otp integration", () => {
  afterAll(async () => {
    await prisma.verificationCode.deleteMany({ where: { email: key } });
    await prisma.$disconnect();
  });

  it("persists wrong attempts and locks after five", async () => {
    const code = await issueOtp(email, purpose);

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      expect(await consumeOtp(email, purpose, "000000")).toBe(false);
      const row = await prisma.verificationCode.findUnique({ where: { email: key } });
      expect(row?.attempts).toBe(attempt);
    }

    await expect(consumeOtp(email, purpose, "000000")).rejects.toMatchObject({ status: 429 });
    const locked = await prisma.verificationCode.findUnique({ where: { email: key } });
    expect(locked?.attempts).toBe(5);

    await expect(consumeOtp(email, purpose, code)).rejects.toMatchObject({ status: 429 });
  });
});
