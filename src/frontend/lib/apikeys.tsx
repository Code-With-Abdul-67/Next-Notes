"use client";

import { recordUsage, estimateTokens } from "./noraUsage";

/**
 * Nora AI agent — the SenseNova key engine.
 *
 * This module owns the API key pool for the Nora agent:
 *  - up to 10 slots, filled ONLY by the user's own keys (localStorage) — no
 *    keys are shipped in the codebase, so nothing sensitive ever hits git;
 *  - keys are consumed ONE AFTER ANOTHER through an explicit if/else ladder
 *    (getKeyByLadder), exactly as specified;
 *  - each key carries a health status (green / yellow / red) verified against
 *    SenseNova's servers (checkKeyStatus) and shown as a segmented bar;
 *  - when a key is exhausted (HTTP 429), askNora marks it red and falls
 *    through to the next key automatically.
 */

export const NORA_MAX_KEY_POOL = 10;
export const NORA_MAX_IMPORT_KEYS = 10;
export const NORA_GITHUB_URL = "https://github.com/Code-With-Abdul-67/Next-Notes";
export const NORA_MODEL = "sensenova-6.8-flash-lite";

export type KeyStatus = "green" | "yellow" | "red" | "unknown";

const IMPORTED_STORAGE_KEY = "next_notes_nora_api_keys";
const STATUS_STORAGE_KEY = "next_notes_nora_key_statuses";
const ERROR_STORAGE_KEY = "next_notes_nora_key_errors";
const CHANGE_EVENT = "nora-keys-changed";

// ─── Imported keys (localStorage, max NORA_MAX_IMPORT_KEYS) ────────────────

