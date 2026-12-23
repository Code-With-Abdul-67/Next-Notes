import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";

export const dynamic = "force-dynamic";

const API_BASE = "https://token.sensenova.ai/v1";
const NORA_MODEL = "sensenova-6.8-flash-lite";
const MAX_CONTEXT_CHARS = 6000;
const MAX_CONTEXT_NOTES = 10;

/**
 * Nora AI — chat proxy (SenseNova).
 * The browser POSTs { prompt, key, noteIds? }; this route calls SenseNova's
 * OpenAI-compatible /chat/completions server-side and returns
 * { reply, usage, status, httpStatus }. Routing through the server avoids
 * CORS/browser-blocking issues the client-side call can hit.
 *
 * noteIds (@ mentions) are resolved here, never trusted from the client: only
 * notes owned by the session user are loaded, and locked (encrypted) notes are
 * skipped because their content is not readable server-side.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id as string;

  try {
    const { prompt, key, noteIds } = await request.json();
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }
    if (!key || typeof key !== "string" || !key.trim()) {
      return NextResponse.json({ error: "API key is required" }, { status: 400 });
    }

    const ids: string[] = Array.isArray(noteIds)
      ? noteIds.filter((id: unknown): id is string => typeof id === "string").slice(0, MAX_CONTEXT_NOTES)
      : [];

    const messages: { role: string; content: string }[] = [];

    if (ids.length > 0) {
      const notes = await prisma.note.findMany({
        where: { id: { in: ids }, userId },
        orderBy: { updatedAt: "desc" },
      });

      let budget = MAX_CONTEXT_CHARS;
      const blocks: string[] = [];
      for (const note of notes) {
        if (note.isLocked) continue; // content is encrypted — nothing to send
        const block = `--- ${note.title || "Untitled"} ---\n${note.content}\n`;
        if (budget <= 0) break;
        blocks.push(block.slice(0, budget));
        budget -= block.length;
      }

      if (blocks.length > 0) {
        messages.push({
          role: "system",
          content:
            "Context — the user's notes (titles + content, truncated to 6,000 chars total):\n" +
            blocks.join("\n"),
        });
      }
    }

    messages.push({ role: "user", content: prompt });

    const res = await fetch(`${API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: NORA_MODEL,
        max_tokens: 2000,
        messages,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.status === 200) {
      const reply = data?.choices?.[0]?.message?.content || "";
      return NextResponse.json(
        { reply: reply || "(no reply)", usage: data?.usage ?? null, status: "green", httpStatus: 200 },
        { status: 200 }
      );
    }
    let status: "green" | "yellow" | "red" = "yellow";
    if (res.status === 401 || res.status === 403 || res.status === 429)
      status = "red";
    return NextResponse.json(
      {
        error: data?.error?.message || `HTTP ${res.status}`,
        status,
        httpStatus: res.status,
      },
      { status: res.status }
    );
  } catch (error) {
    console.error("Nora ask failed:", error);
    return NextResponse.json(
      { status: "yellow", httpStatus: 0, error: String(error) },
      { status: 200 }
    );
  }
}
