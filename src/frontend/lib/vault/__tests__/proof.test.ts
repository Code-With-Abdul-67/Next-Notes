import { createHash } from "crypto";
import { describe, expect, it } from "vitest";
import { buildAad, toBase64 } from "@/frontend/lib/crypto/format";
import { challengeMessage, endpointDigest } from "../proof";

describe("vault proof helpers", () => {
  it("matches the server endpoint digest", async () => {
    const parts = [
      "change-password",
      "canonical-kdf",
      "wrapped-dek",
      "wrapped-dek-iv",
      "ROTATE_VAULT_KEY",
    ];
    const client = await endpointDigest(parts);
    const server = new Uint8Array(
      createHash("sha256").update(buildAad(parts)).digest()
    );

    expect(Array.from(client)).toEqual(Array.from(server));
  });

  it("prefixes the nonce to the digest", () => {
    const nonce = toBase64(new Uint8Array(32).fill(7));
    const digest = new Uint8Array([1, 2, 3]);
    const message = challengeMessage(nonce, digest);

    expect(message).toHaveLength(35);
    expect(Array.from(message.slice(32))).toEqual([1, 2, 3]);
  });
});
