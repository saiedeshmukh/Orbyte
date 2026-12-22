import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";

export async function PATCH(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = body.workspaceId as string;
    if (!workspaceId) return NextResponse.json({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership || !["admin", "owner"].includes(membership.role as string)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();

    if (body.memberId && body.memberRole) {
      await db
        .collection("workspace_members")
        .updateOne(
          { id: body.memberId, workspace_id: workspaceId },
          { $set: { role: body.memberRole } }
        );
      return NextResponse.json({ ok: true });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }

    if (typeof body.github_enabled === "boolean") {
      updates.github_enabled = body.github_enabled;
    }

    await db.collection("workspaces").updateOne({ id: workspaceId }, { $set: updates });

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "workspace",
      entityId: workspaceId,
      action:
        typeof body.github_enabled === "boolean"
          ? body.github_enabled
            ? "github_workspace_enabled"
            : "github_workspace_disabled"
          : "workspace_updated",
      summary:
        typeof body.github_enabled === "boolean"
          ? `${body.github_enabled ? "Enabled" : "Disabled"} GitHub integration for workspace`
          : "Updated workspace settings",
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update workspace" },
      { status: 500 }
    );
  }
}
