import { beforeAll, describe, expect, it } from "vitest";
import { generateAuthKeyPair, signChallenge } from "@/frontend/lib/crypto/keys";
import { endpointDigest as clientEndpointDigest } from "@/frontend/lib/vault/proof";
import { toBase64 } from "@/frontend/lib/crypto/format";
import {
  canonicalKdf,
  challengeHmac,
  challengeMessage,
  endpointDigest,
  isPreviousWrapExpired,
  kdfMatches,
  validateKdf,
  vaultError,
  verifyChallengeHmac,
  verifySignature,
  VaultValidationError,
} from "../vault";

const salt = toBase64(new Uint8Array(32));
const kdf = { algo: "PBKDF2-SHA512", iterations: 1_000_000, salt };

describe("server vault helpers", () => {
  beforeAll(() => {
    process.env.VAULT_CHALLENGE_SECRET = "test-challenge-secret-".padEnd(32, "x");
  });

  it("validates the KDF allowlist and bounds", () => {
    expect(validateKdf(kdf)).toEqual(kdf);
    expect(() => validateKdf({ ...kdf, iterations: 1_000 })).toThrow(VaultValidationError);
    expect(() => validateKdf({ ...kdf, iterations: 2_500_000 })).toThrow(VaultValidationError);
    expect(() => validateKdf({ ...kdf, algo: "PBKDF2-SHA256" })).toThrow(VaultValidationError);
    expect(() => validateKdf({ ...kdf, salt: toBase64(new Uint8Array(16)) })).toThrow(
      VaultValidationError
    );
  });

  it("uses the same canonical KDF and endpoint digest as the client", async () => {
    expect(canonicalKdf(kdf)).toBe(canonicalKdf(validateKdf(kdf)));
    const parts = ["change-password", canonicalKdf(kdf), "wrapped", "iv", "ROTATE_VAULT_KEY"];
    expect(Array.from(endpointDigest(parts))).toEqual(
      Array.from(await clientEndpointDigest(parts))
    );
  });

  it("issues and verifies a challenge HMAC", () => {
    const nonce = toBase64(new Uint8Array(32).fill(7));
    const expiresAt = new Date(Date.now() + 60_000);
    const hmac = challengeHmac(nonce, expiresAt);

    expect(verifyChallengeHmac(nonce, expiresAt, hmac)).toBe(true);
    expect(verifyChallengeHmac(nonce, new Date(expiresAt.getTime() + 1), hmac)).toBe(false);
    expect(verifyChallengeHmac(toBase64(new Uint8Array(32).fill(8)), expiresAt, hmac)).toBe(false);
  });

  it("verifies a client signature over the nonce and digest", async () => {
    const pair = await generateAuthKeyPair();
    const nonce = toBase64(new Uint8Array(32).fill(9));
    const digest = endpointDigest(["recover", canonicalKdf(kdf), "ROTATE_VAULT_KEY"]);
    const message = challengeMessage(nonce, digest);
    const signature = await signChallenge(pair.privateKey, message);

    expect(await verifySignature(pair.publicJwk, signature, message)).toBe(true);
    expect(await verifySignature(pair.publicJwk, signature, new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it("expires the previous wrap after seven days", () => {
    expect(isPreviousWrapExpired(null)).toBe(true);
    expect(isPreviousWrapExpired(new Date())).toBe(false);
    expect(isPreviousWrapExpired(new Date(Date.now() - 8 * 24 * 60 * 60 * 1000))).toBe(true);
  });

  it("compares immutable KDF parameters", () => {
    expect(kdfMatches(kdf, kdf)).toBe(true);
    expect(kdfMatches(kdf, { ...kdf, salt: toBase64(new Uint8Array(32).fill(1)) })).toBe(false);
  });

  it("treats a missing user row as an expired session", () => {
    const deletedUser = Object.assign(new Error("No record"), { code: "P2025" });
    const foreignKeyMiss = Object.assign(new Error("Foreign key"), { code: "P2003" });

    expect(vaultError(deletedUser).status).toBe(401);
    expect(vaultError(foreignKeyMiss).status).toBe(401);
    expect(vaultError(new Error("boom")).status).toBe(500);
  });
});
