import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";

export const dynamic = "force-dynamic";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const NORA_MODEL = "gemini-2.0-flash";

/**
 * Nora AI — chat proxy.
 * The browser POSTs { prompt, key }; this route calls Google's generateContent
 * server-side and returns { reply, status, httpStatus }. Routing through the
 * server avoids CORS/browser-blocking issues the client-side call can hit.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { prompt, key } = await request.json();
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }
    if (!key || typeof key !== "string" || !key.trim()) {
      return NextResponse.json({ error: "API key is required" }, { status: 400 });
    }
    const res = await fetch(
      `${API_BASE}/models/${NORA_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
        }),
      }
    );
    const data = await res.json().catch(() => null);
    if (res.status === 200) {
      const reply =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text || "")
          .join("") || "";
      return NextResponse.json(
        { reply: reply || "(no reply)", status: "green", httpStatus: 200 },
        { status: 200 }
      );
    }
    let status: "green" | "yellow" | "red" = "yellow";
    if (res.status === 429 || res.status === 400 || res.status === 403)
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
