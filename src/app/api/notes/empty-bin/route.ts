import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { consumeOtp, OtpError } from "@/backend/lib/otp";
import { noStore } from "@/backend/lib/vault";

/** DELETE /api/notes/empty-bin: empty only the non-locked deleted notes. */
export async function DELETE(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.email) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  const email = session.user.email;

  try {
    const body = await request.json().catch(() => null);
    const data = body as Record<string, unknown> | null;
    if (!data || data.confirm !== "EMPTY_BIN") {
      return noStore(
        NextResponse.json({ error: "Type EMPTY_BIN to confirm." }, { status: 403 })
      );
    }
    if (typeof data.code !== "string" || !/^\d{6}$/.test(data.code)) {
      return noStore(
        NextResponse.json({ error: "A 6-digit code is required." }, { status: 400 })
      );
    }

    const ok = await consumeOtp(email, "empty_bin", data.code);
    if (!ok) {
      return noStore(NextResponse.json({ error: "Invalid or expired code." }, { status: 403 }));
    }

    const lockedCount = await prisma.note.count({
      where: { userId, isDeleted: true, isLocked: true },
    });
    const result = await prisma.note.deleteMany({
      where: { userId, isDeleted: true, isLocked: false },
    });

    return noStore(NextResponse.json({ deleted: result.count, lockedCount }));
  } catch (error) {
    if (error instanceof OtpError) {
      return noStore(NextResponse.json({ error: error.message }, { status: error.status }));
    }
    console.error("Error emptying bin:", error);
    return noStore(NextResponse.json({ error: "Internal Server Error" }, { status: 500 }));
  }
}
