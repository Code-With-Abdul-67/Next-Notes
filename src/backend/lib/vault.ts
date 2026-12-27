import { createHash, createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { buildAad, fromBase64, isCiphertextV2, toBase64 } from "@/frontend/lib/crypto/format";
import { OtpError } from "./otp";

export const VAULT_VERSION = 2;
export const KDF_ALGO = "PBKDF2-SHA512";
export const KDF_MIN_ITERATIONS = 1_000_000;
export const KDF_MAX_ITERATIONS = 2_000_000;
export const KDF_SALT_BYTES = 32;
export const WRAPPED_DEK_BYTES = 48;
export const IV_BYTES = 12;
export const MIN_VERIFIER_BYTES = 33;
export const PREVIOUS_WRAP_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const CHALLENGE_RATE_WINDOW_MS = 60 * 1000;
export const CHALLENGE_RATE_MAX = 10;
export const ROTATE_CONFIRM = "ROTATE_VAULT_KEY";
export const DELETE_CONFIRM = "DELETE_VAULT";

export interface Kdf {
  algo: string;
  iterations: number;
  salt: string;
}

export interface VaultSetupPayload {
  kdf: Kdf;
  wrappedDek: string;
  wrappedDekIv: string;
  verifierCipher: string;
  authPublicKey: string;
  authPrivateKeyWrapped: string;
  authPrivateKeyIv: string;
  recoveryWrappedDek: string;
  recoveryIv: string;
}

export interface VaultChangePayload {
  challenge: string;
  challengeHmac: string;
  signature: string;
  kdf: Kdf;
  wrappedDek: string;
  wrappedDekIv: string;
  confirm: string;
}

export interface VaultRecoverPayload extends VaultChangePayload {
  code: string;
  recoveryWrappedDek: string;
  recoveryIv: string;
}

export class VaultValidationError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "VaultValidationError";
    this.status = status;
  }
}

/** Map known vault and OTP errors to safe responses without leaking details. */
export function vaultError(error: unknown): NextResponse {
  if (error instanceof VaultValidationError) {
    return noStore(NextResponse.json({ error: error.message }, { status: error.status }));
  }
  if (error instanceof OtpError) {
    return noStore(NextResponse.json({ error: error.message }, { status: error.status }));
  }
  if (typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002") {
    return noStore(NextResponse.json({ error: "Conflict" }, { status: 409 }));
  }
  // A deleted user leaves a valid JWT pointing at a missing row. Treat it as
  // an expired session (P2025 update miss, P2003 foreign-key miss) instead of
  // a server error so the client can prompt a fresh sign-in.
  const prismaCode =
    typeof error === "object" && error !== null ? (error as { code?: string }).code : undefined;
  if (prismaCode === "P2025" || prismaCode === "P2003") {
    return noStore(
      NextResponse.json({ error: "Session expired. Sign in again." }, { status: 401 })
    );
  }
  console.error("Vault API error:", error instanceof Error ? error.message : "unknown");
  return noStore(NextResponse.json({ error: "Internal Server Error" }, { status: 500 }));
}

/** Add the no-store header required on every vault response. */
export function noStore<T extends NextResponse>(response: T): T {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/** Fail closed when a server secret is missing or too short. */
export function requireSecret(name: string): string {
  const value = process.env[name];
  if (!value || value.length < 32) {
    throw new VaultValidationError(`${name} is not configured`, 500);
  }
  return value;
}

/** Decode and length-check a base64 field. */
export function validateBase64(
  value: unknown,
  field: string,
  expectedBytes?: number
): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new VaultValidationError(`${field} is required`);
  }
  let bytes: Uint8Array;
  try {
    bytes = fromBase64(value);
  } catch {
    throw new VaultValidationError(`${field} is not valid base64`);
  }
  if (expectedBytes !== undefined && bytes.length !== expectedBytes) {
    throw new VaultValidationError(`${field} has the wrong length`);
  }
  return value;
}

/** Validate the KDF allowlist and bounds before deriving anything. */
export function validateKdf(value: unknown): Kdf {
  if (!value || typeof value !== "object") {
    throw new VaultValidationError("kdf is required");
  }
  const kdf = value as Partial<Kdf>;
  if (kdf.algo !== KDF_ALGO) {
    throw new VaultValidationError("Unsupported KDF algorithm");
  }
  if (
    typeof kdf.iterations !== "number" ||
    !Number.isInteger(kdf.iterations) ||
    kdf.iterations < KDF_MIN_ITERATIONS ||
    kdf.iterations > KDF_MAX_ITERATIONS
  ) {
    throw new VaultValidationError("KDF iterations are outside the allowed range");
  }
  const salt = validateBase64(kdf.salt, "kdf.salt", KDF_SALT_BYTES);
  return { algo: KDF_ALGO, iterations: kdf.iterations, salt };
}

/** Canonical KDF binding used in the wrapped-DEK AAD and endpoint digests. */
export function canonicalKdf(kdf: Kdf): string {
  return toBase64(buildAad(["kdf", kdf.algo, String(kdf.iterations), kdf.salt]));
}

/** Validate and normalize an ECDSA P-256 public JWK. */
export function validateJwk(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new VaultValidationError("authPublicKey is required");
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(value) as Record<string, unknown>;
  } catch {
    throw new VaultValidationError("authPublicKey is not valid JSON");
  }
  if (
    parsed.kty !== "EC" ||
    parsed.crv !== "P-256" ||
    typeof parsed.x !== "string" ||
    typeof parsed.y !== "string" ||
    parsed.d !== undefined
  ) {
    throw new VaultValidationError("authPublicKey is not an ECDSA P-256 public key");
  }
  return JSON.stringify({ kty: "EC", crv: "P-256", x: parsed.x, y: parsed.y });
}

