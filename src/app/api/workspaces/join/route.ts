import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, WORKSPACE_COOKIE } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";

const joinSchema = z.object({
  inviteCode: z.string().min(4).max(64),
});

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const parsed = joinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid invitation code" }, { status: 400 });
    }

    const code = parsed.data.inviteCode.trim().toLowerCase();
    const db = await getDb();

    const invitation = await db.collection("invitations").findOne({ code });
    if (!invitation) {
      return NextResponse.json({ error: "Invalid invitation code." }, { status: 404 });
    }

    if (invitation.status === "revoked") {
      return NextResponse.json(
        { error: "This invitation code has been revoked by the Team Admin." },
        { status: 410 }
      );
    }

    if (invitation.status === "expired") {
      return NextResponse.json({ error: "This invitation code has expired." }, { status: 410 });
    }

    if (invitation.expires_at && new Date(invitation.expires_at).getTime() < Date.now()) {
      await db
        .collection("invitations")
        .updateOne({ id: invitation.id }, { $set: { status: "expired" } });
      return NextResponse.json({ error: "This invitation code has expired." }, { status: 410 });
    }

    const workspace = await db
      .collection("workspaces")
      .findOne({ id: invitation.workspace_id, type: "team" }, { projection: { _id: 0 } });

    if (!workspace) {
      return NextResponse.json({ error: "Team workspace no longer exists." }, { status: 404 });
    }

    const existingMembership = await db
      .collection("workspace_members")
      .findOne({ workspace_id: workspace.id, user_id: user.id });

    if (existingMembership && existingMembership.status === "active") {
      return NextResponse.json(
        { error: "You are already a member of this team." },
        { status: 409 }
      );
    }

    if (existingMembership) {
      await db
        .collection("workspace_members")
        .updateOne({ id: existingMembership.id }, { $set: { status: "active", role: "member" } });
    } else {
      await db.collection("workspace_members").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspace.id,
        user_id: user.id,
        role: "member",
        status: "active",
        joined_at: new Date().toISOString(),
      });
    }

    await db.collection("invitations").updateOne(
      { id: invitation.id },
      { $inc: { used_count: 1 } }
    );

    await db.collection("users").updateOne(
      { id: user.id },
      { $set: { last_active_workspace_id: workspace.id, updated_at: new Date().toISOString() } }
    );

    await logActivity({
      workspaceId: workspace.id,
      userId: user.id,
      entityType: "workspace_member",
      entityId: user.id,
      action: "member_joined",
      summary: `${user.full_name || user.email} joined "${workspace.name}"`,
    });

    const res = NextResponse.json({ workspace });
    res.cookies.set(WORKSPACE_COOKIE, workspace.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to join team" },
      { status: 500 }
    );
  }
}
