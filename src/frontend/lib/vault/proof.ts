import { buildAad, fromBase64 } from "@/frontend/lib/crypto/format";

/** SHA-256 of the canonical endpoint AAD. Matches the server digest. */
export async function endpointDigest(
  parts: readonly string[]
): Promise<Uint8Array<ArrayBuffer>> {
  const hash = await crypto.subtle.digest("SHA-256", buildAad(parts));
  return new Uint8Array(hash);
}

/** Signature input: nonce bytes followed by the endpoint digest. */
export function challengeMessage(
  nonce: string,
  digest: Uint8Array
): Uint8Array<ArrayBuffer> {
  const nonceBytes = fromBase64(nonce);
  const out = new Uint8Array(new ArrayBuffer(nonceBytes.length + digest.length));
  out.set(nonceBytes, 0);
  out.set(digest, nonceBytes.length);
  return out;
}
