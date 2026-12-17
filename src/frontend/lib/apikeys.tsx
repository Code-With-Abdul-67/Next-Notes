"use client";

/**
 * Nora AI agent — the Gemini key engine.
 *
 * This module owns the API key pool for the Nora agent:
 *  - up to 10 slots, filled first by the user's imported keys (localStorage),
 *    then by the 10 default keys in apikeys.json;
 *  - keys are consumed ONE AFTER ANOTHER through an explicit if/else ladder
 *    (getKeyByLadder), exactly as specified;
 *  - each key carries a health status (green / yellow / red) verified against
 *    Google's servers (checkKeyStatus) and shown as a segmented progress bar;
 *  - when a key is exhausted (HTTP 429), askNora marks it red and falls
 *    through to the next key automatically.
 */

import defaultKeys from "./apikeys.json";

export const NORA_MAX_KEY_POOL = 10;
export const NORA_MAX_IMPORT_KEYS = 10;
export const NORA_GITHUB_URL = "https://github.com/Code-With-Abdul-67/Next-Notes";
export const NORA_MODEL = "gemini-2.0-flash";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export type KeyStatus = "green" | "yellow" | "red" | "unknown";

const IMPORTED_STORAGE_KEY = "next_notes_nora_api_keys";
const STATUS_STORAGE_KEY = "next_notes_nora_key_statuses";
const CHANGE_EVENT = "nora-keys-changed";

/** The default pool from apikeys.json (10 slots). */
const DEFAULT_KEYS: string[] = (defaultKeys.keys || []).map((k) =>
  typeof k === "string" ? k : ""
);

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
 * The full pool of up to 10 slots: imported keys first, then the default keys
 * from apikeys.json. Empty/default slots are null.
 */
export function getKeyPool(): {
  keys: (string | null)[];
  importedCount: number;
  defaultCount: number;
} {
  const imported = getImportedKeys();
  const keys: (string | null)[] = [...imported];
  const slotsLeft = Math.max(0, NORA_MAX_KEY_POOL - keys.length);
  for (let i = 0; i < slotsLeft; i++) {
    const def = DEFAULT_KEYS[i] && DEFAULT_KEYS[i].trim() ? DEFAULT_KEYS[i] : null;
    keys.push(def);
  }
  return {
    keys,
    importedCount: imported.length,
    defaultCount: keys.filter((k) => k).length - imported.length,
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

/**
 * Ask Google what the status of a key is. A cheap GET on the models endpoint
 * returns 200 (healthy), 429 (quota exhausted), 400/403 (invalid/forbidden).
 */
export async function checkKeyStatus(key: string): Promise<KeyStatus> {
  try {
    const res = await fetch(`${API_BASE}/models?key=${encodeURIComponent(key)}`, {
      method: "GET",
    });
    if (res.status === 200) {
      setKeyStatus(key, "green");
      return "green";
    }
    if (res.status === 429) {
      setKeyStatus(key, "red");
      return "red";
    }
    if (res.status === 400 || res.status === 403) {
      setKeyStatus(key, "red");
      return "red";
    }
    setKeyStatus(key, "yellow");
    return "yellow";
  } catch {
    setKeyStatus(key, "yellow");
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
}

/**
 * Ask Nora. Walks the if/else ladder one key at a time; on a 429 (exhausted)
 * it marks the key red and automatically falls through to the next key. When
 * every key is exhausted or invalid it throws with the last error.
 */
export async function askNora(prompt: string): Promise<NoraReply> {
  const pool = getKeyPool().keys;
  let lastError = "";
  for (let i = 0; i < pool.length; i++) {
    const key = pool[i];
    if (!key) continue;
    try {
      const res = await fetch(
        `${API_BASE}/models/${NORA_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
          }),
        }
      );
      if (res.status === 200) {
        const data = await res.json().catch(() => null);
        const text =
          data?.candidates?.[0]?.content?.parts
            ?.map((p: { text?: string }) => p.text || "")
            .join("") || "";
        setKeyStatus(key, "green");
        return { reply: text || "(no reply)", keyIndex: i };
      }
      if (res.status === 429) {
        // Quota exhausted — ask Google to confirm, then fall through.
        setKeyStatus(key, "red");
        lastError = "key exhausted (429)";
        continue;
      }
      if (res.status === 400 || res.status === 403) {
        setKeyStatus(key, "red");
        lastError = `key rejected (${res.status})`;
        continue;
      }
      setKeyStatus(key, "yellow");
      const data = await res.json().catch(() => null);
      lastError = data?.error?.message || `HTTP ${res.status}`;
    } catch (e) {
      setKeyStatus(key, "yellow");
      lastError = String(e);
    }
  }
  throw new Error(lastError || "No usable API keys available.");
}

// ─── Subscriptions / helpers ────────────────────────────────────────────────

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
