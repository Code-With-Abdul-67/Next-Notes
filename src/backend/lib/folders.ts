import { isCiphertextV2 } from "@/frontend/lib/crypto/format";

export const MAX_FOLDER_NAME_LENGTH = 100;
export const MAX_ENCRYPTED_FOLDER_LENGTH = 10_000;

export interface FolderRecordInput {
  name: string;
  encryptedName: string | null;
}

export class FolderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FolderValidationError";
  }
}

export function normalizeEncryptedName(value: unknown, fallback: string | null): string | null {
  if (value === undefined) return fallback;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return null;
  return value;
}

export function sanitizeFolderName(value: unknown): string {
  return typeof value === "string"
    ? value.trim().slice(0, MAX_FOLDER_NAME_LENGTH)
    : "";
}

/**
 * A folder is either plaintext (name, no ciphertext) or a vault folder
 * (empty name, v2 ciphertext). Never both and never neither.
 */
export function validateFolderRecord(record: FolderRecordInput): void {
  if (record.encryptedName) {
    if (record.encryptedName.length > MAX_ENCRYPTED_FOLDER_LENGTH) {
      throw new FolderValidationError("The encrypted folder name is too large.");
    }
    if (!isCiphertextV2(record.encryptedName)) {
      throw new FolderValidationError("A vault folder needs a v2 ciphertext.");
    }
    if (record.name) {
      throw new FolderValidationError("A vault folder must not contain a plaintext name.");
    }
    return;
  }

  if (!record.name) {
    throw new FolderValidationError("A folder needs a name or ciphertext.");
  }
}
