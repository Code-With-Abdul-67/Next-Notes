import { AAD } from "@/frontend/lib/crypto/keys";
import {
  decryptBytes,
  encryptBytes,
  isCiphertextV2,
} from "@/frontend/lib/crypto/format";

export interface NotePayload {
  title: string;
  content: string;
  tags: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Encrypt the complete note payload with the vault DEK. */
export async function encryptNoteV2(
  dek: CryptoKey,
  userId: string,
  noteId: string,
  payload: NotePayload
): Promise<string> {
  const plaintext = encoder.encode(
    JSON.stringify({
      title: payload.title,
      content: payload.content,
      tags: payload.tags,
    })
  );
  return encryptBytes(plaintext, dek, AAD.note(userId, noteId, "note"));
}

/** Decrypt and validate a v2 note payload. Fails closed on non-v2 input. */
export async function decryptNoteV2(
  dek: CryptoKey,
  userId: string,
  noteId: string,
  ciphertext: string
): Promise<NotePayload> {
  if (!isCiphertextV2(ciphertext)) {
    throw new Error("Note is not a v2 ciphertext");
  }
  const plaintext = await decryptBytes(
    ciphertext,
    dek,
    AAD.note(userId, noteId, "note")
  );
  const parsed = JSON.parse(decoder.decode(plaintext)) as Partial<NotePayload>;
  if (
    typeof parsed.title !== "string" ||
    typeof parsed.content !== "string" ||
    typeof parsed.tags !== "string"
  ) {
    throw new Error("Note payload is malformed");
  }
  return { title: parsed.title, content: parsed.content, tags: parsed.tags };
}
