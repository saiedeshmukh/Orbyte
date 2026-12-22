import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    const limit = Math.min(100, Number(searchParams.get("limit")) || 20);
    if (!workspaceId) return NextResponse.json({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const rawLogs = await db
      .collection("activity_logs")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ created_at: -1 })
      .limit(limit)
      .toArray();

    const userIds = Array.from(new Set(rawLogs.map((l) => l.user_id).filter(Boolean)));
    const profiles = await db
      .collection("users")
      .find({ id: { $in: userIds } }, { projection: { _id: 0, password_hash: 0 } })
      .toArray();
    const pMap = new Map(profiles.map((p) => [p.id, p]));

    const logs = rawLogs.map((l) => ({
      ...l,
      profile: l.user_id ? pMap.get(l.user_id) ?? null : null,
    }));

    return noStoreJson({ logs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch activity logs" },
      { status: 500 }
    );
  }
}
