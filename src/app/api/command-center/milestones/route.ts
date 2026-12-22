import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";
import type { CalendarCategory, MilestoneKind, MilestoneStatus } from "@/types/database";

function mapMilestoneKindToCalendarCategory(kind: MilestoneKind): CalendarCategory {
  if (kind === "registration_deadline") return "registration_deadline";
  if (kind === "result_announcement") return "result_announcement";
  if (kind === "round_deadline") return "round_date";
  if (
    kind === "idea_submission" ||
    kind === "prototype_submission" ||
    kind === "final_submission"
  ) {
    return "submission_deadline";
  }
  return "other";
}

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

    const now = new Date().toISOString();
    const id = String(body.id || crypto.randomUUID());
    const isEdit = Boolean(body.id);
    const kind = (body.kind || "custom") as MilestoneKind;
    const dueDate = body.due_date ? String(body.due_date) : null;
    let status = (body.status || "upcoming") as MilestoneStatus;
    if (status !== "completed" && dueDate && new Date(dueDate).getTime() < Date.now()) {
      status = "overdue";
    }

    const doc = {
      id,
      workspace_id: workspaceId,
      competition_id: competitionId,
      name: String(body.name || "").trim(),
      description: body.description ? String(body.description) : null,
      kind,
      start_date: body.start_date ? String(body.start_date) : null,
      due_date: dueDate,
      status,
      assigned_to: body.assigned_to ? String(body.assigned_to) : null,
      source: (body.source || "manual") as "manual" | "unstop" | "system",
      updated_at: now,
    };

    if (!doc.name) {
      return NextResponse.json({ error: "Milestone name is required" }, { status: 400 });
    }

    if (isEdit) {
      await db
        .collection("hackathon_milestones")
        .updateOne({ id, workspace_id: workspaceId, competition_id: competitionId }, { $set: doc });
    } else {
      await db.collection("hackathon_milestones").insertOne({
        ...doc,
        created_by: user.id,
        created_at: now,
      });
    }

    // Deduplicated Calendar sync for milestone
    await db.collection("calendar_events").deleteMany({ milestone_id: id });
    if (doc.due_date) {
      await db.collection("calendar_events").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: competitionId,
        round_id: null,
        milestone_id: id,
        task_id: null,
        title: `${comp.name}: ${doc.name}`,
        description: doc.description,
        category: mapMilestoneKindToCalendarCategory(kind),
        start_at: doc.due_date,
        end_at: null,
        all_day: true,
        location_or_url: comp.official_url || comp.registration_url || "",
        source: doc.source,
        shared_with_team: true,
        status: "active",
        created_by: user.id,
        created_at: now,
        updated_at: now,
      });
    }

    if (doc.assigned_to && doc.assigned_to !== user.id) {
      await db.collection("notifications").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        user_id: doc.assigned_to,
        competition_id: competitionId,
        round_id: null,
        task_id: null,
        type: "milestone_assigned",
        title: `Milestone Assigned — ${comp.name}`,
        message: `You are responsible for "${doc.name}"${doc.due_date ? ` (due ${doc.due_date.slice(0, 10)})` : ""}.`,
        is_read: false,
        created_at: now,
      });
    }

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "milestone",
      entityId: id,
      action: isEdit ? "milestone_updated" : "milestone_created",
      summary: `${isEdit ? "Updated" : "Added"} milestone "${doc.name}" for ${comp.name}`,
    });

    return NextResponse.json({ milestone: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save milestone" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  return POST(request);
}

export async function DELETE(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const db = await getDb();
    const existing = await db.collection("hackathon_milestones").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await Promise.all([
      db.collection("hackathon_milestones").deleteOne({ id }),
      db.collection("calendar_events").deleteMany({ milestone_id: id }),
    ]);

    await logActivity({
      workspaceId: existing.workspace_id,
      userId: user.id,
      entityType: "milestone",
      entityId: id,
      action: "milestone_deleted",
      summary: `Removed milestone "${existing.name}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete milestone" },
      { status: 500 }
    );
  }
}
