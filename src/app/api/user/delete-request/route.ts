import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { sendAccountDeletionEmail } from "@/backend/lib/email";
import { issueOtp, OtpError } from "@/backend/lib/otp";
import { noStore } from "@/backend/lib/vault";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  try {
    const code = await issueOtp(session.user.email, "account_delete");
    await sendAccountDeletionEmail(session.user.email, code);
    return noStore(NextResponse.json({ ok: true }));
  } catch (error) {
    if (error instanceof OtpError) {
      return noStore(NextResponse.json({ error: error.message }, { status: error.status }));
    }
    console.error("Account delete request error:", error);
    return noStore(
      NextResponse.json(
        { error: "Failed to send deletion code. Please try again." },
        { status: 500 }
      )
    );
  }
}
