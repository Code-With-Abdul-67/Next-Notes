import { describe, expect, it } from "vitest";
import { buildAad, encryptBytes } from "../format";
import { generateDek, generateKdfParams } from "../keys";
import { CryptoWorkerClient, decryptBatchInWorker, deriveKekInWorker } from "../client";

type FakeWorker = {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: (() => void) | null;
  onmessageerror: (() => void) | null;
  postMessage: (message: { id: number; type: string }) => void;
  terminate: () => void;
  terminated: number;
};

function makeFakeWorker(
  handler: (message: { id: number; type: string }, worker: FakeWorker) => void
): FakeWorker {
  const worker: FakeWorker = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminated: 0,
    postMessage(message) {
      handler(message, worker);
    },
    terminate() {
      worker.terminated += 1;
    },
  };
  return worker;
}

function asWorker(fake: FakeWorker): Worker {
  return fake as unknown as Worker;
}

describe("crypto worker client", () => {
  it("falls back inline when Worker is unavailable", async () => {
    const params = generateKdfParams();
    const key = await deriveKekInWorker("correct horse battery staple", params);
    expect(key).toBeInstanceOf(CryptoKey);
  }, 30_000);

  it("decrypts a batch in order", async () => {
    const { operationalDek } = await generateDek();
    const aad1 = buildAad(["note", "u", "n1", "note"]);
    const aad2 = buildAad(["note", "u", "n2", "note"]);
    const first = await encryptBytes(new TextEncoder().encode("one"), operationalDek, aad1);
    const second = await encryptBytes(new TextEncoder().encode("two"), operationalDek, aad2);

    const result = await decryptBatchInWorker(operationalDek, [
      { id: "n1", ciphertext: first, aadParts: ["note", "u", "n1", "note"] },
      { id: "n2", ciphertext: second, aadParts: ["note", "u", "n2", "note"] },
    ]);

    expect(result).toEqual([
      { id: "n1", plaintext: "one" },
      { id: "n2", plaintext: "two" },
    ]);
  });

  it("fails closed on a malformed batch item", async () => {
    const { operationalDek } = await generateDek();
    await expect(
      decryptBatchInWorker(operationalDek, [
        { id: "n1", ciphertext: "not ciphertext", aadParts: ["note", "u", "n1", "note"] },
      ])
    ).rejects.toThrow();
  });

  it("routes a worker response", async () => {
    const key = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    const fake = makeFakeWorker((message, worker) => {
      queueMicrotask(() => {
        worker.onmessage?.({ data: { id: message.id, ok: true, result: key } } as MessageEvent);
      });
    });
    const client = new CryptoWorkerClient(() => asWorker(fake), 1_000);

    await expect(client.deriveKek("correct horse battery staple", generateKdfParams())).resolves.toBe(key);
  });

  it("propagates a worker error response", async () => {
    const fake = makeFakeWorker((message, worker) => {
      queueMicrotask(() => {
        worker.onmessage?.({ data: { id: message.id, ok: false, error: "bad worker" } } as MessageEvent);
      });
    });
    const client = new CryptoWorkerClient(() => asWorker(fake), 1_000);

    await expect(
      client.deriveKek("correct horse battery staple", generateKdfParams())
    ).rejects.toThrow("bad worker");
  });

  it("terminates the worker and falls back after a timeout", async () => {
    const fake = makeFakeWorker(() => {
      // never respond
    });
    let created = 0;
    const client = new CryptoWorkerClient(() => {
      created += 1;
      return created === 1 ? asWorker(fake) : null;
    }, 20);

    const params = generateKdfParams();
    await expect(
      client.deriveKek("correct horse battery staple", params)
    ).rejects.toThrow(/timed out/);
    expect(fake.terminated).toBe(1);

    const key = await client.deriveKek("correct horse battery staple", params);
    expect(key).toBeInstanceOf(CryptoKey);
  }, 30_000);

  it("terminates the worker on an error event", async () => {
    const fake = makeFakeWorker((_message, worker) => {
      queueMicrotask(() => worker.onerror?.());
    });
    const client = new CryptoWorkerClient(() => asWorker(fake), 1_000);

    await expect(
      client.deriveKek("correct horse battery staple", generateKdfParams())
    ).rejects.toThrow(/crashed/);
    expect(fake.terminated).toBe(1);
  });

  it("bounds the pending queue", async () => {
    const fake = makeFakeWorker(() => {
      // never respond
    });
    const client = new CryptoWorkerClient(() => asWorker(fake), 30);
    const params = generateKdfParams();

    const requests = Array.from({ length: 5 }, () =>
      client.deriveKek("correct horse battery staple", params)
    );
    const results = await Promise.allSettled(requests);

    expect(
      results.some(
        (result) =>
          result.status === "rejected" && /queue is full/.test(String(result.reason))
      )
    ).toBe(true);
    expect(fake.terminated).toBeGreaterThanOrEqual(1);
  });

  it("disposes the worker and rejects in-flight work", async () => {
    const fake = makeFakeWorker(() => {
      // never respond
    });
    const client = new CryptoWorkerClient(() => asWorker(fake), 1_000);
    const pending = client.deriveKek("correct horse battery staple", generateKdfParams());

    expect(client.mode).toBe("worker");
    client.dispose();
    await expect(pending).rejects.toThrow(/disposed/);
    expect(fake.terminated).toBe(1);
    expect(client.mode).toBe("inline");
  });

  it("reports inline mode without a worker", () => {
    const client = new CryptoWorkerClient(() => null);
    expect(client.mode).toBe("inline");
  });

  it("uses an injected null factory as the inline fallback", async () => {
    const client = new CryptoWorkerClient(() => null);
    const params = generateKdfParams();
    const key = await client.deriveKek("correct horse battery staple", params);
    expect(key).toBeInstanceOf(CryptoKey);
  }, 30_000);
});
