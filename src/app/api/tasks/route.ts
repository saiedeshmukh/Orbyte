import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { logActivity } from "@/lib/activity";
import { TASK_STATUS_CONFIG } from "@/lib/constants";
import type { TaskStatus } from "@/types/database";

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
    const tasks = await db
      .collection("tasks")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ due_date: 1 })
      .toArray();

    return noStoreJson({ tasks });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch tasks" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = body.workspace_id as string;
    if (!workspaceId) return NextResponse.json({ error: "workspace_id required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const now = new Date().toISOString();
    const id = body.id || crypto.randomUUID();
    const isEdit = Boolean(body.id);

    const status = (body.status || "todo") as TaskStatus;
    const doc = {
      id,
      workspace_id: workspaceId,
      competition_id: body.competition_id ?? null,
      round_id: body.round_id ?? null,
      title: String(body.title || "").trim(),
      description: body.description ?? null,
      assigned_to: body.assigned_to ?? null,
      priority: body.priority || "medium",
      start_date: body.start_date ?? null,
      due_date: body.due_date ?? null,
      status,
      completed_at: status === "completed" ? now : null,
      completed_by: status === "completed" ? user.id : null,
      updated_at: now,
    };

    if (isEdit) {
      await db.collection("tasks").updateOne({ id, workspace_id: workspaceId }, { $set: doc });
    } else {
      await db.collection("tasks").insertOne({
        ...doc,
        created_by: user.id,
        created_at: now,
      });
    }

    await db.collection("calendar_events").deleteMany({ task_id: id });
    if (doc.due_date) {
      await db.collection("calendar_events").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: doc.competition_id,
        round_id: null,
        task_id: id,
        title: `Task: ${doc.title}`,
        description: null,
        category: "task_deadline",
        start_at: doc.due_date,
        end_at: null,
        all_day: true,
        location_or_url: "",
        created_by: user.id,
        created_at: now,
        updated_at: now,
      });
    }

    // Create notification on task assignment or completion
    if (doc.assigned_to && doc.assigned_to !== user.id && !isEdit) {
      await db.collection("notifications").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        user_id: doc.assigned_to,
        competition_id: doc.competition_id,
        round_id: null,
        task_id: id,
        type: "task_assigned",
        title: "New Task Assigned",
        message: `You were assigned "${doc.title}".`,
        is_read: false,
        created_at: now,
      });
    } else if (status === "completed") {
      await db.collection("notifications").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        user_id: user.id,
        competition_id: doc.competition_id,
        round_id: null,
        task_id: id,
        type: "task_completed",
        title: "Task Completed",
        message: `"${doc.title}" was marked completed.`,
        is_read: false,
        created_at: now,
      });
    }

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "task",
      entityId: id,
      action: isEdit ? "task_updated" : "task_created",
      summary: `${isEdit ? "Updated" : "Created"} task "${doc.title}" (${TASK_STATUS_CONFIG[status].label})`,
    });

    return NextResponse.json({ task: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save task" },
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
    const existing = await db.collection("tasks").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await Promise.all([
      db.collection("tasks").deleteOne({ id }),
      db.collection("task_comments").deleteMany({ task_id: id }),
      db.collection("calendar_events").deleteMany({ task_id: id }),
    ]);

    await logActivity({
      workspaceId: existing.workspace_id,
      userId: user.id,
      entityType: "task",
      entityId: id,
      action: "task_deleted",
      summary: `Deleted task "${existing.title}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete task" },
      { status: 500 }
    );
  }
}
