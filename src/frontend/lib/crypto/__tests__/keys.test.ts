import { beforeAll, describe, expect, it } from "vitest";
import { fromBase64, toBase64 } from "../format";
import {
  AAD,
  canonicalKdf,
  createVerifier,
  deriveKek,
  generateAuthKeyPair,
  generateDek,
  generateKdfParams,
  generateRecoveryKey,
  rewrapDek,
  signChallenge,
  unwrapAuthPrivateKey,
  unwrapDek,
  unwrapDekWithRecoveryKey,
  validateKdfParams,
  validatePasswordStrength,
  verifyChallenge,
  verifyDek,
  wrapAuthPrivateKey,
  wrapDek,
  wrapDekWithRecoveryKey,
} from "../keys";

describe("vault key hierarchy", () => {
  let params: ReturnType<typeof generateKdfParams>;
  let kek: CryptoKey;
  let dek: Awaited<ReturnType<typeof generateDek>>;

  beforeAll(async () => {
    params = generateKdfParams();
    kek = await deriveKek("correct horse battery staple", params);
    dek = await generateDek();
  }, 30_000);

  it("derives a KEK, wraps the DEK, and verifies it", async () => {
    expect(kek.extractable).toBe(false);
    expect(kek.usages).toEqual(["wrapKey", "unwrapKey"]);

    const aad = AAD.vaultDek("user-1", canonicalKdf(params));
    const wrapped = await wrapDek(dek.extractableDek, kek, aad);
    const unwrapped = await unwrapDek(
      wrapped.wrappedDek,
      wrapped.wrappedDekIv,
      kek,
      aad
    );

    expect(unwrapped.extractable).toBe(false);
    const verifier = await createVerifier(
      dek.operationalDek,
      AAD.vaultVerifier("user-1")
    );
    expect(await verifyDek(unwrapped, verifier, AAD.vaultVerifier("user-1"))).toBe(true);
    expect(await verifyDek(unwrapped, verifier, AAD.vaultVerifier("user-2"))).toBe(false);
  }, 30_000);

  it("fails to unwrap with the wrong password", async () => {
    const aad = AAD.vaultDek("user-1", canonicalKdf(params));
    const wrapped = await wrapDek(dek.extractableDek, kek, aad);
    const wrongKek = await deriveKek("wrong password 123", params);

    await expect(
      unwrapDek(wrapped.wrappedDek, wrapped.wrappedDekIv, wrongKek, aad)
    ).rejects.toThrow();
  }, 30_000);

  it("fails to unwrap with a different KDF binding", async () => {
    const aad = AAD.vaultDek("user-1", canonicalKdf(params));
    const wrapped = await wrapDek(dek.extractableDek, kek, aad);

    await expect(
      unwrapDek(
        wrapped.wrappedDek,
        wrapped.wrappedDekIv,
        kek,
        AAD.vaultDek("user-1", canonicalKdf({ ...params, salt: toBase64(new Uint8Array(32)) }))
      )
    ).rejects.toThrow();
  }, 30_000);

  it("normalizes composed and decomposed passwords to NFC", async () => {
    const composed = "\u00e9".repeat(12) + "A1";
    const decomposed = "e\u0301".repeat(12) + "A1";
    const aad = AAD.vaultDek("user-1", canonicalKdf(params));
    const firstKek = await deriveKek(composed, params);
    const secondKek = await deriveKek(decomposed, params);
    const wrapped = await wrapDek(dek.extractableDek, firstKek, aad);
    const unwrapped = await unwrapDek(
      wrapped.wrappedDek,
      wrapped.wrappedDekIv,
      secondKek,
      aad
    );

    expect(unwrapped).toBeInstanceOf(CryptoKey);
  }, 30_000);

  it("signs and verifies a server challenge", async () => {
    const pair = await generateAuthKeyPair();
    const wrapped = await wrapAuthPrivateKey(
      pair.privateKey,
      dek.operationalDek,
      AAD.authKey("user-1")
    );
    const privateKey = await unwrapAuthPrivateKey(
      wrapped.authPrivateKeyWrapped,
      wrapped.authPrivateKeyIv,
      dek.operationalDek,
      AAD.authKey("user-1")
    );
    const challenge = fromBase64(canonicalKdf(params));
    const signature = await signChallenge(privateKey, challenge);

    expect(await verifyChallenge(pair.publicJwk, signature, challenge)).toBe(true);
    expect(await verifyChallenge(pair.publicJwk, signature, new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it("wraps and unwraps the DEK with the recovery key", async () => {
    const recovery = await generateRecoveryKey();
    const wrapped = await wrapDekWithRecoveryKey(
      dek.extractableDek,
      recovery.key,
      AAD.recoveryDek("user-1")
    );
    const recovered = await unwrapDekWithRecoveryKey(
      wrapped.recoveryWrappedDek,
      wrapped.recoveryIv,
      recovery.key,
      AAD.recoveryDek("user-1")
    );
    const verifier = await createVerifier(
      dek.operationalDek,
      AAD.vaultVerifier("user-1")
    );

    expect(await verifyDek(recovered, verifier, AAD.vaultVerifier("user-1"))).toBe(true);
    expect(recovered.extractable).toBe(false);
  });

  it("rewraps the DEK from the recovery key to a new KEK", async () => {
    const recovery = await generateRecoveryKey();
    const recoveryAad = AAD.recoveryDek("user-1");
    const wrapped = await wrapDekWithRecoveryKey(
      dek.extractableDek,
      recovery.key,
      recoveryAad
    );
    const newKek = await deriveKek("new correct horse battery staple", params);
    const newAad = AAD.vaultDek("user-1", canonicalKdf(params));
    const rewrapped = await rewrapDek(
      wrapped.recoveryWrappedDek,
      wrapped.recoveryIv,
      recovery.key,
      recoveryAad,
      newKek,
      newAad
    );
    const unwrapped = await unwrapDek(
      rewrapped.wrappedDek,
      rewrapped.wrappedDekIv,
      newKek,
      newAad
    );
    const verifier = await createVerifier(
      dek.operationalDek,
      AAD.vaultVerifier("user-1")
    );

    expect(await verifyDek(unwrapped, verifier, AAD.vaultVerifier("user-1"))).toBe(true);
  }, 30_000);

  it("rewraps the DEK from the old recovery key to a new recovery key", async () => {
    const recoveryAad = AAD.recoveryDek("user-1");
    const oldRecovery = await generateRecoveryKey();
    const wrapped = await wrapDekWithRecoveryKey(
      dek.extractableDek,
      oldRecovery.key,
      recoveryAad
    );
    const newRecovery = await generateRecoveryKey();
    const rewrapped = await rewrapDek(
      wrapped.recoveryWrappedDek,
      wrapped.recoveryIv,
      oldRecovery.key,
      recoveryAad,
      newRecovery.key,
      recoveryAad
    );
    const recovered = await unwrapDekWithRecoveryKey(
      rewrapped.wrappedDek,
      rewrapped.wrappedDekIv,
      newRecovery.key,
      recoveryAad
    );
    const verifier = await createVerifier(
      dek.operationalDek,
      AAD.vaultVerifier("user-1")
    );

    expect(await verifyDek(recovered, verifier, AAD.vaultVerifier("user-1"))).toBe(true);
    expect(recovered.extractable).toBe(false);
  }, 30_000);

  it("rejects weak KDF parameters and weak passwords", () => {
    expect(() => validateKdfParams({ ...params, iterations: 1_000 })).toThrow();
    expect(() => validateKdfParams({ ...params, iterations: 2_500_000 })).toThrow();
    expect(() => validateKdfParams({ ...params, iterations: 10_000_000 })).toThrow();
    expect(() => validateKdfParams({ ...params, salt: toBase64(new Uint8Array(16)) })).toThrow();
    expect(() => validateKdfParams({ ...params, algo: "PBKDF2-SHA256" })).toThrow();

    expect(validatePasswordStrength("short").ok).toBe(false);
    expect(validatePasswordStrength("password").ok).toBe(false);
    expect(validatePasswordStrength("abcdefghijkl").ok).toBe(false);
    expect(validatePasswordStrength("correct horse battery staple").ok).toBe(true);
    expect(validatePasswordStrength("abcdefghijklmnop").ok).toBe(true);
  });
});
