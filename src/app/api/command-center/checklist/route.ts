import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";
import { SUGGESTED_CHECKLIST_ITEMS } from "@/backend/lib/readiness-engine";
import type { ChecklistCategory, SubmissionState } from "@/types/database";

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

    if (body.seed_suggested) {
      const existing = await db
        .collection("submission_checklist")
        .find({ workspace_id: workspaceId, competition_id: competitionId })
        .toArray();
      const existingTitles = new Set(existing.map((e) => String(e.title).toLowerCase()));
      const toInsert = SUGGESTED_CHECKLIST_ITEMS.filter(
        (item) => !existingTitles.has(item.title.toLowerCase())
      ).map((item) => ({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: competitionId,
        title: item.title,
        category: item.category,
        is_completed: false,
        assigned_to: null,
        due_date: comp.submission_deadline || null,
        resource_url: null,
        completed_by: null,
        completed_at: null,
        created_by: user.id,
        created_at: now,
        updated_at: now,
      }));

      if (toInsert.length > 0) {
        await db.collection("submission_checklist").insertMany(toInsert);
      }

      const items = await db
        .collection("submission_checklist")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .sort({ created_at: 1 })
        .toArray();

      return NextResponse.json({ items, added: toInsert.length });
    }

    const title = String(body.title || "").trim();
    if (!title) return NextResponse.json({ error: "title is required" }, { status: 400 });

    const doc = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      competition_id: competitionId,
      title,
      category: (body.category || "custom") as ChecklistCategory,
      is_completed: Boolean(body.is_completed),
      assigned_to: body.assigned_to ? String(body.assigned_to) : null,
      due_date: body.due_date ? String(body.due_date) : null,
      resource_url: body.resource_url ? String(body.resource_url) : null,
      completed_by: body.is_completed ? user.id : null,
      completed_at: body.is_completed ? now : null,
      created_by: user.id,
      created_at: now,
      updated_at: now,
    };

    await db.collection("submission_checklist").insertOne(doc);

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "submission_checklist",
      entityId: doc.id,
      action: "checklist_item_added",
      summary: `Added submission checklist item "${doc.title}" for ${comp.name}`,
    });

    return NextResponse.json({ item: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save checklist item" },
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
    if (!workspaceId || !competitionId) {
      return NextResponse.json(
        { error: "workspace_id and competition_id are required" },
        { status: 400 }
      );
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const now = new Date().toISOString();

    // Update explicit submission confirmation state
    if (body.submission_state) {
      const state = body.submission_state as SubmissionState;
      const validStates: SubmissionState[] = ["in_progress", "submission_ready", "submitted"];
      if (!validStates.includes(state)) {
        return NextResponse.json({ error: "Invalid submission_state" }, { status: 400 });
      }

      const stateDoc = {
        competition_id: competitionId,
        workspace_id: workspaceId,
        state,
        confirmed_by: state === "submitted" || state === "submission_ready" ? user.id : null,
        confirmed_at: state === "submitted" || state === "submission_ready" ? now : null,
        submission_url: body.submission_url !== undefined ? body.submission_url : null,
        notes: body.notes !== undefined ? body.notes : null,
        updated_at: now,
      };

      await db
        .collection("hackathon_submissions")
        .updateOne(
          { competition_id: competitionId, workspace_id: workspaceId },
          { $set: stateDoc },
          { upsert: true }
        );

      if (body.submission_url) {
        await db
          .collection("competitions")
          .updateOne(
            { id: competitionId, workspace_id: workspaceId },
            { $set: { submission_url: String(body.submission_url), updated_at: now } }
          );
      }

      await logActivity({
        workspaceId,
        userId: user.id,
        entityType: "hackathon_submission",
        entityId: competitionId,
        action: "submission_state_changed",
        summary: `Marked hackathon submission state as "${state}"`,
      });

      return NextResponse.json({ submission_state: stateDoc });
    }

    // Update checklist item
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const existing = await db
      .collection("submission_checklist")
      .findOne({ id, workspace_id: workspaceId, competition_id: competitionId });
    if (!existing) return NextResponse.json({ error: "Checklist item not found" }, { status: 404 });

    const isCompleted =
      typeof body.is_completed === "boolean" ? body.is_completed : Boolean(existing.is_completed);

    const update = {
      title: body.title ? String(body.title).trim() : existing.title,
      category: (body.category || existing.category) as ChecklistCategory,
      is_completed: isCompleted,
      assigned_to: body.assigned_to !== undefined ? body.assigned_to : existing.assigned_to,
      due_date: body.due_date !== undefined ? body.due_date : existing.due_date,
      resource_url: body.resource_url !== undefined ? body.resource_url : existing.resource_url,
      completed_by: isCompleted ? existing.completed_by || user.id : null,
      completed_at: isCompleted ? existing.completed_at || now : null,
      updated_at: now,
    };

    await db
      .collection("submission_checklist")
      .updateOne({ id, workspace_id: workspaceId, competition_id: competitionId }, { $set: update });

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "submission_checklist",
      entityId: id,
      action: isCompleted ? "checklist_completed" : "checklist_updated",
      summary: `${isCompleted ? "Verified" : "Updated"} checklist item "${update.title}"`,
    });

    return NextResponse.json({ item: { ...existing, ...update, _id: undefined } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update checklist" },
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
    const existing = await db.collection("submission_checklist").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await db.collection("submission_checklist").deleteOne({ id });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete checklist item" },
      { status: 500 }
    );
  }
}
