import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership, WORKSPACE_COOKIE } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { workspaceId } = await request.json();
    if (!workspaceId) return NextResponse.json({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    await db.collection("users").updateOne(
      { id: user.id },
      { $set: { last_active_workspace_id: workspaceId, updated_at: new Date().toISOString() } }
    );

    const res = NextResponse.json({ ok: true, workspaceId });
    res.cookies.set(WORKSPACE_COOKIE, workspaceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to switch workspace" },
      { status: 500 }
    );
  }
}
