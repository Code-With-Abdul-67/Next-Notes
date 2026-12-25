import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { consumeOtp, OtpError } from "@/backend/lib/otp";
import { noStore } from "@/backend/lib/vault";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const email = session.user.email;

  try {
    const body = await request.json().catch(() => null);
    const data = body as Record<string, unknown> | null;
    if (!data || data.confirm !== "DELETE_ACCOUNT") {
      return noStore(
        NextResponse.json({ error: "Type DELETE_ACCOUNT to confirm." }, { status: 400 })
      );
    }
    if (typeof data.code !== "string" || !/^\d{6}$/.test(data.code)) {
      return noStore(
        NextResponse.json({ error: "A 6-digit code is required." }, { status: 400 })
      );
    }

    const ok = await consumeOtp(email, "account_delete", data.code);
    if (!ok) {
      return noStore(NextResponse.json({ error: "Invalid or expired code." }, { status: 403 }));
    }

    await prisma.user.delete({ where: { email } });
    return noStore(NextResponse.json({ success: true }));
  } catch (error) {
    if (error instanceof OtpError) {
      return noStore(NextResponse.json({ error: error.message }, { status: error.status }));
    }
    console.error("Account delete confirm error:", error);
    return noStore(NextResponse.json({ error: "Internal Server Error" }, { status: 500 }));
  }
}
