import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { sendNoteDeleteEmail } from "@/backend/lib/email";
import { issueOtp, OtpError } from "@/backend/lib/otp";
import { noStore } from "@/backend/lib/vault";

/** POST /api/notes/[id]/delete-request: issue a note_delete OTP. */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.email) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  const { id } = await context.params;
  if (!id) {
    return noStore(NextResponse.json({ error: "Invalid note ID" }, { status: 400 }));
  }

  try {
    const note = await prisma.note.findUnique({ where: { id } });
    if (!note || note.userId !== userId) {
      return noStore(NextResponse.json({ error: "Note not found" }, { status: 404 }));
    }
    if (!note.isDeleted) {
      return noStore(
        NextResponse.json({ error: "Move the note to the recycle bin first." }, { status: 400 })
      );
    }
    if (!note.isLocked) {
      return noStore(
        NextResponse.json({ error: "This note does not need a deletion code." }, { status: 400 })
      );
    }

    const code = await issueOtp(session.user.email, "note_delete");
    await sendNoteDeleteEmail(session.user.email, code, "note");
    return noStore(NextResponse.json({ ok: true }));
  } catch (error) {
    if (error instanceof OtpError) {
      return noStore(NextResponse.json({ error: error.message }, { status: error.status }));
    }
    console.error("Note delete request error:", error);
    return noStore(
      NextResponse.json({ error: "Failed to send deletion code." }, { status: 500 })
    );
  }
}
