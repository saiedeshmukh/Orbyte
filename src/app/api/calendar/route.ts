import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { daysUntil } from "@/shared/lib/utils";
import { logActivity } from "@/backend/lib/activity";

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
    const allEvents = await db
      .collection("calendar_events")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ start_at: 1 })
      .toArray();

    // Respect personal event privacy: private events (shared_with_team === false)
    // are only visible to their creator.
    const events = allEvents.filter(
      (ev) => ev.shared_with_team !== false || ev.created_by === user.id
    );

    // Smart Reminders: generate deduplicated notifications for upcoming deadlines
    const now = new Date().toISOString();
    for (const ev of events) {
      if (ev.status === "cancelled") continue;
      const d = daysUntil(String(ev.start_at));
      if (d === null) continue;
      const reminders: number[] = Array.isArray(ev.reminder_days) ? ev.reminder_days : [7, 3, 1, 0];
      if (!reminders.includes(d) && d !== -1) continue;

      const dedupeKey = `cal_${ev.id}_d${d}`;
      const exists = await db.collection("notifications").findOne({
        workspace_id: workspaceId,
        user_id: user.id,
        dedupe_key: dedupeKey,
      });
      if (exists) continue;

      const msg =
        d < 0
          ? `"${ev.title}" was due yesterday.`
          : d === 0
            ? `"${ev.title}" is due today!`
            : `"${ev.title}" is coming up in ${d} day${d === 1 ? "" : "s"}.`;

      await db.collection("notifications").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        user_id: user.id,
        competition_id: ev.competition_id ?? null,
        round_id: ev.round_id ?? null,
        task_id: ev.task_id ?? null,
        type: d < 0 ? "overdue_reminder" : "deadline_reminder",
        title: d < 0 ? "Overdue Event" : "Upcoming Deadline",
        message: msg,
        dedupe_key: dedupeKey,
        is_read: false,
        created_at: now,
      });
    }

    return noStoreJson({ events });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch events" },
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

    const title = String(body.title || "").trim();
    const category = body.category || "other";
    const startAt = body.start_at;

    if (!title || !startAt) {
      return NextResponse.json({ error: "title and start_at are required" }, { status: 400 });
    }

    const db = await getDb();
    const dup = await db.collection("calendar_events").findOne({
      workspace_id: workspaceId,
      title,
      start_at: startAt,
      category,
    });
    if (dup) {
      return NextResponse.json(
        { error: "This event already exists on your calendar." },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    const doc = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      competition_id: body.competition_id ?? null,
      round_id: null,
      task_id: null,
      title,
      description: body.description ?? null,
      category,
      start_at: startAt,
      end_at: body.end_at ?? null,
      all_day: Boolean(body.all_day ?? true),
      location_or_url: body.location_or_url ?? null,
      source: body.source ?? "manual",
      source_url: body.source_url ?? null,
      shared_with_team: typeof body.shared_with_team === "boolean" ? body.shared_with_team : true,
      reminder_days: Array.isArray(body.reminder_days) ? body.reminder_days : [7, 3, 1, 0],
      status: "active",
      created_by: user.id,
      created_at: now,
      updated_at: now,
    };

    await db.collection("calendar_events").insertOne(doc);
    return NextResponse.json({ event: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create event" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const id = String(body.id || "");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

    const db = await getDb();
    const existing = await db.collection("calendar_events").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Event not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(String(existing.workspace_id), user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const isAdmin = ["admin", "owner"].includes(String(membership.role));
    if (existing.created_by !== user.id && !isAdmin) {
      return NextResponse.json({ error: "Only the creator or workspace admin can edit this event" }, { status: 403 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.title === "string" && body.title.trim()) updates.title = body.title.trim();
    if (typeof body.category === "string") updates.category = body.category;
    if (typeof body.start_at === "string") updates.start_at = body.start_at;
    if (body.description !== undefined) updates.description = body.description;
    if (body.location_or_url !== undefined) updates.location_or_url = body.location_or_url;
    if (typeof body.shared_with_team === "boolean") updates.shared_with_team = body.shared_with_team;
    if (Array.isArray(body.reminder_days)) updates.reminder_days = body.reminder_days;
    if (body.status === "active" || body.status === "cancelled") updates.status = body.status;

    await db.collection("calendar_events").updateOne({ id }, { $set: updates });

    await logActivity({
      workspaceId: String(existing.workspace_id),
      userId: user.id,
      entityType: "calendar",
      entityId: id,
      action: "calendar_event_updated",
      summary: `Updated calendar event "${String(updates.title || existing.title)}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update event" },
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
    const existing = await db.collection("calendar_events").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Event not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(String(existing.workspace_id), user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const isAdmin = ["admin", "owner"].includes(String(membership.role));
    if (existing.created_by !== user.id && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await db.collection("calendar_events").deleteOne({ id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete event" },
      { status: 500 }
    );
  }
}
