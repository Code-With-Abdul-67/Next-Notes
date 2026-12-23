import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { timingSafeEqual } from "crypto";

/**
 * Verify a vault-reset code WITHOUT consuming it.
 *
 * The comparison is copied verbatim from reset-confirm (expiry checked before
 * the code so an expired row never leaks whether the code was right, and the
 * same padded constant-time comparison). reset-confirm stays the only place
 * that deletes the code and rotates the password.
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const email = session.user.email;

  try {
    const body = await request.json();
    const { code } = body;

    if (!code || typeof code !== "string") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const verificationRecord = await prisma.verificationCode.findUnique({ where: { email } });

    if (!verificationRecord) {
      return NextResponse.json({ error: "No verification code requested." }, { status: 400 });
    }

    // Expiry first — the same ordering reset-confirm uses, so neither route leaks
    // whether a code was correct when it has already expired.
    if (new Date() > verificationRecord.expiresAt) {
      return NextResponse.json(
        { error: "Verification code has expired. Please request a new one." },
        { status: 400 }
      );
    }

    const normalize = (s: string) => Buffer.from(s.slice(0, 64).padEnd(64, "\0"), "utf8");
    const codeMatch = timingSafeEqual(normalize(verificationRecord.code), normalize(code));

    if (!codeMatch) {
      return NextResponse.json({ error: "Incorrect verification code." }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Vault reset verification error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
