import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { fetchPublicUnstopOpportunities } from "@/backend/lib/unstop";

const CACHE_TTL_MS = 15 * 60 * 1000;

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    const forceRefresh = searchParams.get("refresh") === "1";

    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const syncState = await db.collection("unstop_sync_state").findOne({ id: "global_catalog" });
    const lastSyncMs = syncState?.last_sync_at ? new Date(String(syncState.last_sync_at)).getTime() : 0;
    const isStale = !lastSyncMs || Date.now() - lastSyncMs > CACHE_TTL_MS;

    let syncError: string | null = null;
    if (forceRefresh || isStale) {
      const fetched = await fetchPublicUnstopOpportunities({ perPage: 20 });
      if (fetched.ok && fetched.items.length > 0) {
        const now = new Date().toISOString();
        for (const item of fetched.items) {
          await db.collection("unstop_catalog").updateOne(
            { unstop_id: item.unstop_id },
            { $set: { ...item, synced_at: now } },
            { upsert: true }
          );
        }
        await db.collection("unstop_sync_state").updateOne(
          { id: "global_catalog" },
          {
            $set: {
              id: "global_catalog",
              last_sync_at: now,
              count: fetched.items.length,
              last_error: null,
            },
          },
          { upsert: true }
        );
      } else if (fetched.error) {
        syncError = fetched.error;
      }
    }

    const [opportunities, savedEvents, globalSync, wsSync] = await Promise.all([
      db
        .collection("unstop_catalog")
        .find({}, { projection: { _id: 0 } })
        .sort({ is_closed: 1, registration_deadline: 1 })
        .limit(80)
        .toArray(),
      db
        .collection("unstop_events")
        .find({ workspace_id: workspaceId }, { projection: { _id: 0, id: 1, official_url: 1, status: 1, unstop_id: 1 } })
        .toArray(),
      db.collection("unstop_sync_state").findOne({ id: "global_catalog" }, { projection: { _id: 0 } }),
      db.collection("unstop_sync_state").findOne({ id: `ws_${workspaceId}_${user.id}` }, { projection: { _id: 0 } }),
    ]);

    return noStoreJson({
      opportunities,
      savedEvents,
      lastSyncAt: wsSync?.last_sync_at ?? globalSync?.last_sync_at ?? null,
      syncError,
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to discover Unstop opportunities" },
      { status: 500 }
    );
  }
}
