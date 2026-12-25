import { describe, expect, it } from "vitest";
import {
  buildAad,
  decryptBytes,
  encryptBytes,
  fromBase64,
  isCiphertextV2,
  toBase64,
} from "../format";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function aesKey(): Promise<CryptoKey> {
  return (await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )) as CryptoKey;
}

describe("ciphertext v2 format", () => {
  it("round-trips and is recognised as v2", async () => {
    const key = await aesKey();
    const aad = buildAad(["note", "user-1", "note-1", "note"]);
    const ciphertext = await encryptBytes(encoder.encode("hello vault"), key, aad);

    expect(isCiphertextV2(ciphertext)).toBe(true);
    expect(decoder.decode(await decryptBytes(ciphertext, key, aad))).toBe("hello vault");
  });

  it("fails on a tampered ciphertext", async () => {
    const key = await aesKey();
    const aad = buildAad(["note", "user-1", "note-1", "note"]);
    const ciphertext = await encryptBytes(encoder.encode("secret"), key, aad);
    const bytes = fromBase64(ciphertext);
    bytes[bytes.length - 1] ^= 0x01;

    await expect(decryptBytes(toBase64(bytes), key, aad)).rejects.toThrow();
  });

  it("fails on a changed header", async () => {
    const key = await aesKey();
    const aad = buildAad(["note", "user-1", "note-1", "note"]);
    const ciphertext = await encryptBytes(encoder.encode("secret"), key, aad);
    const bytes = fromBase64(ciphertext);
    bytes[4] ^= 0x01; // FLAGS

    await expect(decryptBytes(toBase64(bytes), key, aad)).rejects.toThrow();
  });

  it("rejects a non-zero FLAGS byte", async () => {
    const key = await aesKey();
    const aad = buildAad(["note", "user-1", "note-1", "note"]);
    const ciphertext = await encryptBytes(encoder.encode("secret"), key, aad);
    const bytes = fromBase64(ciphertext);
    bytes[4] = 1;

    expect(isCiphertextV2(toBase64(bytes))).toBe(false);
    await expect(decryptBytes(toBase64(bytes), key, aad)).rejects.toThrow();
  });

  it("fails on an AAD mismatch", async () => {
    const key = await aesKey();
    const ciphertext = await encryptBytes(
      encoder.encode("secret"),
      key,
      buildAad(["note", "user-1", "note-1", "note"])
    );

    await expect(
      decryptBytes(ciphertext, key, buildAad(["note", "user-1", "note-2", "note"]))
    ).rejects.toThrow();
  });

  it("rejects a header-only blob and a v1-like blob", () => {
    expect(isCiphertextV2(toBase64(new Uint8Array([0x4e, 0x58, 0x56, 0x02, 0x00])))).toBe(false);
    expect(isCiphertextV2(toBase64(new Uint8Array(44)))).toBe(false);
    expect(isCiphertextV2("not base64 %%%")).toBe(false);
  });

  it("length-prefixes AAD parts so boundaries cannot collide", () => {
    const abC = buildAad(["ab", "c"]);
    const aBc = buildAad(["a", "bc"]);
    const abc = buildAad(["a", "b", "c"]);

    expect(Array.from(abC)).not.toEqual(Array.from(aBc));
    expect(Array.from(abC)).not.toEqual(Array.from(abc));
    expect(Array.from(aBc)).not.toEqual(Array.from(abc));
  });
});
