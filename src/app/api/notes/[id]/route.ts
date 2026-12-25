import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { consumeOtp, OtpError } from "@/backend/lib/otp";
import {
  FolderAccessError,
  MAX_CONTENT_LENGTH,
  MAX_TITLE_LENGTH,
  NoteValidationError,
  normalizeEncryptedData,
  validateNoteRecord,
  VALID_COLORS,
} from "@/backend/lib/notes";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id as string;
  const { id } = await context.params;

  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
  }

  try {
    const note = await prisma.note.findUnique({ where: { id } });

    if (!note || note.userId !== userId) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    const body = await request.json();
    const { isPinned, isDeleted } = body;


    const title = typeof body.title === "string"
      ? body.title.slice(0, MAX_TITLE_LENGTH)
      : note.title;
    const content = typeof body.content === "string"
      ? body.content.slice(0, MAX_CONTENT_LENGTH)
      : note.content;
    const color = body.color !== undefined
      ? (typeof body.color === "string" && VALID_COLORS.has(body.color) ? body.color : null)
      : note.color;
    const tags = typeof body.tags === "string"
      ? body.tags.slice(0, 500)
      : note.tags;
    const nextLocked = body.isLocked !== undefined ? body.isLocked === true : note.isLocked;
    const encryptedData = normalizeEncryptedData(body.encryptedData, note.encryptedData);
    const folderId =
      body.folderId !== undefined
        ? (typeof body.folderId === "string" && body.folderId ? body.folderId : null)
        : note.folderId;

    validateNoteRecord({ title, content, tags, encryptedData, isLocked: nextLocked });

    const updatedNote = await prisma.$transaction(async (tx) => {
      if (folderId) {
        const folder = await tx.folder.findUnique({
          where: { id: folderId },
          select: { userId: true, encryptedName: true },
        });
        if (!folder || folder.userId !== userId) {
          throw new FolderAccessError();
        }
        if (nextLocked && !folder.encryptedName) {
          throw new NoteValidationError("A locked note needs a vault folder.");
        }
        if (!nextLocked && folder.encryptedName) {
          throw new NoteValidationError("A plaintext note cannot use a vault folder.");
        }
      }

      return tx.note.update({
        where: { id },
        data: {
          title,
          content,
          encryptedData,
          isPinned: isPinned !== undefined ? isPinned === true : note.isPinned,
          isDeleted: isDeleted !== undefined ? isDeleted === true : note.isDeleted,
          isLocked: nextLocked,
          isArchived:
            body.isArchived !== undefined ? body.isArchived === true : note.isArchived,
          color,
          tags,
          folderId,
        },
      });
    });

    return NextResponse.json(updatedNote);
  } catch (error) {
    if (error instanceof FolderAccessError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof NoteValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Error updating note:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user || !session.user.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id as string;
  const email = session.user.email;
  const { id } = await context.params;

  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
  }

  try {
    const note = await prisma.note.findUnique({ where: { id } });

    if (!note || note.userId !== userId) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    // Security: only allow permanent deletion of notes already in the bin
    if (!note.isDeleted) {
      return NextResponse.json({ error: "Note must be in the recycle bin before permanent deletion" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const data = body as Record<string, unknown> | null;

    if (data?.confirm === "DELETE_VAULT") {
      return NextResponse.json({ error: "Use the vault deletion flow." }, { status: 400 });
    }

    if (note.isLocked) {
      if (data?.confirm === undefined) {
        return NextResponse.json({ error: "A deletion code is required." }, { status: 409 });
      }
      if (data.confirm !== "DELETE_NOTE") {
        return NextResponse.json({ error: "Type DELETE_NOTE to confirm." }, { status: 400 });
      }
      if (typeof data.code !== "string" || !/^\d{6}$/.test(data.code)) {
        return NextResponse.json({ error: "A 6-digit code is required." }, { status: 400 });
      }
      const ok = await consumeOtp(email, "note_delete", data.code);
      if (!ok) {
        return NextResponse.json({ error: "Invalid or expired code." }, { status: 403 });
      }
    }

    await prisma.note.delete({ where: { id } });
    return NextResponse.json({ message: "Note deleted permanently" });
  } catch (error) {
    if (error instanceof OtpError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting note:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
