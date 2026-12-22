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
    const competitions = await db
      .collection("competitions")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ updated_at: -1 })
      .toArray();

    return noStoreJson({ competitions });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch competitions" },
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

    const doc = {
      id,
      workspace_id: workspaceId,
      name: String(body.name || "").trim(),
      organizer: String(body.organizer || "").trim(),
      platform: body.platform ?? null,
      registration_url: body.registration_url ?? null,
      official_url: body.official_url ?? null,
      description: body.description ?? null,
      category: body.category || "General",
      registration_date: body.registration_date ?? null,
      submission_deadline: body.submission_deadline ?? null,
      result_announcement_date: body.result_announcement_date ?? null,
      current_round_number: Number(body.current_round_number) || 1,
      status: body.status || "interested",
      project_name: body.project_name ?? null,
      github_url: body.github_url ?? null,
      deployment_url: body.deployment_url ?? null,
      submission_url: body.submission_url ?? null,
      notes: body.notes ?? null,
      created_by: user.id,
      created_at: now,
      updated_at: now,
    };

    await db.collection("competitions").insertOne(doc);

    const eventsToCreate = [];
    if (doc.registration_date) {
      eventsToCreate.push({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: id,
        round_id: null,
        task_id: null,
        title: `${doc.name} — Registration`,
        description: null,
        category: "registration_deadline",
        start_at: doc.registration_date,
        end_at: null,
        all_day: true,
        location_or_url: doc.registration_url || doc.official_url || "",
        created_by: user.id,
        created_at: now,
        updated_at: now,
      });
    }
    if (doc.submission_deadline) {
      eventsToCreate.push({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: id,
        round_id: null,
        task_id: null,
        title: `${doc.name} — Submission Deadline`,
        description: null,
        category: "submission_deadline",
        start_at: doc.submission_deadline,
        end_at: null,
        all_day: true,
        location_or_url: doc.official_url || "",
        created_by: user.id,
        created_at: now,
        updated_at: now,
      });
    }
    if (doc.result_announcement_date) {
      eventsToCreate.push({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: id,
        round_id: null,
        task_id: null,
        title: `${doc.name} — Results`,
        description: null,
        category: "result_announcement",
        start_at: doc.result_announcement_date,
        end_at: null,
        all_day: true,
        location_or_url: doc.official_url || "",
        created_by: user.id,
        created_at: now,
        updated_at: now,
      });
    }
    if (eventsToCreate.length > 0) {
      await db.collection("calendar_events").insertMany(eventsToCreate);
    }

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "competition",
      entityId: id,
      action: "competition_created",
      summary: `Added competition "${doc.name}"`,
    });

    return NextResponse.json({ competition: doc });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create competition" },
      { status: 500 }
    );
  }
}
