import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";
import type { BlockerSeverity, BlockerStatus } from "@/types/database";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspace_id || "");
    const competitionId = String(body.competition_id || "");
    if (!workspaceId || !competitionId) {
      return NextResponse.json(
        { error: "workspace_id and competition_id are required" },
        { status: 400 }
      );
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const comp = await db
      .collection("competitions")
      .findOne({ id: competitionId, workspace_id: workspaceId });
    if (!comp) return NextResponse.json({ error: "Competition not found" }, { status: 404 });

    const title = String(body.title || "").trim();
    if (!title) return NextResponse.json({ error: "title is required" }, { status: 400 });

    const now = new Date().toISOString();
    const severity = (body.severity || "medium") as BlockerSeverity;
    const status = (body.status || "open") as BlockerStatus;

    const doc = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      competition_id: competitionId,
      title,
      description: body.description ? String(body.description) : null,
      category: String(body.category || "technical"),
      severity,
      status,
      reported_by: user.id,
      assigned_to: body.assigned_to ? String(body.assigned_to) : null,
      related_task_id: body.related_task_id ? String(body.related_task_id) : null,
      related_milestone_id: body.related_milestone_id ? String(body.related_milestone_id) : null,
      created_at: now,
      resolved_at: status === "resolved" ? now : null,
      updated_at: now,
    };

    await db.collection("hackathon_blockers").insertOne(doc);

    // Notify workspace members on critical/high blockers
    if (severity === "critical" || severity === "high") {
      const members = await db
        .collection("workspace_members")
        .find({ workspace_id: workspaceId, status: "active" })
        .toArray();

      const notifications = members
        .filter((m) => m.user_id !== user.id || doc.assigned_to === m.user_id)
        .map((m) => ({
          id: crypto.randomUUID(),
          workspace_id: workspaceId,
          user_id: m.user_id,
          competition_id: competitionId,
          round_id: null,
          task_id: doc.related_task_id,
          type: "blocker_alert",
          title: `${severity === "critical" ? "CRITICAL" : "High"} Blocker — ${comp.name}`,
          message: `"${doc.title}" was reported in Command Center.`,
          is_read: false,
          created_at: now,
        }));

      if (notifications.length > 0) {
        await db.collection("notifications").insertMany(notifications);
      }
    }

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "blocker",
      entityId: doc.id,
      action: "blocker_reported",
      summary: `Reported ${severity} blocker "${doc.title}" in ${comp.name}`,
    });

    return NextResponse.json({ blocker: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create blocker" },
      { status: 500 }
    );
  }
}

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
      .collection("hackathon_blockers")
      .findOne({ id, workspace_id: workspaceId, competition_id: competitionId });
    if (!existing) return NextResponse.json({ error: "Blocker not found" }, { status: 404 });

    const now = new Date().toISOString();
    const status = (body.status || existing.status) as BlockerStatus;

    const update = {
      title: body.title ? String(body.title).trim() : existing.title,
      description: body.description !== undefined ? body.description : existing.description,
      severity: (body.severity || existing.severity) as BlockerSeverity,
      status,
      assigned_to: body.assigned_to !== undefined ? body.assigned_to : existing.assigned_to,
      resolved_at: status === "resolved" ? existing.resolved_at || now : null,
      updated_at: now,
    };

    await db
      .collection("hackathon_blockers")
      .updateOne({ id, workspace_id: workspaceId, competition_id: competitionId }, { $set: update });

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "blocker",
      entityId: id,
      action: status === "resolved" ? "blocker_resolved" : "blocker_updated",
      summary: `${status === "resolved" ? "Resolved" : "Updated"} blocker "${update.title}"`,
    });

    return NextResponse.json({ blocker: { ...existing, ...update, _id: undefined } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update blocker" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const db = await getDb();
    const existing = await db.collection("hackathon_blockers").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await db.collection("hackathon_blockers").deleteOne({ id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete blocker" },
      { status: 500 }
    );
  }
}