export function getImportedKeys(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(IMPORTED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function saveImportedKeys(keys: string[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    IMPORTED_STORAGE_KEY,
    JSON.stringify(keys.slice(0, NORA_MAX_IMPORT_KEYS))
  );
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function addApiKey(key: string): { ok: boolean; error?: string } {
  const clean = key.trim();
  if (!clean) return { ok: false, error: "API key cannot be empty." };
  const keys = getImportedKeys();
  if (keys.length >= NORA_MAX_IMPORT_KEYS)
    return { ok: false, error: `You can import up to ${NORA_MAX_IMPORT_KEYS} keys.` };
  if (keys.includes(clean)) return { ok: false, error: "That key is already imported." };
  saveImportedKeys([...keys, clean]);
  return { ok: true };
}

export function removeApiKey(index: number) {
  const keys = getImportedKeys();
  if (index < 0 || index >= keys.length) return;
  keys.splice(index, 1);
  saveImportedKeys(keys);
}

// ─── Pool assembly ──────────────────────────────────────────────────────────

/**
 * The full pool of up to 10 slots, filled ONLY with the user's own keys
 * (imported first). Remaining slots are null — no keys ship in the codebase.
 */
export function getKeyPool(): {
  keys: (string | null)[];
  importedCount: number;
  defaultCount: number;
} {
  const imported = getImportedKeys();
  const keys: (string | null)[] = [...imported];
  const slotsLeft = Math.max(0, NORA_MAX_KEY_POOL - keys.length);
  for (let i = 0; i < slotsLeft; i++) keys.push(null);
  return {
    keys,
    importedCount: imported.length,
    defaultCount: 0,
  };
}

/** Keys left in the pool — the "limit left" shown by the progress bar. */
export function remainingSlots(): number {
  return NORA_MAX_KEY_POOL - getImportedKeys().length;
}

/**
 * IF/ELSE LADDER — picks the key at `index` by walking the pool one branch at
 * a time. Written as an explicit chain (not array indexing) so the agent
 * literally consumes keys one after another, exactly as specified.
 */
export function getKeyByLadder(index: number): string | null {
  const pool = getKeyPool().keys;
  if (index === 0) return pool[0];
  else if (index === 1) return pool[1];
  else if (index === 2) return pool[2];
  else if (index === 3) return pool[3];
  else if (index === 4) return pool[4];
  else if (index === 5) return pool[5];
  else if (index === 6) return pool[6];
  else if (index === 7) return pool[7];
  else if (index === 8) return pool[8];
  else if (index === 9) return pool[9];
  return null;
}

/** Number of usable ladder rungs (always ≤ 10). */
export function ladderLength(): number {
  return Math.min(NORA_MAX_KEY_POOL, getKeyPool().keys.length);
}

/** Index of the next usable key by walking the ladder in order (-1 if none). */
export function nextAvailableKeyIndex(): number {
  for (let i = 0; i < ladderLength(); i++) {
    if (getKeyByLadder(i)) return i;
  }
  return -1;
}

// ─── Key health status (green / yellow / red) ───────────────────────────────

export function getKeyStatuses(): Record<string, KeyStatus> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STATUS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setKeyStatus(key: string, status: KeyStatus) {
  if (typeof window === "undefined" || !key) return;
  const statuses = getKeyStatuses();
  statuses[key] = status;
  localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(statuses));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function getKeyStatus(key: string | null): KeyStatus {
  if (!key) return "unknown";
  return getKeyStatuses()[key] || "unknown";
}

/** Last error (e.g. "Forbidden") reported by the provider for a key. */
export function getKeyStatusError(key: string | null): string {
  if (!key || typeof window === "undefined") return "";
  try {
    const map = JSON.parse(localStorage.getItem(ERROR_STORAGE_KEY) || "{}");
    return map[key] || "";
  } catch {
    return "";
  }
}

function setKeyStatusError(key: string, err: string) {
  if (typeof window === "undefined" || !key) return;
  try {
    const map = JSON.parse(localStorage.getItem(ERROR_STORAGE_KEY) || "{}");
    if (err) map[key] = err;
    else delete map[key];
    localStorage.setItem(ERROR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

/**
 * Ask SenseNova what the status of a key is. The /models probe returns 200
 * (healthy), 401/403 (forbidden/invalid), 429 (quota exhausted).
 */
export async function checkKeyStatus(key: string): Promise<KeyStatus> {
  try {
    const res = await fetch("/api/nora/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key }),
    });
    const data = await res.json().catch(() => ({}));
    const status: KeyStatus =
      data.status === "green" || data.status === "red" ? data.status : "yellow";
    setKeyStatus(key, status);
    setKeyStatusError(
      key,
      status === "green" ? "" : (data.error as string) || `HTTP ${data.httpStatus}`
    );
    return status;
  } catch (e) {
    setKeyStatus(key, "yellow");
    setKeyStatusError(key, String(e));
    return "yellow";
  }
}

/** Verify every key in the pool and return the per-slot statuses. */
export async function checkAllKeyStatuses(): Promise<(KeyStatus | null)[]> {
  const pool = getKeyPool().keys;
  const results: (KeyStatus | null)[] = [];
  for (const key of pool) {
    if (!key) {
      results.push(null);
      continue;
    }
    results.push(await checkKeyStatus(key));
  }
  return results;
}

// ─── The agent ──────────────────────────────────────────────────────────────

export interface NoraReply {
  reply: string;
  keyIndex: number;
  /** Token usage reported by the provider, when it sends one. */
  usage: { total_tokens?: number } | null;
}

export interface AskNoraOptions {
  /** Note ids resolved from @ mentions — the server loads only notes the user owns. */
  noteIds?: string[];
  signal?: AbortSignal;
}

/**
 * Ask Nora. Walks the if/else ladder one key at a time; on a 429 (exhausted)
 * it marks the key red and automatically falls through to the next key. When
 * every key is exhausted or invalid it throws with the last error.
 */
export async function askNora(prompt: string, opts?: AskNoraOptions): Promise<NoraReply> {
  const pool = getKeyPool().keys;
  let lastError = "";
  let lastAttempt = -1;
  for (let i = 0; i < pool.length; i++) {
    const key = pool[i];
    if (!key) continue;
    lastAttempt = i;
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/nora/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, key, noteIds: opts?.noteIds }),
        signal: opts?.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 200 && data.reply) {
        setKeyStatus(key, "green");
        recordUsage({
          keyIndex: i,
          tokens: data.usage?.total_tokens ?? estimateTokens(prompt, data.reply as string),
          ms: Date.now() - startedAt,
          ok: true,
        });
        return { reply: data.reply as string, keyIndex: i, usage: data.usage ?? null };
      }
      if (res.status === 429) {
        setKeyStatus(key, "red");
        setKeyStatusError(key, "rate limit exhausted (429)");
        lastError = "key exhausted (429)";
        continue;
      }
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        setKeyStatus(key, "red");
        const err = (data.error as string) || `key rejected (${res.status})`;
        setKeyStatusError(key, err);
        lastError = err;
        continue;
      }
      setKeyStatus(key, "yellow");
      setKeyStatusError(key, (data.error as string) || `HTTP ${res.status}`);
      lastError = (data.error as string) || `HTTP ${res.status}`;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") throw e; // user pressed stop — do not burn the next key
      setKeyStatus(key, "yellow");
      setKeyStatusError(key, String(e));
      lastError = String(e);
    }
  }
  recordUsage({ keyIndex: lastAttempt < 0 ? 0 : lastAttempt, tokens: 0, ms: 0, ok: false });
  throw new Error(lastError || "No usable API keys available.");
}

