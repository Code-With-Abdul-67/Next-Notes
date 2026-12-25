import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import { noStore } from "@/backend/lib/vault";
import {
  FolderValidationError,
  normalizeEncryptedName,
  sanitizeFolderName,
  validateFolderRecord,
} from "@/backend/lib/folders";
import { VALID_COLORS } from "@/backend/lib/notes";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  const { id } = await context.params;
  if (!id) {
    return noStore(NextResponse.json({ error: "Invalid folder ID" }, { status: 400 }));
  }

  try {
    const folder = await prisma.folder.findUnique({ where: { id } });
    if (!folder || folder.userId !== userId) {
      return noStore(NextResponse.json({ error: "Folder not found" }, { status: 404 }));
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return noStore(NextResponse.json({ error: "Invalid request body." }, { status: 400 }));
    }
    const data = body as Record<string, unknown>;

    const name = data.name !== undefined ? sanitizeFolderName(data.name) : folder.name;
    const encryptedName = normalizeEncryptedName(data.encryptedName, folder.encryptedName);
    const color =
      data.color !== undefined
        ? (typeof data.color === "string" && VALID_COLORS.has(data.color) ? data.color : null)
        : folder.color;
    const isArchived =
      data.isArchived !== undefined ? data.isArchived === true : folder.isArchived;

    validateFolderRecord({ name, encryptedName });

    const updated = await prisma.folder.update({
      where: { id },
      data: { name, encryptedName, color, isArchived },
    });
    return noStore(NextResponse.json(updated));
  } catch (error) {
    if (error instanceof FolderValidationError) {
      return noStore(NextResponse.json({ error: error.message }, { status: 400 }));
    }
    console.error("Error updating folder:", error);
    return noStore(NextResponse.json({ error: "Internal Server Error" }, { status: 500 }));
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  const { id } = await context.params;
  if (!id) {
    return noStore(NextResponse.json({ error: "Invalid folder ID" }, { status: 400 }));
  }

  try {
    const folder = await prisma.folder.findUnique({
      where: { id },
      include: { notes: { select: { id: true } } },
    });
    if (!folder || folder.userId !== userId) {
      return noStore(NextResponse.json({ error: "Folder not found" }, { status: 404 }));
    }

    const movedNoteIds = folder.notes.map((note) => note.id);
    await prisma.folder.delete({ where: { id } });
    return noStore(
      NextResponse.json({ id: folder.id, name: folder.name, movedNoteIds })
    );
  } catch (error) {
    console.error("Error deleting folder:", error);
    return noStore(NextResponse.json({ error: "Internal Server Error" }, { status: 500 }));
  }
}
