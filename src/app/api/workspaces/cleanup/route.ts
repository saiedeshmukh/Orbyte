import { NextResponse } from "next/server";
import { getSessionUser, WORKSPACE_COOKIE } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";

/**
 * Safe cleanup for legacy duplicate workspaces (both personal and duplicate-named teams):
 * - NEVER deletes or merges workspaces that contain any competitions, rounds, tasks, achievements, or events.
 * - Keeps the primary workspace (or any workspace with data) and removes only empty duplicates.
 */
export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const db = await getDb();
    const memberships = await db
      .collection("workspace_members")
      .find({ user_id: user.id, status: "active" })
      .toArray();

    const wsIds = memberships.map((m) => String(m.workspace_id));
    const userWorkspaces = await db
      .collection("workspaces")
      .find({ id: { $in: wsIds } })
      .sort({ created_at: 1 })
      .toArray();

    if (userWorkspaces.length <= 1) {
      return NextResponse.json({ removed: 0, kept: userWorkspaces[0]?.id ?? null });
    }

    const withCounts = await Promise.all(
      userWorkspaces.map(async (ws) => {
        const [comps, tasks, achs, evs] = await Promise.all([
          db.collection("competitions").countDocuments({ workspace_id: ws.id }),
          db.collection("tasks").countDocuments({ workspace_id: ws.id }),
          db.collection("achievements").countDocuments({ workspace_id: ws.id }),
          db.collection("calendar_events").countDocuments({ workspace_id: ws.id }),
        ]);
        return { ws, totalRecords: comps + tasks + achs + evs };
      })
    );

    const seenKeys = new Set<string>();
    const toRemove: typeof withCounts = [];
    let primaryPersonal = withCounts.find((x) => x.ws.type === "personal" && x.totalRecords > 0) ??
      withCounts.find((x) => x.ws.type === "personal");

    for (const item of withCounts) {
      const key =
        item.ws.type === "personal"
          ? "personal"
          : `team:${String(item.ws.name).trim().toLowerCase()}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        if (item.ws.type === "personal" && !primaryPersonal) primaryPersonal = item;
      } else if (item.totalRecords === 0) {
        toRemove.push(item);
      }
    }

    for (const item of toRemove) {
      await Promise.all([
        db.collection("workspaces").deleteOne({ id: item.ws.id }),
        db.collection("workspace_members").deleteMany({ workspace_id: item.ws.id }),
      ]);
    }

    const fallbackActive =
      withCounts.find((x) => !toRemove.some((r) => r.ws.id === x.ws.id))?.ws.id ??
      primaryPersonal?.ws.id ??
      null;

    if (fallbackActive) {
      await db.collection("users").updateOne(
        { id: user.id },
        {
          $set: {
            ...(primaryPersonal ? { personal_workspace_id: primaryPersonal.ws.id } : {}),
            last_active_workspace_id: fallbackActive,
            updated_at: new Date().toISOString(),
          },
        }
      );
    }

    const res = NextResponse.json({
      removed: toRemove.length,
      kept: fallbackActive,
    });
    if (fallbackActive) {
      res.cookies.set(WORKSPACE_COOKIE, fallbackActive, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cleanup failed" },
      { status: 500 }
    );
  }
}
