/**
 * Vault key hierarchy.
 *
 * password -> KEK (PBKDF2-SHA512, 1M, non-extractable)
 *          -> wraps a random AES-256-GCM DEK
 *          -> the DEK wraps the ECDSA auth private key and the recovery key wraps the DEK
 *
 * The server receives only salt/KDF parameters, wrapped keys, the auth public key,
 * and the verifier cipher. It never receives the password, the recovery key, the
 * raw DEK, or the auth private key.
 */

import { buildAad, decryptBytes, encryptBytes, fromBase64, toBase64 } from "./format";

export const KDF_ALGO = "PBKDF2-SHA512" as const;
export const KDF_ITERATIONS = 1_000_000;
export const KDF_MIN_ITERATIONS = 1_000_000;
export const KDF_MAX_ITERATIONS = 2_000_000;
export const KDF_SALT_BYTES = 32;
export const VERIFICATION_CONSTANT = "NEXT_NOTES_VAULT_VERIFY_V1";

export interface KdfParams {
  algo: typeof KDF_ALGO;
  iterations: number;
  salt: string;
}

export type PasswordCheck = { ok: true } | { ok: false; reason: string };

const COMMON_PASSWORDS = new Set([
  "password",
  "password123",
  "123456789012",
  "qwertyuiop12",
  "letmein12345",
  "adminadmin12",
  "welcome12345",
]);

/** Generate a fresh salt and the default KDF parameters. */
export function generateKdfParams(): KdfParams {
  const salt = crypto.getRandomValues(new Uint8Array(KDF_SALT_BYTES));
  return {
    algo: KDF_ALGO,
    iterations: KDF_ITERATIONS,
    salt: toBase64(salt),
  };
}

/** Validate KDF parameters from the server before deriving anything. */
export function validateKdfParams(value: unknown): KdfParams {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid KDF parameters");
  }
  const params = value as Partial<KdfParams>;
  if (params.algo !== KDF_ALGO) {
    throw new Error(`Unsupported KDF algorithm: ${String(params.algo)}`);
  }
  if (
    typeof params.iterations !== "number" ||
    !Number.isInteger(params.iterations) ||
    params.iterations < KDF_MIN_ITERATIONS ||
    params.iterations > KDF_MAX_ITERATIONS
  ) {
    throw new Error("KDF iterations are outside the allowed range");
  }
  if (typeof params.salt !== "string") {
    throw new Error("KDF salt is missing");
  }
  const salt = fromBase64(params.salt);
  if (salt.length !== KDF_SALT_BYTES) {
    throw new Error("KDF salt has the wrong length");
  }
  return { algo: KDF_ALGO, iterations: params.iterations, salt: params.salt };
}

/** Canonical, length-prefixed KDF binding used in wrap AAD and server digests. */
export function canonicalKdf(params: KdfParams): string {
  const valid = validateKdfParams(params);
  return toBase64(buildAad(["kdf", valid.algo, String(valid.iterations), valid.salt]));
}

/** Derive the non-extractable KEK from the password and stored KDF parameters. */
export async function deriveKek(password: string, params: KdfParams): Promise<CryptoKey> {
  const valid = validateKdfParams(params);
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password.normalize("NFC")),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: fromBase64(valid.salt),
      iterations: valid.iterations,
      hash: "SHA-512",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"]
  );
}

/** Generate a random DEK. The extractable copy is used only to wrap it once. */
export async function generateDek(): Promise<{
  extractableDek: CryptoKey;
  operationalDek: CryptoKey;
}> {
  const extractableDek = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  const raw = await crypto.subtle.exportKey("raw", extractableDek);
  const operationalDek = await crypto.subtle.importKey(
    "raw",
    raw,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt", "wrapKey", "unwrapKey"]
  );
  return { extractableDek, operationalDek };
}

/** Wrap the DEK with the KEK. Returns base64 ciphertext and IV. */
export async function wrapDek(
  dek: CryptoKey,
  kek: CryptoKey,
  aad: Uint8Array<ArrayBuffer>
): Promise<{ wrappedDek: string; wrappedDekIv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey("raw", dek, kek, {
    name: "AES-GCM",
    iv,
    additionalData: aad,
  });
  return {
    wrappedDek: toBase64(new Uint8Array(wrapped)),
    wrappedDekIv: toBase64(iv),
  };
}

