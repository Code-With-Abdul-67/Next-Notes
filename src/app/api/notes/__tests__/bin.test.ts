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
    findUnique: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
    deleteMany: vi.fn(),
    consumeOtp: vi.fn(),
    issueOtp: vi.fn(),
    sendNoteDeleteEmail: vi.fn(),
    MockOtpError,
  };
});

vi.mock("next-auth/next", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/backend/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/backend/lib/prisma", () => ({
  prisma: {
    note: {
      findUnique: mocks.findUnique,
      delete: mocks.delete,
      count: mocks.count,
      deleteMany: mocks.deleteMany,
    },
  },
}));
vi.mock("@/backend/lib/otp", () => ({
  consumeOtp: mocks.consumeOtp,
  issueOtp: mocks.issueOtp,
  OtpError: mocks.MockOtpError,
}));
vi.mock("@/backend/lib/email", () => ({
  sendNoteDeleteEmail: mocks.sendNoteDeleteEmail,
}));

import { DELETE as DELETE_NOTE } from "../[id]/route";
import { DELETE as EMPTY_BIN } from "../empty-bin/route";
import { POST as NOTE_REQUEST } from "../[id]/delete-request/route";
import { POST as BIN_REQUEST } from "../empty-bin/request/route";

const lockedBin = {
  id: "locked-bin",
  userId: "u1",
  isDeleted: true,
  isLocked: true,
  title: "",
  content: "",
  encryptedData: "v2",
};
const plainBin = {
  id: "plain-bin",
  userId: "u1",
  isDeleted: true,
  isLocked: false,
  title: "Plain",
  content: "Plain",
  encryptedData: null,
};

beforeEach(() => {
  mocks.getServerSession.mockReset();
  mocks.findUnique.mockReset();
  mocks.delete.mockReset();
  mocks.count.mockReset();
  mocks.deleteMany.mockReset();
  mocks.consumeOtp.mockReset();
  mocks.issueOtp.mockReset();
  mocks.sendNoteDeleteEmail.mockReset();

  mocks.getServerSession.mockResolvedValue({ user: { id: "u1", email: "u1@example.com" } });
  mocks.findUnique.mockResolvedValue(lockedBin);
  mocks.delete.mockResolvedValue({});
  mocks.count.mockResolvedValue(2);
  mocks.deleteMany.mockResolvedValue({ count: 1 });
  mocks.consumeOtp.mockResolvedValue(true);
  mocks.issueOtp.mockResolvedValue("123456");
  mocks.sendNoteDeleteEmail.mockResolvedValue(undefined);
});

function deleteNote(id: string, body?: unknown) {
  return DELETE_NOTE(
    new Request(`http://localhost/api/notes/${id}`, {
      method: "DELETE",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }),
    { params: Promise.resolve({ id }) }
  );
}

function emptyBin(body?: unknown) {
  return EMPTY_BIN(
    new Request("http://localhost/api/notes/empty-bin", {
      method: "DELETE",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  );
}

function noteRequest(id: string) {
  return NOTE_REQUEST(
    new Request(`http://localhost/api/notes/${id}/delete-request`, { method: "POST" }),
    { params: Promise.resolve({ id }) }
  );
}

describe("note bin and OTP routes", () => {
  it("deletes a plaintext bin note with the session alone", async () => {
    mocks.findUnique.mockResolvedValueOnce(plainBin);
    const response = await deleteNote("plain-bin");
    expect(response.status).toBe(200);
    expect(mocks.delete).toHaveBeenCalledWith({ where: { id: "plain-bin" } });
  });

  it("refuses a locked bin note without a code", async () => {
    const response = await deleteNote("locked-bin");
    expect(response.status).toBe(409);
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("rejects DELETE_VAULT on the note route", async () => {
    const response = await deleteNote("locked-bin", { confirm: "DELETE_VAULT" });
    expect(response.status).toBe(400);
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("deletes a locked bin note with a valid note_delete code", async () => {
    const response = await deleteNote("locked-bin", {
      code: "123456",
      confirm: "DELETE_NOTE",
    });
    expect(response.status).toBe(200);
    expect(mocks.consumeOtp).toHaveBeenCalledWith("u1@example.com", "note_delete", "123456");
    expect(mocks.delete).toHaveBeenCalledWith({ where: { id: "locked-bin" } });
  });

  it("rejects a wrong locked-note code", async () => {
    mocks.consumeOtp.mockResolvedValueOnce(false);
    const response = await deleteNote("locked-bin", {
      code: "000000",
      confirm: "DELETE_NOTE",
    });
    expect(response.status).toBe(403);
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("propagates the OTP lockout status", async () => {
    mocks.consumeOtp.mockRejectedValueOnce(new mocks.MockOtpError("Too many", 429));
    const response = await deleteNote("locked-bin", {
      code: "000000",
      confirm: "DELETE_NOTE",
    });
    expect(response.status).toBe(429);
  });

  it("refuses permanent deletion before the note is in the bin", async () => {
    mocks.findUnique.mockResolvedValueOnce({ ...plainBin, isDeleted: false });
    const response = await deleteNote("plain-bin");
    expect(response.status).toBe(403);
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("issues a note_delete code only for a locked bin note", async () => {
    const response = await noteRequest("locked-bin");
    expect(response.status).toBe(200);
    expect(mocks.issueOtp).toHaveBeenCalledWith("u1@example.com", "note_delete");
    expect(mocks.sendNoteDeleteEmail).toHaveBeenCalledWith(
      "u1@example.com",
      "123456",
      "note"
    );
  });

  it("does not issue a note_delete code for a plaintext note", async () => {
    mocks.findUnique.mockResolvedValueOnce(plainBin);
    const response = await noteRequest("plain-bin");
    expect(response.status).toBe(400);
    expect(mocks.issueOtp).not.toHaveBeenCalled();
  });

  it("issues an empty_bin code and reports the locked count", async () => {
    const response = await BIN_REQUEST();
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.lockedCount).toBe(2);
    expect(mocks.issueOtp).toHaveBeenCalledWith("u1@example.com", "empty_bin");
  });

  it("rejects a session-only empty bin", async () => {
    const response = await emptyBin();
    expect(response.status).toBe(403);
    expect(mocks.consumeOtp).not.toHaveBeenCalled();
  });

  it("empties only non-locked notes with a valid code", async () => {
    const response = await emptyBin({ code: "123456", confirm: "EMPTY_BIN" });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toEqual({ deleted: 1, lockedCount: 2 });
    expect(mocks.consumeOtp).toHaveBeenCalledWith("u1@example.com", "empty_bin", "123456");
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { userId: "u1", isDeleted: true, isLocked: false },
    });
  });

  it("rejects a wrong empty-bin code", async () => {
    mocks.consumeOtp.mockResolvedValueOnce(false);
    const response = await emptyBin({ code: "000000", confirm: "EMPTY_BIN" });
    expect(response.status).toBe(403);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects DELETE_VAULT on empty-bin", async () => {
    const response = await emptyBin({ code: "123456", confirm: "DELETE_VAULT" });
    expect(response.status).toBe(403);
    expect(mocks.consumeOtp).not.toHaveBeenCalled();
  });
});
