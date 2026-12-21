import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";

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
    const events = await db
      .collection("calendar_events")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ start_at: 1 })
      .toArray();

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

    const db = await getDb();
    const now = new Date().toISOString();
    const doc = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      competition_id: body.competition_id ?? null,
      round_id: null,
      task_id: null,
      title: String(body.title || "").trim(),
      description: body.description ?? null,
      category: body.category || "other",
      start_at: body.start_at,
      end_at: body.end_at ?? null,
      all_day: Boolean(body.all_day ?? true),
      location_or_url: body.location_or_url ?? null,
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