/** Unwrap the DEK. The result is non-extractable and can unwrap the auth key. */
export async function unwrapDek(
  wrappedDek: string,
  wrappedDekIv: string,
  kek: CryptoKey,
  aad: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const wrapped = fromBase64(wrappedDek);
  const iv = fromBase64(wrappedDekIv);
  return crypto.subtle.unwrapKey(
    "raw",
    wrapped,
    kek,
    { name: "AES-GCM", iv, additionalData: aad },
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt", "wrapKey", "unwrapKey"]
  );
}

/**
 * Re-wrap an existing wrapped DEK under a new KEK (or recovery key) without
 * exposing the raw DEK. The transient extractable copy exists only inside this
 * function and is never returned or stored.
 */
export async function rewrapDek(
  wrappedDek: string,
  wrappedDekIv: string,
  unwrapKey: CryptoKey,
  unwrapAad: Uint8Array<ArrayBuffer>,
  newKek: CryptoKey,
  newAad: Uint8Array<ArrayBuffer>
): Promise<{ wrappedDek: string; wrappedDekIv: string }> {
  const transient = await crypto.subtle.unwrapKey(
    "raw",
    fromBase64(wrappedDek),
    unwrapKey,
    { name: "AES-GCM", iv: fromBase64(wrappedDekIv), additionalData: unwrapAad },
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  return wrapDek(transient, newKek, newAad);
}

/** Create the verifier cipher that proves the correct DEK was unwrapped. */
export async function createVerifier(dek: CryptoKey, aad: Uint8Array<ArrayBuffer>): Promise<string> {
  return encryptBytes(new TextEncoder().encode(VERIFICATION_CONSTANT), dek, aad);
}

/** Verify the DEK against the stored verifier cipher. */
export async function verifyDek(
  dek: CryptoKey,
  verifierCipher: string,
  aad: Uint8Array<ArrayBuffer>
): Promise<boolean> {
  try {
    const plaintext = await decryptBytes(verifierCipher, dek, aad);
    return new TextDecoder().decode(plaintext) === VERIFICATION_CONSTANT;
  } catch {
    return false;
  }
}

/** Generate an ECDSA P-256 auth key pair. The private key is wrapped by the DEK. */
export async function generateAuthKeyPair(): Promise<{
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  publicJwk: string;
}> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  )) as CryptoKeyPair;
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  return {
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
    publicJwk: JSON.stringify(publicJwk),
  };
}

/** Wrap the auth private key (PKCS8) with the DEK. */
export async function wrapAuthPrivateKey(
  privateKey: CryptoKey,
  dek: CryptoKey,
  aad: Uint8Array<ArrayBuffer>
): Promise<{ authPrivateKeyWrapped: string; authPrivateKeyIv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey("pkcs8", privateKey, dek, {
    name: "AES-GCM",
    iv,
    additionalData: aad,
  });
  return {
    authPrivateKeyWrapped: toBase64(new Uint8Array(wrapped)),
    authPrivateKeyIv: toBase64(iv),
  };
}

/** Unwrap the auth private key for signing a challenge. */
export async function unwrapAuthPrivateKey(
  wrapped: string,
  iv: string,
  dek: CryptoKey,
  aad: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    "pkcs8",
    fromBase64(wrapped),
    dek,
    { name: "AES-GCM", iv: fromBase64(iv), additionalData: aad },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
}

/** Sign a server-issued challenge with the unwrapped auth private key. */
export async function signChallenge(
  privateKey: CryptoKey,
  challenge: Uint8Array<ArrayBuffer>
): Promise<string> {
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    challenge
  );
  return toBase64(new Uint8Array(signature));
}

/** Verify a challenge signature with the stored public JWK (server-side helper). */
export async function verifyChallenge(
  publicJwk: string,
  signature: string,
  challenge: Uint8Array<ArrayBuffer>
): Promise<boolean> {
  try {
    const publicKey = await crypto.subtle.importKey(
      "jwk",
      JSON.parse(publicJwk) as JsonWebKey,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    return crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      fromBase64(signature),
      challenge
    );
  } catch {
    return false;
  }
}

/** Generate a 32-byte recovery key. Display it once and never send it to the server. */
export async function generateRecoveryKey(): Promise<{
  raw: Uint8Array<ArrayBuffer>;
  key: CryptoKey;
  encoded: string;
}> {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey(
    "raw",
    raw,
    { name: "AES-GCM" },
    false,
    ["wrapKey", "unwrapKey"]
  );
  return { raw, key, encoded: toBase64(raw) };
}

