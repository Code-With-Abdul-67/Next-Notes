import { NextResponse } from "next/server";

/** The legacy vault reset flow is removed in M3. */
export async function POST() {
  return NextResponse.json(
    { error: "The legacy vault reset flow is disabled." },
    { status: 410 }
  );
}
