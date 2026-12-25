import { buildAad, decryptBytes } from "./format";
import { deriveKek } from "./keys";
import type { CryptoWorkerRequest, CryptoWorkerResponse } from "./protocol";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<CryptoWorkerRequest>) => void) | null;
  postMessage: (message: CryptoWorkerResponse) => void;
};

scope.onmessage = async (event: MessageEvent<CryptoWorkerRequest>) => {
  const request = event.data;
  if (!request || typeof request.id !== "number") return;

  try {
    if (request.type === "deriveKek") {
      const key = await deriveKek(request.password, request.params);
      scope.postMessage({ id: request.id, ok: true, result: key });
      return;
    }

    if (request.type === "decryptBatch") {
      const result: { id: string; plaintext: string }[] = [];
      for (const item of request.items) {
        const plaintext = await decryptBytes(
          item.ciphertext,
          request.key,
          buildAad(item.aadParts)
        );
        result.push({ id: item.id, plaintext: new TextDecoder().decode(plaintext) });
      }
      scope.postMessage({ id: request.id, ok: true, result });
      return;
    }
  } catch (error) {
    scope.postMessage({
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
