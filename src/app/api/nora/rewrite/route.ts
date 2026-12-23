import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";

export const dynamic = "force-dynamic";

const API_BASE = "https://token.sensenova.ai/v1";
const NORA_MODEL = "sensenova-6.8-flash-lite";

const SYSTEM_PROMPT =
  "You are a copy editor. Fix spelling, grammar, punctuation and clarity. " +
  "Keep the author's voice, formatting, line breaks, markdown and meaning. " +
  "Do not add or remove information. Return ONLY the corrected text — no " +
  "preamble, no explanation, no code fences.";

/** Strip ``` fences a model may add despite the instruction, then trim. */
function clean(text: string): string {
  let out = text.trim();
  const fenced = /^```[a-zA-Z]*\n([\s\S]*?)\n?```$/.exec(out);
  if (fenced) out = fenced[1].trim();
  return out;
}

/**
 * Nora AI — spelling/grammar rewrite proxy. Returns { suggestion } with the
 * corrected text, or { suggestion: null } when the text is already clean.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { text, key } = await request.json();
    if (!text || typeof text !== "string" || !text.trim()) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }
    if (!key || typeof key !== "string" || !key.trim()) {
      return NextResponse.json({ error: "API key is required" }, { status: 400 });
    }

    const res = await fetch(`${API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: NORA_MODEL,
        max_tokens: Math.min(4000, 400 + Math.ceil(text.length / 3)),
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: text },
        ],
      }),
    });

    const data = await res.json().catch(() => null);

    if (res.status === 200) {
      const raw = data?.choices?.[0]?.message?.content || "";
      const suggestion = clean(raw);
      if (!suggestion || suggestion === text.trim()) {
        return NextResponse.json({ suggestion: null, note: "No changes suggested" }, { status: 200 });
      }
      return NextResponse.json({ suggestion, usage: data?.usage ?? null, status: "green" }, { status: 200 });
    }

    let status: "green" | "yellow" | "red" = "yellow";
    if (res.status === 401 || res.status === 403 || res.status === 429) status = "red";
    return NextResponse.json(
      {
        error: data?.error?.message || `HTTP ${res.status}`,
        status,
        httpStatus: res.status,
      },
      { status: res.status }
    );
  } catch (error) {
    console.error("Nora rewrite failed:", error);
    return NextResponse.json({ status: "yellow", httpStatus: 0, error: String(error) }, { status: 200 });
  }
}
