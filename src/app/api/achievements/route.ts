import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";
import { ACHIEVEMENT_OUTCOME_CONFIG } from "@/shared/lib/constants";
import type { AchievementOutcome } from "@/types/database";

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
    const achievements = await db
      .collection("achievements")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ year: -1, created_at: -1 })
      .toArray();

    return noStoreJson({ achievements });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch achievements" },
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
    const id = crypto.randomUUID();
    const outcome = (body.outcome || "participated") as AchievementOutcome;

    const doc = {
      id,
      workspace_id: workspaceId,
      user_id: user.id,
      competition_id: body.competition_id ?? null,
      competition_name: String(body.competition_name || "").trim(),
      organizer: body.organizer ?? null,
      category: body.category || "General",
      outcome,
      rounds_cleared: Number(body.rounds_cleared) || 0,
      announcement_date: body.announcement_date ?? null,
      prize_won: body.prize_won ?? null,
      certificate_url: body.certificate_url ?? null,
      project_url: body.project_url ?? null,
      notes: body.notes ?? null,
      year: Number(body.year) || new Date().getFullYear(),
      created_at: now,
      updated_at: now,
    };

    await db.collection("achievements").insertOne(doc);

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "achievement",
      entityId: id,
      action: "result_recorded",
      summary: `Recorded "${ACHIEVEMENT_OUTCOME_CONFIG[outcome].label}" for "${doc.competition_name}"`,
    });

    return NextResponse.json({ achievement: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save achievement" },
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
    const existing = await db.collection("achievements").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await db.collection("achievements").deleteOne({ id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete achievement" },
      { status: 500 }
    );
  }
}
