import { buildAad, decryptBytes } from "./format";
import { deriveKek, type KdfParams } from "./keys";
import type {
  CryptoWorkerPayload,
  CryptoWorkerRequest,
  CryptoWorkerResponse,
} from "./protocol";

const WORKER_TIMEOUT_MS = 15_000;
const MAX_CRASHES = 3;
const MAX_PENDING = 4;

type WorkerResult = CryptoKey | { id: string; plaintext: string }[];

type Pending = {
  resolve: (value: WorkerResult) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

type Queued = {
  id: number;
  payload: CryptoWorkerPayload;
  resolve: (value: WorkerResult) => void;
  reject: (reason: Error) => void;
};

function defaultWorkerFactory(): Worker | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
}

/**
 * Bounded client for the crypto worker.
 *
 * Requests are serialized through a small FIFO queue (MAX_PENDING includes the
 * active request). A timeout or worker error terminates the worker, counts the
 * crash, and rejects queued work, so a hung request cannot wedge the page. When
 * Workers are unavailable (SSR, tests) or the crash budget is exhausted, work
 * falls back inline.
 */
export class CryptoWorkerClient {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private queue: Queued[] = [];
  private activeId: number | null = null;
  private nextId = 1;
  private crashes = 0;
  private readonly factory: (() => Worker | null) | null;
  private readonly timeoutMs: number;

  constructor(
    factory: (() => Worker | null) | null = defaultWorkerFactory,
    timeoutMs = WORKER_TIMEOUT_MS
  ) {
    this.factory = factory;
    this.timeoutMs = timeoutMs;
  }

  async deriveKek(password: string, params: KdfParams): Promise<CryptoKey> {
    const result = await this.request({ type: "deriveKek", password, params });
    if (!(result instanceof CryptoKey)) {
      throw new Error("Crypto worker returned an invalid KEK");
    }
    return result;
  }

  async decryptBatch(
    key: CryptoKey,
    items: { id: string; ciphertext: string; aadParts: string[] }[]
  ): Promise<{ id: string; plaintext: string }[]> {
    const result = await this.request({ type: "decryptBatch", key, items });
    if (!Array.isArray(result)) {
      throw new Error("Crypto worker returned an invalid batch");
    }
    return result;
  }

  /** Current execution path. "inline" means the main thread. */
  get mode(): "worker" | "inline" {
    return this.worker ? "worker" : "inline";
  }

  /** Terminate the worker and reject all in-flight work. Call on lock, logout, or unmount. */
  dispose(): void {
    this.terminate();
    this.activeId = null;
    const error = new Error("Crypto worker disposed");
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
    for (const queued of this.queue) queued.reject(error);
    this.queue = [];
    this.crashes = 0;
  }

  private async request(payload: CryptoWorkerPayload): Promise<WorkerResult> {
    if (!this.ensureWorker()) return this.fallback(payload);
    if (this.pending.size + this.queue.length >= MAX_PENDING) {
      throw new Error("Crypto worker queue is full");
    }

    const id = this.nextId++;
    return new Promise<WorkerResult>((resolve, reject) => {
      this.queue.push({ id, payload, resolve, reject });
      this.pump();
    });
  }

  private pump(): void {
    if (this.activeId !== null || this.queue.length === 0) return;

    const worker = this.ensureWorker();
    if (!worker) {
      const queued = this.queue.shift();
      if (!queued) return;
      void this.fallback(queued.payload).then(queued.resolve, queued.reject);
      this.pump();
      return;
    }

    const next = this.queue.shift();
    if (!next) return;
    this.activeId = next.id;

    const timer = setTimeout(() => {
      this.pending.delete(next.id);
      this.activeId = null;
      this.handleCrash();
      next.reject(new Error("Crypto worker timed out"));
    }, this.timeoutMs);

    this.pending.set(next.id, {
      resolve: next.resolve,
      reject: next.reject,
      timer,
    });

    try {
      worker.postMessage({ ...next.payload, id: next.id } as CryptoWorkerRequest);
    } catch {
      clearTimeout(timer);
      this.pending.delete(next.id);
      this.activeId = null;
      this.terminate();
      void this.fallback(next.payload).then(next.resolve, next.reject);
      this.pump();
    }
  }

  private ensureWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (!this.factory || this.crashes >= MAX_CRASHES) return null;

    const worker = this.factory();
    if (!worker) return null;

    worker.onmessage = (event: MessageEvent<CryptoWorkerResponse>) => {
      this.handleMessage(event.data);
    };
    worker.onerror = () => {
      this.handleCrash();
    };
    worker.onmessageerror = () => {
      this.handleCrash();
    };
    this.worker = worker;
    return worker;
  }

  private handleMessage(response: CryptoWorkerResponse): void {
    const pending = this.pending.get(response.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pending.delete(response.id);
    this.activeId = null;
    this.crashes = 0;

    if (response.ok) pending.resolve(response.result);
    else pending.reject(new Error(response.error));
    this.pump();
  }

  private handleCrash(): void {
    this.crashes++;
    this.terminate();
    this.activeId = null;

    const error = new Error("Crypto worker crashed");
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
    for (const queued of this.queue) queued.reject(error);
    this.queue = [];
  }

  private terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private async fallback(payload: CryptoWorkerPayload): Promise<WorkerResult> {
    if (payload.type === "deriveKek") {
      return deriveKek(payload.password, payload.params);
    }
    const result: { id: string; plaintext: string }[] = [];
    for (const item of payload.items) {
      const plaintext = await decryptBytes(
        item.ciphertext,
        payload.key,
        buildAad(item.aadParts)
      );
      result.push({ id: item.id, plaintext: new TextDecoder().decode(plaintext) });
    }
    return result;
  }
}

const defaultClient = new CryptoWorkerClient();

/** Derive the KEK off the main thread when possible. */
export function deriveKekInWorker(password: string, params: KdfParams): Promise<CryptoKey> {
  return defaultClient.deriveKek(password, params);
}

/** Decrypt a batch off the main thread when possible. */
export function decryptBatchInWorker(
  key: CryptoKey,
  items: { id: string; ciphertext: string; aadParts: string[] }[]
): Promise<{ id: string; plaintext: string }[]> {
  return defaultClient.decryptBatch(key, items);
}