export type NoraNotesAction = "summarize" | "grammar";
/**
 * Run a note-wide template action (summarize all notes / fix grammar in notes).
 * The server gathers the notes and builds the prompt; this walks the same
 * if/else key ladder as askNora, falling through on 429/401/403.
 */
export async function runNotesAction(
  action: NoraNotesAction
): Promise<NoraReply> {
  const pool = getKeyPool().keys;
  let lastError = "";
  let lastAttempt = -1;
  for (let i = 0; i < pool.length; i++) {
    const key = pool[i];
    if (!key) continue;
    lastAttempt = i;
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/nora/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, key }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 200 && data.reply) {
        setKeyStatus(key, "green");
        recordUsage({
          keyIndex: i,
          tokens: data.usage?.total_tokens ?? estimateTokens(action, data.reply as string),
          ms: Date.now() - startedAt,
          ok: true,
        });
        return { reply: data.reply as string, keyIndex: i, usage: data.usage ?? null };
      }
      if (res.status === 429) {
        setKeyStatus(key, "red");
        setKeyStatusError(key, "rate limit exhausted (429)");
        lastError = "key exhausted (429)";
        continue;
      }
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        setKeyStatus(key, "red");
        const err = (data.error as string) || `key rejected (${res.status})`;
        setKeyStatusError(key, err);
        lastError = err;
        continue;
      }
      setKeyStatus(key, "yellow");
      setKeyStatusError(key, (data.error as string) || `HTTP ${res.status}`);
      lastError = (data.error as string) || `HTTP ${res.status}`;
    } catch (e) {
      setKeyStatus(key, "yellow");
      setKeyStatusError(key, String(e));
      lastError = String(e);
    }
  }
  recordUsage({ keyIndex: lastAttempt < 0 ? 0 : lastAttempt, tokens: 0, ms: 0, ok: false });
  throw new Error(lastError || "No usable API keys available.");
}

export interface RewriteResult {
  suggestion: string | null;
  keyIndex: number;
}

/**
 * Ask Nora to fix spelling/grammar in `text`. Same ladder as askNora; returns
 * the first non-null suggestion, or null when nothing needed changing.
 */
export async function rewriteText(text: string): Promise<RewriteResult> {
  const pool = getKeyPool().keys;
  let lastError = "";
  let lastAttempt = -1;
  for (let i = 0; i < pool.length; i++) {
    const key = pool[i];
    if (!key) continue;
    lastAttempt = i;
    const startedAt = Date.now();
    try {
      const res = await fetch("/api/nora/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, key }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 200) {
        setKeyStatus(key, "green");
        const suggestion = typeof data.suggestion === "string" ? (data.suggestion as string) : null;
        recordUsage({
          keyIndex: i,
          tokens: data.usage?.total_tokens ?? estimateTokens(text, suggestion ?? ""),
          ms: Date.now() - startedAt,
          ok: true,
        });
        return { suggestion, keyIndex: i };
      }
      if (res.status === 429) {
        setKeyStatus(key, "red");
        setKeyStatusError(key, "rate limit exhausted (429)");
        lastError = "key exhausted (429)";
        continue;
      }
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        setKeyStatus(key, "red");
        const err = (data.error as string) || `key rejected (${res.status})`;
        setKeyStatusError(key, err);
        lastError = err;
        continue;
      }
      setKeyStatus(key, "yellow");
      setKeyStatusError(key, (data.error as string) || `HTTP ${res.status}`);
      lastError = (data.error as string) || `HTTP ${res.status}`;
    } catch (e) {
      setKeyStatus(key, "yellow");
      setKeyStatusError(key, String(e));
      lastError = String(e);
    }
  }
  recordUsage({ keyIndex: lastAttempt < 0 ? 0 : lastAttempt, tokens: 0, ms: 0, ok: false });
  throw new Error(lastError || "No usable API keys available.");
}

export function subscribeKeys(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/** Tiny presentational dot for a key's health (kept here because this is the
 *  .tsx module the user asked for — the pool UI can reuse it). */
export function KeyStatusDot({ status }: { status: KeyStatus }) {
  const color =
    status === "green"
      ? "bg-emerald-400"
      : status === "yellow"
      ? "bg-amber-400"
      : status === "red"
      ? "bg-red-500"
      : "bg-white/15";
  return <span className={`inline-block w-2 h-2 rounded-full ${color} shrink-0`} />;
}
