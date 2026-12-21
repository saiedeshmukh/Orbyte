import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Workspaces can only be created during initial signup. Use a team invitation code to join an existing team.",
    },
    { status: 403 }
  );
}
