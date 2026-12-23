import { describe, expect, it } from "vitest";
import { fromBase64 } from "../format";
import {
  AAD,
  canonicalKdf,
  createVaultMetadata,
  deriveKek,
  generateKdfParams,
  importRecoveryKey,
  unwrapDek,
  unwrapDekWithRecoveryKey,
  verifyDek,
} from "../keys";

describe("vault metadata creation", () => {
  it("wraps the DEK, verifier, auth key, and recovery key", async () => {
    const kdf = generateKdfParams();
    const kek = await deriveKek("correct horse battery staple", kdf);
    const result = await createVaultMetadata(kek, "user-1", kdf);

    const aad = AAD.vaultDek("user-1", canonicalKdf(kdf));
    const dek = await unwrapDek(
      result.metadata.wrappedDek,
      result.metadata.wrappedDekIv,
      kek,
      aad
    );
    expect(
      await verifyDek(dek, result.metadata.verifierCipher, AAD.vaultVerifier("user-1"))
    ).toBe(true);

    const recovery = await importRecoveryKey(result.recoveryKey);
    const recovered = await unwrapDekWithRecoveryKey(
      result.metadata.recoveryWrappedDek,
      result.metadata.recoveryIv,
      recovery,
      AAD.recoveryDek("user-1")
    );
    expect(
      await verifyDek(
        recovered,
        result.metadata.verifierCipher,
        AAD.vaultVerifier("user-1")
      )
    ).toBe(true);

    expect(fromBase64(result.recoveryKey)).toHaveLength(32);
    expect(result.metadata.authPublicKey).toContain("P-256");
    expect(result.operationalDek.extractable).toBe(false);
  }, 30_000);
});
