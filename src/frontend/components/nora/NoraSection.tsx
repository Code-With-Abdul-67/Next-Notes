"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Sparkles, Wand2, FileText } from "lucide-react";
import PromptBar from "@/frontend/components/reactbits/PromptBar/PromptBar";
import type { PromptBarSource } from "@/frontend/components/reactbits/PromptBar/PromptBar";
import LatticeLoader from "@/frontend/components/reactbits/LatticeLoader/LatticeLoader";
import { NORA_MODEL, askNora, runNotesAction } from "@/frontend/lib/nora";
import { useThemeTokens } from "@/frontend/lib/useThemeTokens";
import { useToast } from "@/frontend/components/ui/ToastProvider";

interface Message {
  role: "user" | "assistant";
  text: string;
}

interface NoteRow {
  id: string;
  title: string;
  content: string;
  tags?: string;
  isLocked: boolean;
}

type NoraStatus = "working" | "done" | "error";

const MAX_SOURCES = 20;

export default function NoraSection() {
  const tokens = useThemeTokens();
  const { addToast } = useToast();

  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [sources, setSources] = useState<PromptBarSource[]>([]);
  const [status, setStatus] = useState<NoraStatus>("working");
  const [loaderVisible, setLoaderVisible] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loaderVisible]);

  // Note sources for @ mentions — the API already excludes locked notes.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/notes")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: NoteRow[]) => {
        if (cancelled || !Array.isArray(data)) return;
        setSources(
          data.slice(0, MAX_SOURCES).map((n) => ({
            key: n.id,
            name: n.title || "Untitled",
            // The id disambiguates two notes that share a title.
            description: `${(n.content || n.tags || "").slice(0, 48).trim()} · ${n.id.slice(0, 6)}`,
            // PromptBar always renders row.icon for the @ menu — it must not be undefined.
            icon: <FileText size={14} />,
          }))
        );
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => { if (doneTimer.current) clearTimeout(doneTimer.current); }, []);

  /** @mentions are resolved by title; the most recently updated note wins a tie. */
  const resolveMentions = (text: string): string[] => {
    const lower = text.toLowerCase();
    const ids: string[] = [];
    const seenNames = new Set<string>();
    for (const source of sources) {
      const name = source.name.toLowerCase();
      if (seenNames.has(name)) continue;
      if (lower.includes(`@${name}`)) {
        seenNames.add(name);
        ids.push(source.key);
      }
    }
    return ids.slice(0, 10);
  };

  const beginWork = () => {
    if (doneTimer.current) clearTimeout(doneTimer.current);
    setStatus("working");
    setLoaderVisible(true);
    setSending(true);
  };

  const finishWork = (next: "done" | "error") => {
    setStatus(next);
    setSending(false);
    if (next === "done") {
      doneTimer.current = setTimeout(() => setLoaderVisible(false), 1500);
    }
    // On error the loader stays visible until the next request.
  };

  const send = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || sending) return;

    const noteIds = resolveMentions(prompt);
    setMessages((m) => [...m, { role: "user", text: prompt }]);
    beginWork();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const { reply } = await askNora(prompt, { noteIds, signal: controller.signal });
      setMessages((m) => [...m, { role: "assistant", text: reply }]);
      finishWork("done");
    } catch (e) {
      const name = (e as Error)?.name;
      const msg = e instanceof Error ? e.message : String(e);
      if (name === "AbortError") {
        setMessages((m) => [...m, { role: "assistant", text: "⏹ Stopped." }]);
        finishWork("done");
      } else {
        setMessages((m) => [...m, { role: "assistant", text: `⚠️ ${msg}` }]);
        finishWork("error");
        addToast("error", "Nora request failed", { description: msg });
      }
    } finally {
      abortRef.current = null;
    }
  };

  const runTemplate = async (action: "summarize" | "grammar") => {
    if (sending) return;
    const label = action === "summarize" ? "Summarize all notes" : "Fix grammar in notes";
    setMessages((m) => [...m, { role: "user", text: label }]);
    beginWork();
    try {
      const { reply } = await runNotesAction(action);
      setMessages((m) => [...m, { role: "assistant", text: reply }]);
      finishWork("done");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((m) => [...m, { role: "assistant", text: `⚠️ ${msg}` }]);
      finishWork("error");
      addToast("error", "Nora request failed", { description: msg });
    }
  };

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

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
          {messages.length === 0 && !loaderVisible && (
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

          {loaderVisible && (
            <div className="flex justify-start">
              <LatticeLoader
                status={status}
                label="Thinking"
                doneLabel="Answered in"
                errorLabel="Failed after"
                pattern="orbit"
                grid={3}
                showTimer
                color={tokens.accent}
                doneColor="#22c55e"
                errorColor="#ef4444"
                fontSize={13}
                glow
                glowColor={tokens.accent}
              />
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

        <div className="flex justify-center">
          <PromptBar
            placeholder="Ask Nora…  (@ to reference a note)"
            sources={sources}
            models={[{ key: NORA_MODEL, name: "SenseNova 6.8 Flash Lite", tag: "default" }]}
            defaultModel={NORA_MODEL}
            efforts={[]}
            busy={sending}
            onSend={(text) => { void send(text); }}
            onStop={handleStop}
            background={tokens.panelBg}
            color={tokens.ink}
            menuBackground={tokens.panelBg}
            sparkColor={tokens.accent}
            width={672}
            radius={18}
            maxRows={6}
          />
        </div>
      </div>
    </div>
  );
}
