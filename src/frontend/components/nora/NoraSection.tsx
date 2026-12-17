"use client";

import { useEffect, useState, useRef } from "react";
import {
  Bot,
  Send,
  Loader2,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  NORA_MODEL,
  askNora,
  runNotesAction,
} from "@/frontend/lib/nora";

interface Message {
  role: "user" | "assistant";
  text: string;
}

export default function NoraSection() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const prompt = input.trim();
    if (!prompt || sending) return;
    setMessages((m) => [...m, { role: "user", text: prompt }]);
    setInput("");
    setSending(true);
    try {
      const { reply } = await askNora(prompt);
      setMessages((m) => [...m, { role: "assistant", text: reply }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((m) => [...m, { role: "assistant", text: `⚠️ ${msg}` }]);
    } finally {
      setSending(false);
    }
  };

  const runTemplate = async (action: "summarize" | "grammar") => {
    if (sending) return;
    const label =
      action === "summarize" ? "Summarize all notes" : "Fix grammar in notes";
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
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-6 pb-24 md:pb-16">
      {/* Hero */}
      <div className="glass-panel rounded-3xl p-8 relative overflow-hidden">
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

      {/* Chat — ask Nora */}
      <div className="glass-panel rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <h3 className="text-sm font-bold text-white">Ask Nora</h3>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent-soft text-accent border border-accent font-mono">
            {NORA_MODEL}
          </span>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
          {messages.length === 0 && (
            <p className="text-xs text-white/35 italic py-2">
              Ask Nora anything, or use a template below — she answers using
              the first healthy SenseNova key in the ladder. Add your keys in
              Settings → Nora AI.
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
    </div>
  );
}
