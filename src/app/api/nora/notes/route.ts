import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";

export const dynamic = "force-dynamic";

const API_BASE = "https://token.sensenova.ai/v1";
const NORA_MODEL = "sensenova-6.8-flash-lite";

type Action = "summarize" | "grammar";

/**
 * Build the template prompt for a note-wide action.
 * The notes are embedded server-side (the client never sees their full text).
 */
function buildPrompt(
  action: Action,
  notes: { title: string; content: string }[]
): string {
  const block = notes
    .slice(0, 100)
    .map((n, i) => {
      const title = n.title || "(untitled)";
      const content =
        n.content.length > 3000
          ? `${n.content.slice(0, 3000)}\n…[truncated]`
          : n.content;
      return `### Note ${i + 1}: ${title}\n${content}`;
    })
    .join("\n\n");

  if (action === "summarize") {
    return [
      "You are Nora, a note-taking assistant. Summarize ALL of the user's notes below into one clear, well-organized summary.",
      "Group related notes by topic or theme, highlight the key points, and keep it concise but complete. Do not invent facts.",
      "",
      "NOTES:",
      block,
      "",
      "---",
      "Provide the complete summary now.",
    ].join("\n");
  }

  return [
    "You are Nora, a grammar and proofreading assistant. Review the notes below for grammar, spelling, punctuation, and clarity.",
    "For every note that has issues, give the corrected version, labeled with the same note number and title. Preserve the original meaning and structure.",
    "If a note has no issues, write 'Note N: already correct'.",
    "",
    "NOTES:",
    block,
    "",
    "---",
    "Provide the corrected notes now.",
  ].join("\n");
}

/**
 * Nora AI — note-wide template actions (summarize all / fix grammar).
 * The browser POSTs { action, key }; this route gathers the user's notes from
 * the DB and calls SenseNova server-side, returning { reply, status, httpStatus }.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const userId = (session.user as { id: string }).id as string;

  try {
    const { action, key } = await request.json();
    if (action !== "summarize" && action !== "grammar") {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
    if (!key || typeof key !== "string" || !key.trim()) {
      return NextResponse.json({ error: "API key is required" }, { status: 400 });
    }

    // Gather the user's non-deleted, non-locked notes (vault content is encrypted).
    const notes = await prisma.note.findMany({
      where: { userId, isDeleted: false, isLocked: false },
      orderBy: { updatedAt: "desc" },
      select: { title: true, content: true },
    });

    if (notes.length === 0) {
      return NextResponse.json(
        {
          reply:
            "You don't have any notes yet. Create a note first, then I can summarize or proofread them for you.",
          status: "green",
          httpStatus: 200,
        },
        { status: 200 }
      );
    }

    const prompt = buildPrompt(action, notes);
    const res = await fetch(`${API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: NORA_MODEL,
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.status === 200) {
      const reply = data?.choices?.[0]?.message?.content || "";
      return NextResponse.json(
        { reply: reply || "(no reply)", status: "green", httpStatus: 200 },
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
    console.error("Nora notes action failed:", error);
    return NextResponse.json(
      { status: "yellow", httpStatus: 0, error: String(error) },
      { status: 200 }
    );
  }
}
