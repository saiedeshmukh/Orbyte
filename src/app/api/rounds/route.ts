import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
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
    const rounds = await db
      .collection("rounds")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ deadline: 1 })
      .toArray();

    return noStoreJson({ rounds });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch rounds" },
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

    const doc = {
      id,
      competition_id: body.competition_id,
      workspace_id: workspaceId,
      round_number: Number(body.round_number) || 1,
      name: String(body.name || "").trim(),
      description: body.description ?? null,
      requirements: body.requirements ?? null,
      start_date: body.start_date ?? null,
      deadline: body.deadline ?? null,
      result_date: body.result_date ?? null,
      submission_url: body.submission_url ?? null,
      status: body.status || "upcoming",
      notes: body.notes ?? null,
      updated_at: now,
    };

    if (isEdit) {
      await db.collection("rounds").updateOne({ id, workspace_id: workspaceId }, { $set: doc });
    } else {
      await db.collection("rounds").insertOne({ ...doc, created_at: now });
    }

    const comp = await db.collection("competitions").findOne({ id: doc.competition_id });

    await db.collection("calendar_events").deleteMany({ round_id: id });
    if (doc.deadline) {
      await db.collection("calendar_events").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: doc.competition_id,
        round_id: id,
        task_id: null,
        title: `${comp?.name ?? "Competition"} — R${doc.round_number}: ${doc.name}`,
        description: null,
        category: "round_date",
        start_at: doc.deadline,
        end_at: null,
        all_day: true,
        location_or_url: doc.submission_url || comp?.official_url || "",
        created_by: user.id,
        created_at: now,
        updated_at: now,
      });
    }

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "round",
      entityId: id,
      action: isEdit ? "round_updated" : "round_created",
      summary: `${isEdit ? "Updated" : "Added"} Round ${doc.round_number} (${doc.name})`,
    });

    return NextResponse.json({ round: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save round" },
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
    const existing = await db.collection("rounds").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await Promise.all([
      db.collection("rounds").deleteOne({ id }),
      db.collection("calendar_events").deleteMany({ round_id: id }),
    ]);

    await logActivity({
      workspaceId: existing.workspace_id,
      userId: user.id,
      entityType: "round",
      entityId: id,
      action: "round_deleted",
      summary: `Deleted Round ${existing.round_number} (${existing.name})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete round" },
      { status: 500 }
    );
  }
}
