import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import {
  canonicalizeUnstopUrl,
  fetchPublicUnstopOpportunities,
  type PublicUnstopOpportunity,
} from "@/backend/lib/unstop";
import { logActivity } from "@/backend/lib/activity";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const workspaceId = String(body.workspaceId || "");
    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const now = new Date().toISOString();

    // 1. Sync public Unstop catalog
    const fetched = await fetchPublicUnstopOpportunities({ perPage: 20 });
    if (fetched.ok && fetched.items.length > 0) {
      for (const item of fetched.items) {
        await db.collection("unstop_catalog").updateOne(
          { unstop_id: item.unstop_id },
          { $set: { ...item, synced_at: now } },
          { upsert: true }
        );
      }
      await db.collection("unstop_sync_state").updateOne(
        { id: "global_catalog" },
        { $set: { id: "global_catalog", last_sync_at: now, count: fetched.items.length } },
        { upsert: true }
      );
    }

    const catalog = (await db
      .collection("unstop_catalog")
      .find({}, { projection: { _id: 0 } })
      .toArray()) as unknown as PublicUnstopOpportunity[];

    const catalogByUrl = new Map(catalog.map((c) => [canonicalizeUnstopUrl(c.official_url).url, c]));
    const catalogById = new Map(catalog.map((c) => [c.unstop_id, c]));

    // 2. Update existing tracked events & calendar deadlines without duplicating
    let updatedEvents = 0;
    const tracked = await db
      .collection("unstop_events")
      .find({ workspace_id: workspaceId })
      .toArray();

    for (const ev of tracked) {
      const match =
        (ev.unstop_id ? catalogById.get(Number(ev.unstop_id)) : undefined) ||
        (ev.official_url
          ? catalogByUrl.get(canonicalizeUnstopUrl(String(ev.official_url)).url)
          : undefined);
      if (!match) continue;

      const deadlineChanged =
        match.registration_deadline !== ev.registration_deadline ||
        match.event_date !== ev.event_date;

      const nextStatus =
        match.is_closed && ev.status === "interested" ? "missed" : ev.status;

      if (deadlineChanged || nextStatus !== ev.status) {
        await db.collection("unstop_events").updateOne(
          { id: ev.id },
          {
            $set: {
              registration_deadline: match.registration_deadline,
              event_date: match.event_date,
              status: nextStatus,
              updated_at: now,
            },
          }
        );

        if (match.registration_deadline) {
          await db.collection("calendar_events").updateMany(
            {
              workspace_id: workspaceId,
              source_url: match.official_url,
              category: "registration_deadline",
            },
            {
              $set: {
                start_at: new Date(`${match.registration_deadline}T12:00:00Z`).toISOString(),
                updated_at: now,
              },
            }
          );
        }
        updatedEvents += 1;
      }
    }

    await db.collection("unstop_sync_state").updateOne(
      { id: `ws_${workspaceId}_${user.id}` },
      {
        $set: {
          id: `ws_${workspaceId}_${user.id}`,
          workspace_id: workspaceId,
          user_id: user.id,
          last_sync_at: now,
          updated_events: updatedEvents,
        },
      },
      { upsert: true }
    );

    if (updatedEvents > 0) {
      await logActivity({
        workspaceId,
        userId: user.id,
        entityType: "unstop_sync",
        entityId: workspaceId,
        action: "unstop_auto_synced",
        summary: `Synced Unstop: ${updatedEvents} updated deadline(s)`,
      });
    }

    return noStoreJson({
      ok: true,
      lastSyncAt: now,
      catalogCount: catalog.length,
      updatedEvents,
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Unstop sync failed" },
      { status: 500 }
    );
  }
}
