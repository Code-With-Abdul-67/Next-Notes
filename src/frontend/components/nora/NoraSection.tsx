"use client";

import { useEffect, useState, useRef } from "react";
import {
  Bot,
  ExternalLink,
  KeyRound,
  Layers,
  ChevronRight,
  Send,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  NORA_GITHUB_URL,
  NORA_MAX_KEY_POOL,
  NORA_MAX_IMPORT_KEYS,
  NORA_MODEL,
  getImportedKeys,
  getKeyPool,
  remainingSlots,
  subscribeKeys,
  getKeyStatus,
  checkAllKeyStatuses,
  askNora,
  KeyStatusDot,
  type KeyStatus,
} from "@/frontend/lib/nora";

interface Message {
  role: "user" | "assistant";
  text: string;
}

const STATUS_LABEL: Record<KeyStatus, string> = {
  green: "Healthy",
  yellow: "Degraded",
  red: "Exhausted",
  unknown: "Unknown",
};

export default function NoraSection() {
  const [importedCount, setImportedCount] = useState(0);
  const [statuses, setStatuses] = useState<KeyStatus[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sync = () => {
      setImportedCount(getImportedKeys().length);
      setStatuses(getKeyPool().keys.map((k) => getKeyStatus(k)));
    };
    sync();
    return subscribeKeys(sync);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const remaining = remainingSlots();
  const pct = Math.max(0, Math.min(100, (remaining / NORA_MAX_KEY_POOL) * 100));
  const pool = getKeyPool();

  const send = async () => {
    const prompt = input.trim();
    if (!prompt || sending) return;
    setError(null);
    setMessages((m) => [...m, { role: "user", text: prompt }]);
    setInput("");
    setSending(true);
    try {
      const { reply, keyIndex } = await askNora(prompt);
      setMessages((m) => [
        ...m,
        { role: "assistant", text: `${reply}\n\n_(answered by key #${keyIndex + 1})_` },
      ]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((m) => [...m, { role: "assistant", text: `⚠️ ${msg}` }]);
    } finally {
      setSending(false);
      setStatuses(getKeyPool().keys.map((k) => getKeyStatus(k)));
    }
  };

  const checkKeys = async () => {
    setChecking(true);
    setError(null);
    try {
      await checkAllKeyStatuses();
    } catch {
      setError("Could not reach Google to verify the keys.");
    } finally {
      setChecking(false);
      setStatuses(getKeyPool().keys.map((k) => getKeyStatus(k)));
    }
  };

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

      {/* Chat — ask Nora */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Bot size={16} className="text-accent" />
          <h3 className="text-sm font-bold text-white">Ask Nora</h3>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent-soft text-accent border border-accent font-mono">
            {NORA_MODEL}
          </span>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
          {messages.length === 0 && (
            <p className="text-xs text-white/35 italic py-2">
              Ask Nora anything — she answers using the first healthy Gemini key
              in the ladder. Send a message to test your key.
            </p>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === "user"
                    ? "bg-accent text-white rounded-br-md"
                    : "bg-white/[0.05] border border-white/10 text-white/85 rounded-bl-md"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-white/[0.05] border border-white/10 text-xs text-white/50">
                <Loader2 size={13} className="animate-spin text-accent" />
                Nora is thinking…
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Ask Nora…"
            disabled={sending}
            className="flex-1 h-11 rounded-xl glass-input px-4 text-sm text-white placeholder:text-white/25 outline-none focus:border-accent border border-white/10 transition-colors"
          />
          <button
            onClick={send}
            disabled={sending || !input.trim()}
            className="h-11 px-4 rounded-xl bg-accent text-white text-sm font-semibold shadow-lg hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
          >
            {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            Send
          </button>
        </div>
      </div>

      {/* Key pool status */}
      <div className="glass-panel rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound size={16} className="text-accent" />
            <h3 className="text-sm font-bold text-white">Gemini Key Pool</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-white/40 font-mono">
              {importedCount}/{NORA_MAX_KEY_POOL} slots filled
            </span>
            <button
              onClick={checkKeys}
              disabled={checking}
              className="flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium text-white/60 bg-white/5 border border-white/10 hover:text-white hover:bg-white/10 transition-all disabled:opacity-50"
            >
              <RefreshCw size={11} className={checking ? "animate-spin" : ""} />
              Check keys
            </button>
          </div>
        </div>

        {/* Progress bar — the limit left for the API keys */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-white/45">Keys remaining</span>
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

        {/* Per-key health segments (green / yellow / red) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] text-white/45">Key health</span>
            <div className="flex items-center gap-2.5 text-[10px] text-white/40">
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> ok</span>
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" /> warn</span>
              <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-red-500" /> out</span>
            </div>
          </div>
          <div className="flex gap-1">
            {pool.keys.map((k, i) => {
              const st = statuses[i] || getKeyStatus(k);
              const color =
                !k
                  ? "bg-white/[0.06]"
                  : st === "green"
                  ? "bg-emerald-400"
                  : st === "yellow"
                  ? "bg-amber-400"
                  : st === "red"
                  ? "bg-red-500"
                  : "bg-white/20";
              return (
                <div
                  key={i}
                  title={`slot ${i + 1}: ${k ? STATUS_LABEL[st] : "empty"}`}
                  className={`flex-1 h-2.5 rounded-full ${color} transition-colors duration-500`}
                />
              );
            })}
          </div>
        </div>

        <div className="flex items-start gap-3 text-[12px] text-white/50 leading-relaxed">
          <Layers size={14} className="text-accent shrink-0 mt-0.5" />
          <p>
            Keys are consumed <span className="text-white/80 font-medium">one after another</span>{" "}
            through an if/else ladder — when a key hits its rate limit, Nora
            automatically falls through to the next one. You can import up to{" "}
            {NORA_MAX_IMPORT_KEYS} of your own Gemini keys; the rest of the pool
            is filled by the 10 defaults in apikeys.json.
          </p>
        </div>

        {/* Ladder visualization */}
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/30 mb-2">
            Ladder order (1 → {NORA_MAX_KEY_POOL})
          </p>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {pool.keys.map((key, i) => {
              const st = statuses[i] || getKeyStatus(key);
              return (
                <div key={i} className="flex flex-col items-center gap-1">
                  <div
                    className={`w-full aspect-square rounded-lg border flex items-center justify-center text-[10px] font-bold transition-colors ${
                      key
                        ? st === "red"
                          ? "bg-red-500/15 border-red-500/40 text-red-300"
                          : st === "yellow"
                          ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                          : "bg-accent-soft border-accent text-accent"
                        : "bg-white/[0.03] border-white/[0.07] text-white/25"
                    }`}
                  >
                    {i + 1}
                  </div>
                  <KeyStatusDot status={st} />
                  {i < pool.keys.length - 1 && (
                    <ChevronRight size={10} className="text-white/20 -mt-0.5 hidden" />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {error && <p className="text-[11px] text-red-400">{error}</p>}
      </div>
    </div>
  );
}
