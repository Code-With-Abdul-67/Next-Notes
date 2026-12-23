/**
 * NEXT Notes ciphertext format v2.
 *
 * Layout (base64-encoded after packing):
 *   [ MAGIC "NXV" (3) | VERSION=2 (1) | FLAGS (1) | IV (12) | AES-GCM ciphertext + 16-byte tag ]
 *
 * The 5-byte header is authenticated as part of AES-GCM additionalData, together
 * with the caller's domain-separated AAD. Any header or AAD change fails decryption.
 * The 33-byte floor admits a zero-length plaintext; readability requires a
 * decrypt attempt, not just isCiphertextV2.
 */

const MAGIC = new Uint8Array([0x4e, 0x58, 0x56]); // "NXV"
const VERSION = 2;
const FLAGS = 0;
const HEADER_LEN = 5;
const IV_LEN = 12;
const TAG_LEN = 16;
const MIN_CIPHERTEXT_BYTES = HEADER_LEN + IV_LEN + TAG_LEN; // 33
const HEADER = new Uint8Array([...MAGIC, VERSION, FLAGS]);

/** Convert bytes to base64 without spreading a large array into the call stack. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Decode base64. Throws on invalid input. */
export function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Length-prefixed canonical AAD. Each part is encoded as
 *   u32 big-endian byte length || UTF-8 bytes
 * so ["ab","c"] and ["a","bc"] cannot collide.
 */
export function buildAad(parts: readonly string[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const encoded = parts.map((part) => encoder.encode(part));
  const total = encoded.reduce((sum, part) => sum + 4 + part.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  const view = new DataView(out.buffer);
  let offset = 0;
  for (const part of encoded) {
    view.setUint32(offset, part.length, false);
    offset += 4;
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function concat(left: Uint8Array, right: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(left.length + right.length));
  out.set(left, 0);
  out.set(right, left.length);
  return out;
}

/** Encrypt bytes and return a v2 base64 ciphertext. */
export async function encryptBytes(
  plaintext: Uint8Array<ArrayBuffer>,
  key: CryptoKey,
  aad: Uint8Array
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: concat(HEADER, aad) },
      key,
      plaintext
    )
  );

  const out = new Uint8Array(HEADER_LEN + IV_LEN + ciphertext.length);
  out.set(HEADER, 0);
  out.set(iv, HEADER_LEN);
  out.set(ciphertext, HEADER_LEN + IV_LEN);
  return toBase64(out);
}

/** Decrypt a v2 base64 ciphertext. Fails closed on malformed or tampered input. */
export async function decryptBytes(
  value: string,
  key: CryptoKey,
  aad: Uint8Array
): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = fromBase64(value);
  if (bytes.length < MIN_CIPHERTEXT_BYTES) {
    throw new Error("Ciphertext is too short");
  }
  if (bytes[0] !== MAGIC[0] || bytes[1] !== MAGIC[1] || bytes[2] !== MAGIC[2]) {
    throw new Error("Not a NEXT Notes ciphertext");
  }
  if (bytes[3] !== VERSION) {
    throw new Error(`Unsupported ciphertext version ${bytes[3]}`);
  }
  if (bytes[4] !== FLAGS) {
    throw new Error("Unsupported ciphertext flags");
  }

  const header = bytes.slice(0, HEADER_LEN);
  const iv = bytes.slice(HEADER_LEN, HEADER_LEN + IV_LEN);
  const ciphertext = bytes.slice(HEADER_LEN + IV_LEN);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: concat(header, aad) },
    key,
    ciphertext
  );
  return new Uint8Array(plaintext);
}

/**
 * True only for a structurally valid v2 ciphertext: base64-decodable, at least
 * 33 bytes, and starting with "NXV" + version 2. Null, short, and undecodable
 * values are false.
 */
export function isCiphertextV2(value: string): boolean {
  if (typeof value !== "string" || value.length === 0) return false;
  let bytes: Uint8Array;
  try {
    bytes = fromBase64(value);
  } catch {
    return false;
  }
  return (
    bytes.length >= MIN_CIPHERTEXT_BYTES &&
    bytes[0] === MAGIC[0] &&
    bytes[1] === MAGIC[1] &&
    bytes[2] === MAGIC[2] &&
    bytes[3] === VERSION &&
    bytes[4] === FLAGS
  );
}
