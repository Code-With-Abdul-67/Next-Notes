import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";
import {
  FolderAccessError,
  MAX_CONTENT_LENGTH,
  MAX_TITLE_LENGTH,
  NoteValidationError,
  normalizeEncryptedData,
  UUID_RE,
  validateNoteRecord,
  VALID_COLORS,
} from "@/backend/lib/notes";

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id as string;
  const { searchParams } = new URL(request.url);

  const isDeleted = searchParams.get("trash") === "true";
  const isLocked = searchParams.get("vault") === "true";
  // archived=true lists the archive; the default hides archived notes from every
  // other view. The bin ignores the flag entirely — a binned note keeps its archive state.
  const isArchived = searchParams.get("archived") === "true";
  const folderFilter = searchParams.get("folder") || "";
  const rawSearch = searchParams.get("search") || "";
  const searchQuery = rawSearch.trim().slice(0, 200);
  const tagFilter = searchParams.get("tag") || "";

  try {
    // Auto-purge bin notes older than 30 days (non-fatal). Locked notes are
    // exempt: they can only leave the bin through the OTP-backed delete flow.
    if (isDeleted) {
      const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      await prisma.note.deleteMany({
        where: { userId, isDeleted: true, isLocked: false, updatedAt: { lt: cutoff } },
      }).catch(() => {});
    }

    const notes = await prisma.note.findMany({
      where: {
        userId,
        isDeleted,
        // The bin shows locked and plaintext notes together. Vault and All
        // Notes keep the locked filter.
        ...(isDeleted ? {} : { isLocked }),
        ...(isDeleted ? {} : { isArchived }),
        ...(folderFilter ? { folderId: folderFilter } : {}),
        // Notes filed in an archived folder are hidden from every non-archive view.
        ...(!isDeleted && !isArchived && !folderFilter
          ? { OR: [{ folderId: null }, { folder: { isArchived: false } }] }
          : {}),
        AND: [
          // Text search (skipped for vault — content is encrypted)
          // Note: SQLite LIKE is case-insensitive for ASCII by default, so no mode needed
          searchQuery && !isLocked
            ? {
                OR: [
                  { title: { contains: searchQuery } },
                  { content: { contains: searchQuery } },
                ],
              }
            : {},
          // Tag filter
          tagFilter
            ? { tags: { contains: tagFilter } }
            : {},
        ],
      },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
    });

    const response = NextResponse.json(notes);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Error fetching notes:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id as string;

  try {
    const body = await request.json();
    const { isPinned, isLocked } = body;

    const title = typeof body.title === "string" ? body.title.slice(0, MAX_TITLE_LENGTH) : "";
    const content = typeof body.content === "string" ? body.content.slice(0, MAX_CONTENT_LENGTH) : "";
    const color = typeof body.color === "string" && VALID_COLORS.has(body.color) ? body.color : null;
    const tags = typeof body.tags === "string" ? body.tags.slice(0, 500) : "";
    const locked = isLocked === true;
    const clientId = typeof body.id === "string" ? body.id : null;
    const encryptedData = normalizeEncryptedData(body.encryptedData, null);
    const folderId = typeof body.folderId === "string" && body.folderId ? body.folderId : null;

    if (locked && (!clientId || !UUID_RE.test(clientId))) {
      return NextResponse.json(
        { error: "A locked note needs a valid client UUID." },
        { status: 400 }
      );
    }

    validateNoteRecord({ title, content, tags, encryptedData, isLocked: locked });

    if (!title && !content && !encryptedData) {
      return NextResponse.json({ error: "Note must have either a title or content" }, { status: 400 });
    }

    const note = await prisma.$transaction(async (tx) => {
      if (folderId) {
        const folder = await tx.folder.findUnique({
          where: { id: folderId },
          select: { userId: true, encryptedName: true },
        });
        if (!folder || folder.userId !== userId) {
          throw new FolderAccessError();
        }
        if (locked && !folder.encryptedName) {
          throw new NoteValidationError("A locked note needs a vault folder.");
        }
        if (!locked && folder.encryptedName) {
          throw new NoteValidationError("A plaintext note cannot use a vault folder.");
        }
      }

      return tx.note.create({
        data: {
          id: locked ? clientId! : undefined,
          title,
          content,
          encryptedData,
          color,
          tags,
          isPinned: isPinned === true,
          isLocked: locked,
          isDeleted: false,
          userId,
          folderId,
        },
      });
    });

    return NextResponse.json(note);
  } catch (error) {
    if (error instanceof FolderAccessError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof NoteValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: "Conflict" }, { status: 409 });
    }
    console.error("Error creating note:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
