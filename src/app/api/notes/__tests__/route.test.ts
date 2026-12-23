import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptBytes } from "@/frontend/lib/crypto/format";

const mocks = vi.hoisted(() => {
  const notes = new Map<string, Record<string, unknown>>();
  return {
    notes,
    getServerSession: vi.fn(),
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    findFolder: vi.fn(),
  };
});

vi.mock("next-auth/next", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/backend/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/backend/lib/prisma", () => {
  const prisma = {
    note: {
      create: mocks.create,
      findUnique: mocks.findUnique,
      update: mocks.update,
    },
    folder: {
      findUnique: mocks.findFolder,
    },
  };
  return {
    prisma: {
      ...prisma,
      $transaction: async (fn: (tx: typeof prisma) => unknown) => fn(prisma),
    },
  };
});

import { POST } from "../route";
import { PUT } from "../[id]/route";

let v2: string;

beforeAll(async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
  ]);
  v2 = await encryptBytes(
    new Uint8Array(new TextEncoder().encode("{}")),
    key,
    new Uint8Array()
  );
});

function seed() {
  mocks.notes.set("locked-note", {
    id: "locked-note",
    title: "",
    content: "",
    tags: "",
    encryptedData: v2,
    isLocked: true,
    isPinned: false,
    isDeleted: false,
    color: null,
    userId: "u1",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  mocks.notes.set("plain-note", {
    id: "plain-note",
    title: "plain",
    content: "plain",
    tags: "",
    encryptedData: null,
    isLocked: false,
    isPinned: false,
    isDeleted: false,
    color: null,
    userId: "u1",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

beforeEach(() => {
  mocks.notes.clear();
  mocks.getServerSession.mockReset();
  mocks.create.mockReset();
  mocks.findUnique.mockReset();
  mocks.update.mockReset();
  mocks.findFolder.mockReset();
  mocks.getServerSession.mockResolvedValue({ user: { id: "u1" } });
  mocks.findFolder.mockResolvedValue(null);
  mocks.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
    const note = {
      ...data,
      id: (data.id as string | undefined) ?? "cuid",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    mocks.notes.set(note.id as string, note);
    return note;
  });
  mocks.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
    return mocks.notes.get(where.id) ?? null;
  });
  mocks.update.mockImplementation(
    async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
      const note = { ...(mocks.notes.get(where.id) ?? {}), ...data };
      mocks.notes.set(where.id, note);
      return note;
    }
  );
  seed();
});

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

function put(id: string, body: unknown) {
  return PUT(
    new Request(`http://localhost/api/notes/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  );
}

describe("note invariants", () => {
  it("rejects a locked POST without a UUID", async () => {
    const response = await post({
      isLocked: true,
      encryptedData: v2,
      title: "",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects a locked POST with a non-v2 ciphertext", async () => {
    const response = await post({
      id: randomUUID(),
      isLocked: true,
      encryptedData: "hello",
      title: "",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects plaintext on a locked POST", async () => {
    const response = await post({
      id: randomUUID(),
      isLocked: true,
      encryptedData: v2,
      title: "secret",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects ciphertext on an unlocked POST", async () => {
    const response = await post({
      isLocked: false,
      encryptedData: v2,
      title: "",
      content: "",
    });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates a locked note with a client UUID", async () => {
    const id = randomUUID();
    const response = await post({
      id,
      isLocked: true,
      encryptedData: v2,
      title: "",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(200);
    const note = await response.json();
    expect(note.id).toBe(id);
    expect(note.isLocked).toBe(true);
    expect(note.encryptedData).toBe(v2);
    expect(note.title).toBe("");
  });

  it("maps a note id collision to 409", async () => {
    mocks.create.mockRejectedValueOnce({ code: "P2002" });
    const response = await post({ isLocked: false, title: "x", content: "y" });
    expect(response.status).toBe(409);
  });

  it("rejects locking a plaintext note without ciphertext", async () => {
    const response = await put("plain-note", { isLocked: true });
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects unlocking a locked note while ciphertext remains", async () => {
    const response = await put("locked-note", { isLocked: false });
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("unlocks only when ciphertext is cleared and plaintext is sent", async () => {
    const response = await put("locked-note", {
      isLocked: false,
      encryptedData: null,
      title: "open",
      content: "text",
    });
    expect(response.status).toBe(200);
    const note = await response.json();
    expect(note.isLocked).toBe(false);
    expect(note.encryptedData).toBeNull();
    expect(note.title).toBe("open");
  });

  it("allows a partial pin update on a locked note", async () => {
    const response = await put("locked-note", { isPinned: true });
    expect(response.status).toBe(200);
    const note = await response.json();
    expect(note.isPinned).toBe(true);
    expect(note.isLocked).toBe(true);
    expect(note.encryptedData).toBe(v2);
  });

  it("allows a partial bin update on a locked note", async () => {
    const response = await put("locked-note", { isDeleted: true });
    expect(response.status).toBe(200);
    const note = await response.json();
    expect(note.isDeleted).toBe(true);
    expect(note.isLocked).toBe(true);
  });

  it("rejects a non-v2 ciphertext on a locked PUT", async () => {
    const response = await put("locked-note", { encryptedData: "hello" });
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("locks a note with a full v2 ciphertext and empty plaintext", async () => {
    const response = await put("plain-note", {
      isLocked: true,
      encryptedData: v2,
      title: "",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(200);
    const note = await response.json();
    expect(note.isLocked).toBe(true);
    expect(note.encryptedData).toBe(v2);
    expect(note.title).toBe("");
  });

  it("rejects plaintext on a locked PUT", async () => {
    const response = await put("locked-note", { title: "plain" });
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("allows a full locked PUT with v2 and empty plaintext", async () => {
    const response = await put("locked-note", {
      isLocked: true,
      encryptedData: v2,
      title: "",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(200);
  });

  it("accepts a vault folder for a locked POST", async () => {
    mocks.findFolder.mockResolvedValueOnce({ userId: "u1", encryptedName: v2 });
    const id = randomUUID();
    const response = await post({
      id,
      isLocked: true,
      encryptedData: v2,
      folderId: "folder-1",
      title: "",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ folderId: "folder-1" }),
      })
    );
  });

  it("rejects a plaintext folder for a locked POST", async () => {
    mocks.findFolder.mockResolvedValueOnce({ userId: "u1", encryptedName: null });
    const response = await post({
      id: randomUUID(),
      isLocked: true,
      encryptedData: v2,
      folderId: "folder-1",
      title: "",
      content: "",
      tags: "",
    });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects a vault folder for a plaintext POST", async () => {
    mocks.findFolder.mockResolvedValueOnce({ userId: "u1", encryptedName: v2 });
    const response = await post({
      isLocked: false,
      title: "x",
      content: "y",
      folderId: "folder-1",
    });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects another user's folder", async () => {
    mocks.findFolder.mockResolvedValueOnce({ userId: "u2", encryptedName: v2 });
    const response = await post({
      isLocked: false,
      title: "x",
      content: "y",
      folderId: "folder-1",
    });
    expect(response.status).toBe(404);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("moves a locked note into a vault folder", async () => {
    mocks.findFolder.mockResolvedValueOnce({ userId: "u1", encryptedName: v2 });
    const response = await put("locked-note", { folderId: "folder-1" });
    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ folderId: "folder-1" }),
      })
    );
  });

  it("rejects moving a locked note into a plaintext folder", async () => {
    mocks.findFolder.mockResolvedValueOnce({ userId: "u1", encryptedName: null });
    const response = await put("locked-note", { folderId: "folder-1" });
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
