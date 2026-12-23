import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { consumeOtp } from "@/backend/lib/otp";
import {
  DELETE_CONFIRM,
  noStore,
  vaultError,
} from "@/backend/lib/vault";

/** DELETE /api/vault/delete-confirm: delete the vault after a vault_delete OTP. */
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
    if (!data || data.confirm !== DELETE_CONFIRM) {
      return noStore(
        NextResponse.json({ error: "Type DELETE_VAULT to confirm." }, { status: 400 })
      );
    }
    if (typeof data.code !== "string" || !/^\d{6}$/.test(data.code)) {
      return noStore(
        NextResponse.json({ error: "A 6-digit code is required." }, { status: 400 })
      );
    }

    const ok = await consumeOtp(email, "vault_delete", data.code as string);
    if (!ok) {
      return noStore(NextResponse.json({ error: "Invalid or expired code." }, { status: 403 }));
    }

    await prisma.$transaction(async (tx) => {
      await tx.vault.deleteMany({ where: { userId } });
      await tx.note.deleteMany({ where: { userId, isLocked: true } });
      await tx.user.update({
        where: { id: userId },
        data: { vaultPassword: null },
      });
    });

    return noStore(NextResponse.json({ ok: true }));
  } catch (error) {
    return vaultError(error);
  }
}
