import { buildAad, decryptBytes, encryptBytes } from "@/frontend/lib/crypto/format";

export interface FolderOption {
  id: string;
  name: string;
  color?: string | null;
}

export function folderNameAad(userId: string, folderId: string): Uint8Array {
  return buildAad(["folder", userId, folderId, "name"]);
}

export async function encryptFolderName(
  dek: CryptoKey,
  userId: string,
  folderId: string,
  name: string
): Promise<string> {
  const payload = new Uint8Array(new TextEncoder().encode(JSON.stringify({ name })));
  return encryptBytes(payload, dek, folderNameAad(userId, folderId));
}

export async function decryptFolderName(
  dek: CryptoKey,
  userId: string,
  folderId: string,
  encryptedName: string
): Promise<string> {
  const plaintext = await decryptBytes(
    encryptedName,
    dek,
    folderNameAad(userId, folderId)
  );
  const parsed = JSON.parse(new TextDecoder().decode(plaintext)) as { name?: unknown };
  if (typeof parsed.name !== "string") {
    throw new Error("Invalid folder name payload.");
  }
  return parsed.name;
}
