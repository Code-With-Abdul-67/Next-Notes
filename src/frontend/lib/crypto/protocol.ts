import type { KdfParams } from "./keys";

export type CryptoWorkerItem = {
  id: string;
  ciphertext: string;
  aadParts: string[];
};

export type CryptoWorkerRequest =
  | { id: number; type: "deriveKek"; password: string; params: KdfParams }
  | { id: number; type: "decryptBatch"; key: CryptoKey; items: CryptoWorkerItem[] };

export type CryptoWorkerPayload =
  | { type: "deriveKek"; password: string; params: KdfParams }
  | { type: "decryptBatch"; key: CryptoKey; items: CryptoWorkerItem[] };

export type CryptoWorkerResponse =
  | { id: number; ok: true; result: CryptoKey | { id: string; plaintext: string }[] }
  | { id: number; ok: false; error: string };
