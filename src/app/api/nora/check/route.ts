import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";

export const dynamic = "force-dynamic";

const API_BASE = "https://token.sensenova.cn/v1";

/**
 * Nora AI — key health proxy (SenseNova).
 * The browser POSTs { key }; this route probes SenseNova's /models endpoint
 * server-side and returns { status, httpStatus }. Routing through the server
 * avoids CORS/browser-blocking issues the client-side call can hit.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { key } = await request.json();
    if (!key || typeof key !== "string" || !key.trim()) {
      return NextResponse.json({ error: "API key is required" }, { status: 400 });
    }
    const res = await fetch(`${API_BASE}/models`, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}` },
    });
    const body = await res.json().catch(() => null);
    let status: "green" | "yellow" | "red" = "yellow";
    if (res.status === 200) status = "green";
    else if (res.status === 401 || res.status === 403 || res.status === 429)
      status = "red";
    return NextResponse.json(
      {
        status,
        httpStatus: res.status,
        error: body?.error?.message || `HTTP ${res.status}`,
      },
      { status: res.status }
    );
  } catch (error) {
    console.error("Nora key check failed:", error);
    return NextResponse.json(
      { status: "yellow", httpStatus: 0, error: String(error) },
      { status: 200 }
    );
  }
}
