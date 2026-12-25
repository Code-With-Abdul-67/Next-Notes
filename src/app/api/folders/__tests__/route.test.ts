import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptBytes } from "@/frontend/lib/crypto/format";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("next-auth/next", () => ({ getServerSession: mocks.getServerSession }));
vi.mock("@/backend/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/backend/lib/prisma", () => ({
  prisma: {
    folder: {
      findMany: mocks.findMany,
      create: mocks.create,
      findUnique: mocks.findUnique,
      update: mocks.update,
      delete: mocks.delete,
    },
  },
}));

import { GET, POST } from "../route";
import { DELETE, PATCH } from "../[id]/route";

let v2: string;

beforeAll(async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
  ]);
  v2 = await encryptBytes(
    new Uint8Array(new TextEncoder().encode(JSON.stringify({ name: "Vault" }))),
    key,
    new Uint8Array()
  );
});

beforeEach(() => {
  mocks.getServerSession.mockReset();
  mocks.findMany.mockReset();
  mocks.create.mockReset();
  mocks.findUnique.mockReset();
  mocks.update.mockReset();
  mocks.delete.mockReset();
  mocks.getServerSession.mockResolvedValue({ user: { id: "u1" } });
  mocks.findMany.mockResolvedValue([]);
  mocks.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => data);
  mocks.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => data);
  mocks.delete.mockResolvedValue({});
});

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  );
}

function patch(id: string, body: unknown) {
  return PATCH(
    new Request(`http://localhost/api/folders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) }
  );
}

function del(id: string) {
  return DELETE(new Request(`http://localhost/api/folders/${id}`, { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });
}

describe("folder API", () => {
  it("lists only the current user's folders with no-store", async () => {
    mocks.findMany.mockResolvedValueOnce([{ id: "f1", name: "Work", notes: [] }]);
    const response = await GET(new Request("http://localhost/api/folders"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", isArchived: false },
      include: {
        notes: { where: { isDeleted: false, isArchived: false }, select: { id: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
  });

  it("creates a plaintext folder", async () => {
    const id = randomUUID();
    const response = await post({ id, name: "Work", color: "blue" });
    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith({
      data: { id, userId: "u1", name: "Work", encryptedName: null, color: "blue" },
    });
  });

  it("creates a vault folder with an encrypted name", async () => {
    const id = randomUUID();
    const response = await post({ id, name: "", encryptedName: v2 });
    expect(response.status).toBe(200);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ id, name: "", encryptedName: v2 }),
      })
    );
  });

  it("rejects a folder with both plaintext and ciphertext", async () => {
    const response = await post({ id: randomUUID(), name: "Work", encryptedName: v2 });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects a folder without a client UUID", async () => {
    const response = await post({ id: "not-a-uuid", name: "Work" });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("maps a folder id collision to 409", async () => {
    mocks.create.mockRejectedValueOnce({ code: "P2002" });
    const response = await post({ id: randomUUID(), name: "Work" });
    expect(response.status).toBe(409);
  });

  it("renames an owned plaintext folder", async () => {
    mocks.findUnique.mockResolvedValueOnce({
      id: "f1",
      userId: "u1",
      name: "Old",
      encryptedName: null,
      color: null,
    });
    const response = await patch("f1", { name: "New" });
    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: "f1" },
      data: { name: "New", encryptedName: null, color: null },
    });
  });

  it("hides another user's folder", async () => {
    mocks.findUnique.mockResolvedValueOnce({
      id: "f1",
      userId: "u2",
      name: "Theirs",
      encryptedName: null,
      color: null,
    });
    const response = await patch("f1", { name: "New" });
    expect(response.status).toBe(404);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("rejects mixing plaintext into a vault folder", async () => {
    mocks.findUnique.mockResolvedValueOnce({
      id: "f1",
      userId: "u1",
      name: "",
      encryptedName: v2,
      color: null,
    });
    const response = await patch("f1", { name: "Plain" });
    expect(response.status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("hides another user's folder on delete", async () => {
    mocks.findUnique.mockResolvedValueOnce({
      id: "f1",
      userId: "u2",
      name: "Theirs",
      encryptedName: null,
      color: null,
    });
    const response = await del("f1");
    expect(response.status).toBe(404);
    expect(mocks.delete).not.toHaveBeenCalled();
  });

  it("deletes an owned folder; notes are scattered by the FK", async () => {
    mocks.findUnique.mockResolvedValueOnce({
      id: "f1",
      userId: "u1",
      name: "Work",
      encryptedName: null,
      color: null,
      notes: [],
    });
    const response = await del("f1");
    expect(response.status).toBe(200);
    expect(mocks.delete).toHaveBeenCalledWith({ where: { id: "f1" } });
  });
});
