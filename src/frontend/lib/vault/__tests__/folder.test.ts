import { describe, expect, it } from "vitest";
import { encryptFolderName, decryptFolderName } from "../folder";

async function key() {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
}

describe("vault folder names", () => {
  it("round-trips a folder name with the folder AAD", async () => {
    const dek = await key();
    const encrypted = await encryptFolderName(dek, "user-1", "folder-1", "Work");
    await expect(decryptFolderName(dek, "user-1", "folder-1", encrypted)).resolves.toBe("Work");
  });

  it("fails closed for a different folder id or user", async () => {
    const dek = await key();
    const encrypted = await encryptFolderName(dek, "user-1", "folder-1", "Work");
    await expect(decryptFolderName(dek, "user-1", "folder-2", encrypted)).rejects.toThrow();
    await expect(decryptFolderName(dek, "user-2", "folder-1", encrypted)).rejects.toThrow();
  });
});
