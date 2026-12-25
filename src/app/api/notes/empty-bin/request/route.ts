import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { sendNoteDeleteEmail } from "@/backend/lib/email";
import { issueOtp, OtpError } from "@/backend/lib/otp";
import { noStore } from "@/backend/lib/vault";

/** POST /api/notes/empty-bin/request: issue an empty_bin OTP. */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.email) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  try {
    const lockedCount = await prisma.note.count({
      where: { userId, isDeleted: true, isLocked: true },
    });
    const code = await issueOtp(session.user.email, "empty_bin");
    await sendNoteDeleteEmail(session.user.email, code, "bin");
    return noStore(NextResponse.json({ ok: true, lockedCount }));
  } catch (error) {
    if (error instanceof OtpError) {
      return noStore(NextResponse.json({ error: error.message }, { status: error.status }));
    }
    console.error("Empty bin request error:", error);
    return noStore(
      NextResponse.json({ error: "Failed to send deletion code." }, { status: 500 })
    );
  }
}
