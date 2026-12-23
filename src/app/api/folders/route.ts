import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/backend/lib/auth";
import { prisma } from "@/backend/lib/prisma";

const MAX_FOLDER_NAME_LENGTH = 80;
const VALID_COLORS = new Set(["red", "orange", "yellow", "green", "blue", "purple", "pink"]);

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = (session.user as { id: string }).id as string;
  const { searchParams } = new URL(request.url);
  const isArchived = searchParams.get("archived") === "true";

  try {
    const folders = await prisma.folder.findMany({
      where: { userId, isArchived },
      include: {
        // noteCount counts live notes only — binned and archived notes do not count
        notes: { where: { isDeleted: false, isArchived: false }, select: { id: true } },
      },
      orderBy: [{ updatedAt: "desc" }],
    });

    return NextResponse.json(
      folders.map(({ notes, ...folder }) => ({ ...folder, noteCount: notes.length }))
    );
  } catch (error) {
    console.error("Error fetching folders:", error);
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
    const name = typeof body.name === "string" ? body.name.trim().slice(0, MAX_FOLDER_NAME_LENGTH) : "";

    if (!name) {
      return NextResponse.json({ error: "Folder name is required" }, { status: 400 });
    }

    const color = typeof body.color === "string" && VALID_COLORS.has(body.color) ? body.color : null;

    const folder = await prisma.folder.create({
      data: { name, color, userId },
    });

    return NextResponse.json(folder, { status: 201 });
  } catch (error) {
    console.error("Error creating folder:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
