import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";

function isAdminRole(role: string): boolean {
  return role === "admin" || role === "owner";
}

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership || !isAdminRole(membership.role)) {
      return noStoreJson({ error: "Only Team Admins can manage invitations." }, { status: 403 });
    }

    const db = await getDb();
    const nowIso = new Date().toISOString();

    // Mark any expired active invitations
    await db.collection("invitations").updateMany(
      {
        workspace_id: workspaceId,
        status: "active",
        expires_at: { $ne: null, $lt: nowIso },
      },
      { $set: { status: "expired" } }
    );

    const invitations = await db
      .collection("invitations")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ created_at: -1 })
      .toArray();

    return noStoreJson({ invitations });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load invitations" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { workspaceId, expiryHours } = await request.json();
    if (!workspaceId) return NextResponse.json({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership || !isAdminRole(membership.role)) {
      return NextResponse.json({ error: "Only Team Admins can generate invitations." }, { status: 403 });
    }

    const db = await getDb();
    const ws = await db.collection("workspaces").findOne({ id: workspaceId });
    if (!ws || ws.type !== "team") {
      return NextResponse.json(
        { error: "Invitations are only available for Team workspaces." },
        { status: 400 }
      );
    }

    const now = new Date();
    const hours = expiryHours === null || expiryHours === 0 ? null : Number(expiryHours) || 168;
    const expiresAt = hours ? new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString() : null;
    const code = crypto.randomBytes(8).toString("hex");

    const invitation = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      code,
      created_by: user.id,
      expires_at: expiresAt,
      status: "active" as const,
      used_count: 0,
      created_at: now.toISOString(),
    };

    await db.collection("invitations").insertOne(invitation);

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "invitation",
      entityId: invitation.id,
      action: "invitation_created",
      summary: `Generated a new team invitation code`,
    });

    return NextResponse.json({ invitation });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate invitation" },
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
    const existing = await db.collection("invitations").findOne({ id });
    if (!existing) return NextResponse.json({ error: "Invitation not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership || !isAdminRole(membership.role)) {
      return NextResponse.json({ error: "Only Team Admins can revoke invitations." }, { status: 403 });
    }

    await db.collection("invitations").updateOne({ id }, { $set: { status: "revoked" } });

    await logActivity({
      workspaceId: existing.workspace_id,
      userId: user.id,
      entityType: "invitation",
      entityId: id,
      action: "invitation_revoked",
      summary: `Revoked team invitation code`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to revoke invitation" },
      { status: 500 }
    );
  }
}