/** Wrap the DEK with the recovery key. */
export async function wrapDekWithRecoveryKey(
  dek: CryptoKey,
  recoveryKey: CryptoKey,
  aad: Uint8Array<ArrayBuffer>
): Promise<{ recoveryWrappedDek: string; recoveryIv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = await crypto.subtle.wrapKey("raw", dek, recoveryKey, {
    name: "AES-GCM",
    iv,
    additionalData: aad,
  });
  return {
    recoveryWrappedDek: toBase64(new Uint8Array(wrapped)),
    recoveryIv: toBase64(iv),
  };
}

/** Unwrap the DEK with the recovery key. */
export async function unwrapDekWithRecoveryKey(
  wrapped: string,
  iv: string,
  recoveryKey: CryptoKey,
  aad: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    "raw",
    fromBase64(wrapped),
    recoveryKey,
    { name: "AES-GCM", iv: fromBase64(iv), additionalData: aad },
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt", "wrapKey", "unwrapKey"]
  );
}

export interface VaultMetadata {
  kdf: KdfParams;
  wrappedDek: string;
  wrappedDekIv: string;
  verifierCipher: string;
  authPublicKey: string;
  authPrivateKeyWrapped: string;
  authPrivateKeyIv: string;
  recoveryWrappedDek: string;
  recoveryIv: string;
}

/**
 * Create the complete vault metadata. The extractable DEK and the auth private
 * key exist only inside this function; callers receive non-extractable keys and
 * the wrapped metadata.
 */
export async function createVaultMetadata(
  kek: CryptoKey,
  userId: string,
  kdf: KdfParams
): Promise<{ metadata: VaultMetadata; operationalDek: CryptoKey; recoveryKey: string }> {
  const canonical = canonicalKdf(kdf);
  const { extractableDek, operationalDek } = await generateDek();
  const wrapped = await wrapDek(
    extractableDek,
    kek,
    AAD.vaultDek(userId, canonical)
  );
  const verifierCipher = await createVerifier(
    operationalDek,
    AAD.vaultVerifier(userId)
  );
  const auth = await generateAuthKeyPair();
  const wrappedAuth = await wrapAuthPrivateKey(
    auth.privateKey,
    operationalDek,
    AAD.authKey(userId)
  );
  const recovery = await generateRecoveryKey();
  const wrappedRecovery = await wrapDekWithRecoveryKey(
    extractableDek,
    recovery.key,
    AAD.recoveryDek(userId)
  );

  return {
    metadata: {
      kdf,
      wrappedDek: wrapped.wrappedDek,
      wrappedDekIv: wrapped.wrappedDekIv,
      verifierCipher,
      authPublicKey: auth.publicJwk,
      authPrivateKeyWrapped: wrappedAuth.authPrivateKeyWrapped,
      authPrivateKeyIv: wrappedAuth.authPrivateKeyIv,
      recoveryWrappedDek: wrappedRecovery.recoveryWrappedDek,
      recoveryIv: wrappedRecovery.recoveryIv,
    },
    operationalDek,
    recoveryKey: recovery.encoded,
  };
}

/** Import the displayed recovery key for a recovery attempt. */
export async function importRecoveryKey(encoded: string): Promise<CryptoKey> {
  const raw = fromBase64(encoded);
  if (raw.length !== 32) {
    throw new Error("Recovery key must be 32 bytes");
  }
  return crypto.subtle.importKey(
    "raw",
    raw,
    { name: "AES-GCM" },
    false,
    ["wrapKey", "unwrapKey"]
  );
}

/** Basic password policy for the root secret: 12+ characters, not a small
 * common-password list, and at least two character classes unless the password
 * is 16+ characters. */
export function validatePasswordStrength(password: string): PasswordCheck {
  if (password.length < 12) {
    return { ok: false, reason: "Use at least 12 characters." };
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return { ok: false, reason: "That password is too common." };
  }
  const classes = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  if (classes < 2 && password.length < 16) {
    return {
      ok: false,
      reason: "Add another character type or use a longer passphrase.",
    };
  }
  return { ok: true };
}

/** AAD domain separators used by the vault metadata and note payloads. */
export const AAD = {
  vaultDek: (userId: string, canonical: string) =>
    buildAad(["vault-dek", userId, canonical]),
  vaultVerifier: (userId: string) => buildAad(["vault-verify", userId]),
  authKey: (userId: string) => buildAad(["auth-key", userId]),
  recoveryDek: (userId: string) => buildAad(["recovery-dek", userId]),
  note: (userId: string, noteId: string, field: string) =>
    buildAad(["note", userId, noteId, field]),
};
