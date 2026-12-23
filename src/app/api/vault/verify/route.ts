import { NextResponse } from "next/server";

/**
 * The legacy password-verification endpoint is disabled. The vault no longer
 * accepts a plaintext password on the server; the route is removed in Task 9.
 */
export async function POST() {
  return NextResponse.json(
    { error: "The legacy vault password endpoint is disabled." },
    { status: 503 }
  );
}
