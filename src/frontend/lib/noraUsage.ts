"use client";

/**
 * Nora usage tracking — a small localStorage ring buffer of request samples.
 *
 * Nothing leaves the browser: samples exist so Settings can draw the usage
 * ribbon and per-key totals. Tokens come from the provider's `usage` field when
 * it sends one, otherwise they are estimated from the prompt/reply lengths.
 */

export interface UsageSample {
  at: number;
  keyIndex: number;
  tokens: number;
  ms: number;
  ok: boolean;
}

export type UsageRange = "7d" | "14d" | "30d";

const STORAGE_KEY = "next_notes_nora_usage";
const CHANGE_EVENT = "nora-usage-changed";
const MAX_SAMPLES = 500;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const RANGE_DAYS: Record<UsageRange, number> = { "7d": 7, "14d": 14, "30d": 30 };

function readAll(): UsageSample[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is UsageSample =>
        !!s &&
        typeof s.at === "number" &&
        typeof s.tokens === "number" &&
        typeof s.keyIndex === "number"
    );
  } catch {
    return [];
  }
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function recordUsage(sample: Omit<UsageSample, "at">): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  const kept = readAll().filter((s) => now - s.at < MAX_AGE_MS);
  kept.push({ ...sample, at: now });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept.slice(-MAX_SAMPLES)));
  } catch {
    /* quota — drop the write, the chart just stops growing */
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

/** One point per day, oldest first; days without usage are 0 so the line never gaps. */
export function getUsageSeries(range: UsageRange = "14d"): { label: string; value: number }[] {
  const days = RANGE_DAYS[range];
  const today = startOfDay(Date.now());
  const start = today - (days - 1) * DAY_MS;
  const buckets = new Array<number>(days).fill(0);

  for (const sample of readAll()) {
    const index = Math.round((startOfDay(sample.at) - start) / DAY_MS);
    if (index >= 0 && index < days) buckets[index] += sample.tokens;
  }

  return buckets.map((value, i) => {
    const d = new Date(start + i * DAY_MS);
    return {
      label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      value,
    };
  });
}

export function getUsageTotal(range: UsageRange = "14d"): number {
  return getUsageSeries(range).reduce((sum, point) => sum + point.value, 0);
}

export function getUsageByKey(): { keyIndex: number; tokens: number; requests: number }[] {
  const byKey = new Map<number, { tokens: number; requests: number }>();
  for (const sample of readAll()) {
    const entry = byKey.get(sample.keyIndex) ?? { tokens: 0, requests: 0 };
    entry.tokens += sample.tokens;
    entry.requests += 1;
    byKey.set(sample.keyIndex, entry);
  }
  return Array.from(byKey.entries())
    .map(([keyIndex, v]) => ({ keyIndex, ...v }))
    .sort((a, b) => a.keyIndex - b.keyIndex);
}

/** Subscribe to usage changes (same event the key store uses). */
export function subscribeUsage(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export function estimateTokens(prompt: string, reply: string): number {
  return Math.ceil(prompt.length / 4) + Math.ceil(reply.length / 4);
}
