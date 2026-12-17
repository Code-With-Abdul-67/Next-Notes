/**
 * Nora AI agent — Gemini API key pool management.
 *
 * The agent rotates through a pool of up to 10 keys, consuming them one
 * after another via an explicit if/else ladder (see getKeyByLadder).
 * Users can import their own Gemini keys (up to 5); the remaining slots
 * are filled by Nora default placeholder keys until the pool is full.
 *
 * Nora is still in development — the ladder and pool are fully wired so
 * the agent can start consuming keys the moment it ships.
 */

export const NORA_MAX_IMPORT_KEYS = 5;
export const NORA_MAX_KEY_POOL = 10;
export const NORA_GITHUB_URL = "https://github.com/Code-With-Abdul-67/Next-Notes";

const STORAGE_KEY = "next_notes_nora_api_keys";
const CHANGE_EVENT = "nora-keys-changed";

/** Load the user-imported keys from localStorage. */
export function getImportedKeys(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

/** Persist the imported keys and notify subscribers. */
export function saveImportedKeys(keys: string[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(keys.slice(0, NORA_MAX_IMPORT_KEYS)));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

/** Add a user key to the pool (max 5). Returns an error string on failure. */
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

/** Remove a user key by its position in the imported list. */
export function removeApiKey(index: number) {
  const keys = getImportedKeys();
  if (index < 0 || index >= keys.length) return;
  keys.splice(index, 1);
  saveImportedKeys(keys);
}

/**
 * The full pool of up to 10 slots: imported keys first, then Nora default
 * placeholder slots (null) to fill the rest.
 */
export function getKeyPool(): {
  keys: (string | null)[];
  importedCount: number;
  defaultCount: number;
} {
  const imported = getImportedKeys();
  const keys: (string | null)[] = [...imported];
  const defaultCount = NORA_MAX_KEY_POOL - imported.length;
  for (let i = 0; i < defaultCount; i++) keys.push(null);
  return { keys, importedCount: imported.length, defaultCount };
}

/** Keys left in the pool — the "limit left" shown by the progress bar. */
export function remainingSlots(): number {
  return NORA_MAX_KEY_POOL - getImportedKeys().length;
}

/**
 * IF/ELSE LADDER — picks the key at `index` by walking the pool one branch
 * at a time. Written as an explicit chain (not array indexing) so the agent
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

/**
 * Returns the index of the next usable key by walking the ladder in order.
 * Returns -1 when no slot holds a real key. Demonstrates the failover
 * path the agent will take when a key is exhausted (429/error).
 */
export function nextAvailableKeyIndex(): number {
  for (let i = 0; i < ladderLength(); i++) {
    if (getKeyByLadder(i)) return i;
  }
  return -1;
}

/** Subscribe to key-pool changes (localStorage + in-tab custom event). */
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

/** Mask a key for display (e.g. AIza…xxxx). */
export function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}
