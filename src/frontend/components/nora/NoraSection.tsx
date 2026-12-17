"use client";

import { useEffect, useState, useRef } from "react";
import {
  Bot,
  KeyRound,
  Layers,
  ChevronRight,
  Send,
  Loader2,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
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
  runNotesAction,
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
      const { reply } = await askNora(prompt);
      setMessages((m) => [
        ...m,
        { role: "assistant", text: reply },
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

  const runTemplate = async (action: "summarize" | "grammar") => {
    if (sending) return;
    const label =
      action === "summarize" ? "Summarize all notes" : "Fix grammar in notes";
    setError(null);
    setMessages((m) => [...m, { role: "user", text: label }]);
    setSending(true);
    try {
      const { reply } = await runNotesAction(action);
      setMessages((m) => [...m, { role: "assistant", text: reply }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((m) => [...m, { role: "assistant", text: `⚠️ ${msg}` }]);
    } finally {
      setSending(false);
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
              Ask Nora anything — she answers using the first healthy SenseNova key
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

        {/* Template quick-actions — one click runs a note-wide action */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => runTemplate("summarize")}
            disabled={sending}
            title="Nora reads all your notes and gives one organized summary"
            className="flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-medium text-white/70 bg-white/5 border border-white/10 hover:bg-accent-soft hover:text-accent hover:border-accent/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sparkles size={13} className="text-accent" />
            Summarize all notes
          </button>
          <button
            onClick={() => runTemplate("grammar")}
            disabled={sending}
            title="Nora reviews all your notes and returns the corrected text"
            className="flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-medium text-white/70 bg-white/5 border border-white/10 hover:bg-accent-soft hover:text-accent hover:border-accent/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Wand2 size={13} className="text-accent" />
            Fix grammar in notes
          </button>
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
            <h3 className="text-sm font-bold text-white">SenseNova Key Pool</h3>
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
            {NORA_MAX_IMPORT_KEYS} of your own SenseNova keys in Settings — they
            stay in your browser and are used one after another.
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
