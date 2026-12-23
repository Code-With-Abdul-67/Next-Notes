import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { sendVaultResetEmail } from "@/backend/lib/email";
import { issueOtp } from "@/backend/lib/otp";
import { noStore, vaultError } from "@/backend/lib/vault";

/** POST /api/vault/reset-request: issue a vault_reset OTP. */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.email) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  try {
    const code = await issueOtp(session.user.email, "vault_reset");
    await sendVaultResetEmail(session.user.email, code);
    return noStore(NextResponse.json({ ok: true }));
  } catch (error) {
    return vaultError(error);
  }
}
