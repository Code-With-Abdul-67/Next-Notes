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
import { UUID_RE, VALID_COLORS } from "@/backend/lib/notes";

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  const { searchParams } = new URL(request.url);
  const isArchived = searchParams.get("archived") === "true";

  try {
    const folders = await prisma.folder.findMany({
      where: { userId, isArchived },
      include: {
        notes: { where: { isDeleted: false, isArchived: false }, select: { id: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return noStore(
      NextResponse.json(
        folders.map(({ notes, ...folder }) => ({ ...folder, noteCount: notes.length }))
      )
    );
  } catch (error) {
    console.error("Error fetching folders:", error);
    return noStore(NextResponse.json({ error: "Internal Server Error" }, { status: 500 }));
  }
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return noStore(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));
  }

  const userId = (session.user as { id: string }).id;
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return noStore(NextResponse.json({ error: "Invalid request body." }, { status: 400 }));
    }
    const data = body as Record<string, unknown>;
    const id = typeof data.id === "string" ? data.id : null;
    if (!id || !UUID_RE.test(id)) {
      return noStore(NextResponse.json({ error: "A folder needs a valid UUID." }, { status: 400 }));
    }

    const name = sanitizeFolderName(data.name);
    const encryptedName = normalizeEncryptedName(data.encryptedName, null);
    const color =
      typeof data.color === "string" && VALID_COLORS.has(data.color) ? data.color : null;

    validateFolderRecord({ name, encryptedName });

    const folder = await prisma.folder.create({
      data: { id, userId, name, encryptedName, color },
    });
    return noStore(NextResponse.json(folder));
  } catch (error) {
    if (error instanceof FolderValidationError) {
      return noStore(NextResponse.json({ error: error.message }, { status: 400 }));
    }
    if (typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002") {
      return noStore(NextResponse.json({ error: "Conflict" }, { status: 409 }));
    }
    console.error("Error creating folder:", error);
    return noStore(NextResponse.json({ error: "Internal Server Error" }, { status: 500 }));
  }
}