export function validateSetupPayload(value: unknown): VaultSetupPayload {
  if (!value || typeof value !== "object") {
    throw new VaultValidationError("Invalid setup payload");
  }
  const body = value as Record<string, unknown>;
  const verifierCipher = validateBase64(body.verifierCipher, "verifierCipher");
  if (!isCiphertextV2(verifierCipher)) {
    throw new VaultValidationError("verifierCipher is not a v2 ciphertext");
  }
  const authPrivateKeyWrapped = validateBase64(
    body.authPrivateKeyWrapped,
    "authPrivateKeyWrapped"
  );
  if (fromBase64(authPrivateKeyWrapped).length < 64) {
    throw new VaultValidationError("authPrivateKeyWrapped is too short");
  }

  return {
    kdf: validateKdf(body.kdf),
    wrappedDek: validateBase64(body.wrappedDek, "wrappedDek", WRAPPED_DEK_BYTES),
    wrappedDekIv: validateBase64(body.wrappedDekIv, "wrappedDekIv", IV_BYTES),
    verifierCipher,
    authPublicKey: validateJwk(body.authPublicKey),
    authPrivateKeyWrapped,
    authPrivateKeyIv: validateBase64(body.authPrivateKeyIv, "authPrivateKeyIv", IV_BYTES),
    recoveryWrappedDek: validateBase64(body.recoveryWrappedDek, "recoveryWrappedDek", WRAPPED_DEK_BYTES),
    recoveryIv: validateBase64(body.recoveryIv, "recoveryIv", IV_BYTES),
  };
}

export function validateChangePayload(value: unknown): VaultChangePayload {
  if (!value || typeof value !== "object") {
    throw new VaultValidationError("Invalid change payload");
  }
  const body = value as Record<string, unknown>;
  if (body.confirm !== ROTATE_CONFIRM) {
    throw new VaultValidationError("Type ROTATE_VAULT_KEY to confirm");
  }
  return {
    challenge: validateBase64(body.challenge, "challenge", 32),
    challengeHmac: validateBase64(body.challengeHmac, "challengeHmac", 32),
    signature: validateBase64(body.signature, "signature"),
    kdf: validateKdf(body.kdf),
    wrappedDek: validateBase64(body.wrappedDek, "wrappedDek", WRAPPED_DEK_BYTES),
    wrappedDekIv: validateBase64(body.wrappedDekIv, "wrappedDekIv", IV_BYTES),
    confirm: ROTATE_CONFIRM,
  };
}

export function validateRecoverPayload(value: unknown): VaultRecoverPayload {
  if (!value || typeof value !== "object") {
    throw new VaultValidationError("Invalid recover payload");
  }
  const body = value as Record<string, unknown>;
  const change = validateChangePayload(value);
  if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) {
    throw new VaultValidationError("A 6-digit recovery code is required");
  }
  return {
    ...change,
    code: body.code,
    recoveryWrappedDek: validateBase64(body.recoveryWrappedDek, "recoveryWrappedDek", WRAPPED_DEK_BYTES),
    recoveryIv: validateBase64(body.recoveryIv, "recoveryIv", IV_BYTES),
  };
}

/** Issue an HMAC for a stored challenge. */
export function challengeHmac(nonce: string, expiresAt: Date): string {
  const secret = requireSecret("VAULT_CHALLENGE_SECRET");
  return createHmac("sha256", secret)
    .update(`${nonce}.${expiresAt.getTime()}`)
    .digest("base64");
}

/** Constant-time challenge HMAC check. */
export function verifyChallengeHmac(
  nonce: string,
  expiresAt: Date,
  hmac: string
): boolean {
  const expected = Buffer.from(challengeHmac(nonce, expiresAt), "base64");
  const actual = Buffer.from(hmac, "base64");
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

/** Signature input: nonce bytes followed by the endpoint digest. */
export function challengeMessage(nonce: string, digest: Uint8Array): Uint8Array<ArrayBuffer> {
  const nonceBytes = fromBase64(nonce);
  const out = new Uint8Array(new ArrayBuffer(nonceBytes.length + digest.length));
  out.set(nonceBytes, 0);
  out.set(digest, nonceBytes.length);
  return out;
}

/** SHA-256 of the canonical endpoint AAD. */
export function endpointDigest(parts: readonly string[]): Uint8Array<ArrayBuffer> {
  const hash = createHash("sha256").update(buildAad(parts)).digest();
  return new Uint8Array(hash);
}

/** Verify an ECDSA P-256 signature from the stored auth public key. */
export async function verifySignature(
  publicJwk: string,
  signature: string,
  data: Uint8Array<ArrayBuffer>
): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      JSON.parse(publicJwk) as JsonWebKey,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    return crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      fromBase64(signature),
      data
    );
  } catch {
    return false;
  }
}

/** True once the previous wrap is older than the grace window. */
export function isPreviousWrapExpired(
  wrapChangedAt: Date | null,
  now: Date = new Date()
): boolean {
  if (!wrapChangedAt) return true;
  return now.getTime() - wrapChangedAt.getTime() >= PREVIOUS_WRAP_GRACE_MS;
}

/** Compare the submitted immutable KDF with the stored one. */
export function kdfMatches(stored: Kdf, submitted: Kdf): boolean {
  return (
    stored.algo === submitted.algo &&
    stored.iterations === submitted.iterations &&
    stored.salt === submitted.salt
  );
}
