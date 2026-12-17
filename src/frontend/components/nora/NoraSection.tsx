"use client";

import { useEffect, useState } from "react";
import {
  Bot,
  ExternalLink,
  KeyRound,
  Layers,
  ChevronRight,
} from "lucide-react";
import {
  NORA_GITHUB_URL,
  NORA_MAX_KEY_POOL,
  NORA_MAX_IMPORT_KEYS,
  getImportedKeys,
  getKeyPool,
  remainingSlots,
  subscribeKeys,
} from "@/frontend/lib/nora";

export default function NoraSection() {
  const [importedCount, setImportedCount] = useState(0);

  useEffect(() => {
    const sync = () => setImportedCount(getImportedKeys().length);
    sync();
    return subscribeKeys(sync);
  }, []);

  const remaining = remainingSlots();
  const pct = Math.max(0, Math.min(100, (remaining / NORA_MAX_KEY_POOL) * 100));
  const pool = getKeyPool();

  return (
    <div className="max-w-3xl mx-auto w-full space-y-6 pb-24 md:pb-16">
      {/* Hero */}
      <div className="glass-panel rounded-3xl p-8 relative overflow-hidden">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-accent-soft border border-accent flex items-center justify-center text-accent shadow-lg">
              <Bot size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                Nora AI
              </h2>
              <p className="text-xs text-white/50">
                Your intelligent note-taking companion
              </p>
            </div>
          </div>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 border border-amber-500/30 text-amber-300">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            In Development
          </span>
        </div>

        {/* Development notice */}
        <div className="mt-6 rounded-2xl border border-accent bg-accent-soft p-5">
          <p className="text-sm text-white/80 leading-relaxed">
            <span className="font-semibold text-white">Nora is in development.</span>{" "}
            Kindly visit the GitHub repository to see the latest build and all
            the newest features as they ship.
          </p>
          <a
            href={NORA_GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 px-4 h-10 rounded-xl bg-accent text-white text-sm font-semibold shadow-lg hover:opacity-90 transition-opacity"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.72-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.18-1.49 3.14-1.18 3.14-1.18.63 1.59.24 2.76.12 3.05.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.35.77 1.05.77 2.12 0 1.53-.01 2.76-.01 3.14 0 .3.2.66.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
            </svg>
            Visit GitHub Repo
            <ExternalLink size={13} className="opacity-70" />
          </a>
        </div>
      </div>

      {/* Key pool status */}
      <div className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound size={16} className="text-accent" />
            <h3 className="text-sm font-bold text-white">Gemini Key Pool</h3>
          </div>
          <span className="text-[11px] text-white/40 font-mono">
            {importedCount}/{NORA_MAX_KEY_POOL} slots filled
          </span>
        </div>

        {/* Progress bar — the limit left for the API keys */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-white/45">
              Keys remaining
            </span>
            <span className="text-[11px] font-semibold text-accent font-mono">
              {remaining} / {NORA_MAX_KEY_POOL}
            </span>
          </div>
          <div className="h-2 rounded-full bg-white/5 border border-white/5 overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-start gap-3 text-[12px] text-white/50 leading-relaxed">
          <Layers size={14} className="text-accent shrink-0 mt-0.5" />
          <p>
            Keys are consumed <span className="text-white/80 font-medium">one after another</span>{" "}
            through an if/else ladder — when a key hits its rate limit, Nora
            automatically falls through to the next one. You can import up to{" "}
            {NORA_MAX_IMPORT_KEYS} of your own Gemini keys; the rest of the pool
            is filled by Nora defaults.
          </p>
        </div>

        {/* Ladder visualization */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/30 mb-2">
            Ladder order (1 → 10)
          </p>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {pool.keys.map((key, i) => (
              <div
                key={i}
                className="flex flex-col items-center gap-1"
                title={key ? "Your imported key" : "Nora default"}
              >
                <div
                  className={`w-full aspect-square rounded-lg border flex items-center justify-center text-[10px] font-bold transition-colors ${
                    key
                      ? "bg-accent-soft border-accent text-accent"
                      : "bg-white/[0.03] border-white/[0.07] text-white/25"
                  }`}
                >
                  {i + 1}
                </div>
                {i < pool.keys.length - 1 && (
                  <ChevronRight size={10} className="text-white/20 -mt-0.5" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
