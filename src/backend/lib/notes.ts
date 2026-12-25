import { isCiphertextV2 } from "@/frontend/lib/crypto/format";

export const MAX_TITLE_LENGTH = 500;
export const MAX_CONTENT_LENGTH = 100_000;
export const MAX_ENCRYPTED_LENGTH = 1_500_000;
export const VALID_COLORS = new Set(["red", "orange", "yellow", "green", "blue", "purple", "pink"]);
export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NoteRecordInput {
  title: string;
  content: string;
  tags: string;
  encryptedData: string | null;
  isLocked: boolean;
}

export class NoteValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NoteValidationError";
  }
}

export class FolderAccessError extends Error {
  constructor(message = "Folder not found.") {
    super(message);
    this.name = "FolderAccessError";
  }
}

export function normalizeEncryptedData(value: unknown, fallback: string | null): string | null {
  if (value === undefined) return fallback;
  if (value === null || value === "") return null;
  if (typeof value !== "string") return null;
  return value;
}

/**
 * Validate the record that will actually be stored. The caller must merge the
 * request with the existing row first, so a partial update cannot bypass the
 * locked-note invariants.
 */
export function validateNoteRecord(record: NoteRecordInput): void {
  if (record.isLocked) {
    if (!record.encryptedData) {
      throw new NoteValidationError("A locked note needs ciphertext.");
    }
    if (record.encryptedData.length > MAX_ENCRYPTED_LENGTH) {
      throw new NoteValidationError("The encrypted note is too large.");
    }
    if (!isCiphertextV2(record.encryptedData)) {
      throw new NoteValidationError("A locked note needs a v2 ciphertext.");
    }
    if (record.title || record.content || record.tags) {
      throw new NoteValidationError("A locked note must not contain plaintext.");
    }
    return;
  }

  if (record.encryptedData) {
    throw new NoteValidationError(
      "An unlocked note must not contain ciphertext. Clear it in the same request."
    );
  }
}
