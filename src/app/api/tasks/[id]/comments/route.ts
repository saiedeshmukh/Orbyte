import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const task = await db.collection("tasks").findOne({ id });
    if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(task.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const rawComments = await db
      .collection("task_comments")
      .find({ task_id: id }, { projection: { _id: 0 } })
      .sort({ created_at: 1 })
      .toArray();

    const userIds = Array.from(new Set(rawComments.map((c) => c.user_id)));
    const profiles = await db
      .collection("users")
      .find({ id: { $in: userIds } }, { projection: { _id: 0, password_hash: 0 } })
      .toArray();
    const pMap = new Map(profiles.map((p) => [p.id, p]));

    const comments = rawComments.map((c) => ({
      ...c,
      profile: pMap.get(c.user_id) ?? null,
    }));

    return NextResponse.json({ comments });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load comments" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const task = await db.collection("tasks").findOne({ id });
    if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(task.workspace_id, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const body = await request.json();
    const content = String(body.content || "").trim();
    if (!content) return NextResponse.json({ error: "Comment required" }, { status: 400 });

    const now = new Date().toISOString();
    const comment = {
      id: crypto.randomUUID(),
      task_id: id,
      workspace_id: task.workspace_id,
      user_id: user.id,
      content,
      created_at: now,
      updated_at: now,
    };

    await db.collection("task_comments").insertOne(comment);
    return NextResponse.json({ comment: { ...comment, profile: user } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add comment" },
      { status: 500 }
    );
  }
}
