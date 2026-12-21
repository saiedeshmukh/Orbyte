import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    if (!workspaceId) return NextResponse.json({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const logs = await db
      .collection("notification_logs")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ sent_at: -1 })
      .limit(15)
      .toArray();

    return NextResponse.json({ logs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch notification logs" },
      { status: 500 }
    );
  }
}
