import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";

const MAX_FOLDER_NAME_LENGTH = 80;
const VALID_COLORS = new Set(["red", "orange", "yellow", "green", "blue", "purple", "pink"]);

async function authorize() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) return null;
  return (session.user as { id: string }).id as string;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authorize();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: "Invalid folder ID" }, { status: 400 });

  try {
    const folder = await prisma.folder.findUnique({ where: { id } });
    if (!folder || folder.userId !== userId) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    const body = await request.json();
    const data: { name?: string; color?: string | null; isArchived?: boolean } = {};

    if (body.name !== undefined) {
      const name = typeof body.name === "string" ? body.name.trim().slice(0, MAX_FOLDER_NAME_LENGTH) : "";
      if (!name) return NextResponse.json({ error: "Folder name is required" }, { status: 400 });
      data.name = name;
    }
    if (body.color !== undefined) {
      data.color = typeof body.color === "string" && VALID_COLORS.has(body.color) ? body.color : null;
    }
    if (body.isArchived !== undefined) {
      data.isArchived = body.isArchived === true;
    }

    const updated = await prisma.folder.update({ where: { id }, data });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("Error updating folder:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authorize();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: "Invalid folder ID" }, { status: 400 });

  try {
    const folder = await prisma.folder.findUnique({
      where: { id },
      include: { notes: { select: { id: true } } },
    });
    if (!folder || folder.userId !== userId) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    // Notes survive: onDelete: SetNull detaches them, the ids let the client undo.
    const movedNoteIds = folder.notes.map((n) => n.id);
    await prisma.folder.delete({ where: { id } });

    return NextResponse.json({ id: folder.id, name: folder.name, movedNoteIds });
  } catch (error) {
    console.error("Error deleting folder:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
