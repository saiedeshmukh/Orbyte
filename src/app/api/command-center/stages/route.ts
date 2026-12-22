import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";
import type { ProjectStageStatus } from "@/types/database";

export async function PATCH(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspace_id || "");
    const competitionId = String(body.competition_id || "");
    const id = String(body.id || "");
    if (!workspaceId || !competitionId || !id) {
      return NextResponse.json(
        { error: "workspace_id, competition_id, and id are required" },
        { status: 400 }
      );
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const existing = await db
      .collection("project_stages")
      .findOne({ id, workspace_id: workspaceId, competition_id: competitionId });
    if (!existing) return NextResponse.json({ error: "Stage not found" }, { status: 404 });

    const now = new Date().toISOString();
    const status = (body.status || existing.status) as ProjectStageStatus;
    let progress =
      typeof body.progress === "number"
        ? Math.max(0, Math.min(100, body.progress))
        : existing.progress;

    if (status === "completed") progress = 100;
    else if (status === "not_started" && body.progress === undefined) progress = 0;
    else if (status === "in_progress" && progress === 0 && body.progress === undefined) progress = 25;

    const update = {
      name: body.name ? String(body.name).trim() : existing.name,
      status,
      progress,
      assigned_members: Array.isArray(body.assigned_members)
        ? body.assigned_members.filter((m: unknown): m is string => typeof m === "string")
        : existing.assigned_members || [],
      dependencies: Array.isArray(body.dependencies)
        ? body.dependencies.filter((d: unknown): d is string => typeof d === "string")
        : existing.dependencies || [],
      completed_at: status === "completed" ? existing.completed_at || now : null,
      updated_at: now,
    };

    await db
      .collection("project_stages")
      .updateOne({ id, workspace_id: workspaceId, competition_id: competitionId }, { $set: update });

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "project_stage",
      entityId: id,
      action: "stage_updated",
      summary: `Updated stage "${update.name}" to ${status} (${update.progress}%)`,
    });

    return NextResponse.json({ stage: { ...existing, ...update, _id: undefined } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update project stage" },
      { status: 500 }
    );
  }
}
