import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockOtpError extends Error {
    status: number;
    constructor(message: string, status = 400) {
      super(message);
      this.name = "OtpError";
      this.status = status;
    }
  }
  return {
    getServerSession: vi.fn(),
    deleteUser: vi.fn(),
    consumeOtp: vi.fn(),
    issueOtp: vi.fn(),
    sendEmail: vi.fn(),
    MockOtpError,
  };
});

vi.mock("next-auth/next", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/backend/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/backend/lib/prisma", () => ({
  prisma: { user: { delete: mocks.deleteUser } },
}));
vi.mock("@/backend/lib/otp", () => ({
  consumeOtp: mocks.consumeOtp,
  issueOtp: mocks.issueOtp,
  OtpError: mocks.MockOtpError,
}));
vi.mock("@/backend/lib/email", () => ({
  sendAccountDeletionEmail: mocks.sendEmail,
}));

import { POST as REQUEST_DELETE } from "../delete-request/route";
import { POST as CONFIRM_DELETE } from "../delete-confirm/route";

beforeEach(() => {
  mocks.getServerSession.mockReset();
  mocks.deleteUser.mockReset();
  mocks.consumeOtp.mockReset();
  mocks.issueOtp.mockReset();
  mocks.sendEmail.mockReset();

  mocks.getServerSession.mockResolvedValue({
    user: { id: "u1", email: "u1@example.com" },
  });
  mocks.deleteUser.mockResolvedValue({});
  mocks.consumeOtp.mockResolvedValue(true);
  mocks.issueOtp.mockResolvedValue("123456");
  mocks.sendEmail.mockResolvedValue(undefined);
});

function confirm(body: unknown) {
  return CONFIRM_DELETE(
    new Request("http://localhost/api/user/delete-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

describe("account deletion re-auth", () => {
  it("issues an account_delete code and sends it", async () => {
    const response = await REQUEST_DELETE();
    expect(response.status).toBe(200);
    expect(mocks.issueOtp).toHaveBeenCalledWith("u1@example.com", "account_delete");
    expect(mocks.sendEmail).toHaveBeenCalledWith("u1@example.com", "123456");
  });

  it("requires the typed confirmation", async () => {
    const response = await confirm({ code: "123456" });
    expect(response.status).toBe(400);
    expect(mocks.consumeOtp).not.toHaveBeenCalled();
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("rejects a wrong code", async () => {
    mocks.consumeOtp.mockResolvedValueOnce(false);
    const response = await confirm({ code: "000000", confirm: "DELETE_ACCOUNT" });
    expect(response.status).toBe(403);
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("deletes the user after a valid code", async () => {
    const response = await confirm({ code: "123456", confirm: "DELETE_ACCOUNT" });
    expect(response.status).toBe(200);
    expect(mocks.consumeOtp).toHaveBeenCalledWith(
      "u1@example.com",
      "account_delete",
      "123456"
    );
    expect(mocks.deleteUser).toHaveBeenCalledWith({ where: { email: "u1@example.com" } });
  });

  it("propagates the OTP lockout status", async () => {
    mocks.consumeOtp.mockRejectedValueOnce(new mocks.MockOtpError("Too many", 429));
    const response = await confirm({ code: "000000", confirm: "DELETE_ACCOUNT" });
    expect(response.status).toBe(429);
  });

  it("fails closed when the OTP service is unavailable", async () => {
    mocks.issueOtp.mockRejectedValueOnce(new mocks.MockOtpError("OTP_PEPPER is not configured", 500));
    const response = await REQUEST_DELETE();
    expect(response.status).toBe(500);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
