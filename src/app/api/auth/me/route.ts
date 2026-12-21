import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, WORKSPACE_COOKIE } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return noStoreJson({
        user: null,
        workspaces: [],
        activeWorkspace: null,
        members: [],
        myRole: null,
        notifications: [],
      });
    }

    const db = await getDb();
    const memberships = await db
      .collection("workspace_members")
      .find({ user_id: user.id, status: "active" }, { projection: { _id: 0 } })
      .sort({ joined_at: 1 })
      .toArray();

    if (memberships.length === 0) {
      return noStoreJson({
        user,
        workspaces: [],
        activeWorkspace: null,
        members: [],
        myRole: null,
        notifications: [],
      });
    }

    const wsIds = memberships.map((m) => m.workspace_id);
    // Strict isolation: personal workspaces must also be owned by this user
    const workspaces = await db
      .collection("workspaces")
      .find(
        {
          id: { $in: wsIds },
          $or: [{ type: "team" }, { type: "personal", created_by: user.id }],
        },
        { projection: { _id: 0 } }
      )
      .sort({ created_at: 1 })
      .toArray();

    const cookieStore = await cookies();
    const cookieWsId = cookieStore.get(WORKSPACE_COOKIE)?.value;
    const dbLastWsId = user.last_active_workspace_id;

    // Source of truth: persistent DB field first, then cookie, then first authorized workspace
    const activeWorkspace =
      workspaces.find((w) => w.id === dbLastWsId) ??
      workspaces.find((w) => w.id === cookieWsId) ??
      workspaces[0] ??
      null;

    if (!activeWorkspace) {
      return noStoreJson({
        user,
        workspaces: [],
        activeWorkspace: null,
        members: [],
        myRole: null,
        notifications: [],
      });
    }

    const activeMembership = memberships.find((m) => m.workspace_id === activeWorkspace.id);
    const rawMembers = await db
      .collection("workspace_members")
      .find({ workspace_id: activeWorkspace.id, status: "active" }, { projection: { _id: 0 } })
      .sort({ joined_at: 1 })
      .toArray();

    const userIds = rawMembers.map((m) => m.user_id);
    const profiles = await db
      .collection("users")
      .find({ id: { $in: userIds } }, { projection: { _id: 0, password_hash: 0 } })
      .toArray();
    const pMap = new Map(profiles.map((p) => [p.id, p]));
    const members = rawMembers.map((m) => ({
      ...m,
      profile: pMap.get(m.user_id) ?? null,
    }));

    const notifications = await db
      .collection("notifications")
      .find({ workspace_id: activeWorkspace.id }, { projection: { _id: 0 } })
      .sort({ created_at: -1 })
      .limit(20)
      .toArray();

    return noStoreJson({
      user,
      workspaces,
      activeWorkspace,
      members,
      myRole: activeMembership?.role ?? "member",
      notifications,
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Database connection error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const db = await getDb();
    await db.collection("users").updateOne(
      { id: user.id },
      {
        $set: {
          full_name: typeof body.full_name === "string" ? body.full_name.trim() : user.full_name,
          role_title: typeof body.role_title === "string" ? body.role_title.trim() : user.role_title,
          telegram_username:
            typeof body.telegram_username === "string"
              ? body.telegram_username.trim()
              : user.telegram_username,
          bio: typeof body.bio === "string" ? body.bio.trim() : user.bio,
          updated_at: new Date().toISOString(),
        },
      }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profile" },
      { status: 500 }
    );
  }
}
