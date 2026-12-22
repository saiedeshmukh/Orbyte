import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const competition = await db
      .collection("competitions")
      .findOne({ id }, { projection: { _id: 0 } });

    if (!competition) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(competition.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const [rounds, tasks] = await Promise.all([
      db
        .collection("rounds")
        .find({ competition_id: id }, { projection: { _id: 0 } })
        .sort({ round_number: 1 })
        .toArray(),
      db
        .collection("tasks")
        .find({ competition_id: id }, { projection: { _id: 0 } })
        .sort({ due_date: 1 })
        .toArray(),
    ]);

    return noStoreJson({ competition, rounds, tasks });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load competition" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const existing = await db.collection("competitions").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const body = await request.json();
    const now = new Date().toISOString();
    const updateFields: Record<string, unknown> = { ...body, updated_at: now };
    delete updateFields.id;
    delete updateFields._id;
    delete updateFields.workspace_id;

    await db.collection("competitions").updateOne({ id }, { $set: updateFields });
    const updated = await db
      .collection("competitions")
      .findOne({ id }, { projection: { _id: 0 } });

    if (updated) {
      await db.collection("calendar_events").deleteMany({
        competition_id: id,
        round_id: null,
        task_id: null,
      });

      const eventsToCreate = [];
      if (updated.registration_date) {
        eventsToCreate.push({
          id: crypto.randomUUID(),
          workspace_id: updated.workspace_id,
          competition_id: id,
          round_id: null,
          task_id: null,
          title: `${updated.name} — Registration`,
          description: null,
          category: "registration_deadline",
          start_at: updated.registration_date,
          end_at: null,
          all_day: true,
          location_or_url: updated.registration_url || updated.official_url || "",
          created_by: user.id,
          created_at: now,
          updated_at: now,
        });
      }
      if (updated.submission_deadline) {
        eventsToCreate.push({
          id: crypto.randomUUID(),
          workspace_id: updated.workspace_id,
          competition_id: id,
          round_id: null,
          task_id: null,
          title: `${updated.name} — Submission Deadline`,
          description: null,
          category: "submission_deadline",
          start_at: updated.submission_deadline,
          end_at: null,
          all_day: true,
          location_or_url: updated.official_url || "",
          created_by: user.id,
          created_at: now,
          updated_at: now,
        });
      }
      if (updated.result_announcement_date) {
        eventsToCreate.push({
          id: crypto.randomUUID(),
          workspace_id: updated.workspace_id,
          competition_id: id,
          round_id: null,
          task_id: null,
          title: `${updated.name} — Results`,
          description: null,
          category: "result_announcement",
          start_at: updated.result_announcement_date,
          end_at: null,
          all_day: true,
          location_or_url: updated.official_url || "",
          created_by: user.id,
          created_at: now,
          updated_at: now,
        });
      }
      if (eventsToCreate.length > 0) {
        await db.collection("calendar_events").insertMany(eventsToCreate);
      }

      await logActivity({
        workspaceId: updated.workspace_id,
        userId: user.id,
        entityType: "competition",
        entityId: id,
        action: "competition_updated",
        summary: `Updated "${updated.name}"`,
      });
    }

    return NextResponse.json({ competition: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update competition" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const existing = await db.collection("competitions").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await Promise.all([
      db.collection("competitions").deleteOne({ id }),
      db.collection("rounds").deleteMany({ competition_id: id }),
      db.collection("calendar_events").deleteMany({ competition_id: id }),
    ]);

    await logActivity({
      workspaceId: existing.workspace_id,
      userId: user.id,
      entityType: "competition",
      entityId: id,
      action: "competition_deleted",
      summary: `Deleted competition "${existing.name}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete competition" },
      { status: 500 }
    );
  }
}
