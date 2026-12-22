import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { decryptToken } from "@/backend/lib/github";
import { scanUnstopRegistrationEmails, type DetectedUnstopEmail } from "@/backend/lib/gmail";
import { fetchPublicUnstopOpportunities, type PublicUnstopOpportunity } from "@/backend/lib/unstop";
import { logActivity } from "@/backend/lib/activity";

function normalizeTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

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

    const catalogByUrl = new Map(catalog.map((c) => [c.official_url, c]));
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
        (ev.official_url ? catalogByUrl.get(String(ev.official_url)) : undefined);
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
            { workspace_id: workspaceId, source_url: match.official_url, category: "registration_deadline" },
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

    // 3. Automatic Registered Event Detection via Gmail (when authorized)
    const gmailConn = await db.collection("gmail_connections").findOne({ user_id: user.id });
    let gmailConnected = Boolean(
      gmailConn && gmailConn.status === "connected" && typeof gmailConn.access_token === "string"
    );
    let gmailError: string | null = null;
    let autoRegisteredCount = 0;
    const pendingConfirmations: DetectedUnstopEmail[] = [];

    if (gmailConnected && gmailConn) {
      const scanRes = await scanUnstopRegistrationEmails(decryptToken(String(gmailConn.access_token)));
      if (scanRes.status === 401) {
        gmailConnected = false;
        gmailError = scanRes.error ?? "Gmail authorization expired. Please reconnect.";
        await db
          .collection("gmail_connections")
          .updateOne({ user_id: user.id }, { $set: { status: "revoked", updated_at: now } });
      } else if (!scanRes.ok) {
        gmailError = scanRes.error ?? "Failed to scan Gmail";
      } else {
        for (const emailItem of scanRes.items) {
          // Match against public Unstop catalog by URL or title similarity
          const normEmail = normalizeTitle(emailItem.eventName);
          const matchedOpp =
            (emailItem.unstopUrl ? catalogByUrl.get(emailItem.unstopUrl) : undefined) ||
            catalog.find((c) => {
              const normCat = normalizeTitle(c.title);
              return normCat.length > 4 && (normEmail.includes(normCat) || normCat.includes(normEmail));
            });

          const resolvedDate =
            emailItem.detectedDate ||
            matchedOpp?.event_date ||
            matchedOpp?.registration_deadline ||
            null;

          if (emailItem.confirmationStatus === "confirmed" && resolvedDate) {
            const alreadyImported = await db.collection("unstop_events").findOne({
              workspace_id: workspaceId,
              created_by: user.id,
              $or: [
                { gmail_message_id: emailItem.messageId },
                ...(matchedOpp ? [{ unstop_id: matchedOpp.unstop_id }] : []),
              ],
            });

            if (!alreadyImported) {
              const evTitle = matchedOpp?.title || emailItem.eventName;
              const evUrl = matchedOpp?.official_url || emailItem.unstopUrl || null;
              const evId = crypto.randomUUID();

              await db.collection("unstop_events").insertOne({
                id: evId,
                workspace_id: workspaceId,
                unstop_id: matchedOpp?.unstop_id ?? null,
                gmail_message_id: emailItem.messageId,
                title: evTitle,
                organizer: matchedOpp?.organizer || "Unstop",
                logo_url: matchedOpp?.logo_url ?? null,
                category: matchedOpp?.category || "Hackathon",
                mode: matchedOpp?.mode || "online",
                eligibility: matchedOpp?.eligibility ?? null,
                location: matchedOpp?.location ?? null,
                prize_pool: matchedOpp?.prize_pool ?? null,
                team_size: matchedOpp?.team_size ?? null,
                description: matchedOpp?.description || emailItem.snippet || null,
                registration_deadline: matchedOpp?.registration_deadline ?? null,
                event_date: resolvedDate,
                submission_deadline: null,
                official_url: evUrl,
                status: "registered",
                shared_with_team: false, // Personal registration private by default
                notes: `Auto-detected from Gmail confirmation: "${emailItem.subject}"`,
                source_mode: "gmail_auto",
                created_by: user.id,
                created_at: now,
                updated_at: now,
              });

              // Automatically add to user's private ORBYTE Calendar (deduplicated)
              const startAt = new Date(`${resolvedDate}T12:00:00Z`).toISOString();
              const calDup = await db.collection("calendar_events").findOne({
                workspace_id: workspaceId,
                created_by: user.id,
                title: `${evTitle} — Registered Event`,
                start_at: startAt,
              });
              if (!calDup) {
                await db.collection("calendar_events").insertOne({
                  id: crypto.randomUUID(),
                  workspace_id: workspaceId,
                  competition_id: null,
                  round_id: null,
                  task_id: null,
                  title: `${evTitle} — Registered Event`,
                  description: emailItem.subject,
                  category: "other",
                  start_at: startAt,
                  end_at: null,
                  all_day: true,
                  location_or_url: evUrl,
                  source: "gmail_unstop_auto",
                  source_url: evUrl,
                  shared_with_team: false,
                  reminder_days: [7, 3, 1, 0],
                  status: "active",
                  created_by: user.id,
                  created_at: now,
                  updated_at: now,
                });
              }
              autoRegisteredCount += 1;
            }
          } else {
            // Ambiguous registration info -> ask user for confirmation
            pendingConfirmations.push(emailItem);
          }
        }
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
          auto_registered_count: autoRegisteredCount,
        },
      },
      { upsert: true }
    );

    if (autoRegisteredCount > 0 || updatedEvents > 0) {
      await logActivity({
        workspaceId,
        userId: user.id,
        entityType: "unstop_sync",
        entityId: workspaceId,
        action: "unstop_auto_synced",
        summary: `Synced Unstop: ${autoRegisteredCount} auto-detected registration(s), ${updatedEvents} updated deadline(s)`,
      });
    }

    return noStoreJson({
      ok: true,
      lastSyncAt: now,
      catalogCount: catalog.length,
      updatedEvents,
      gmailConnected,
      gmailError,
      autoRegisteredCount,
      pendingConfirmations,
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Unstop sync failed" },
      { status: 500 }
    );
  }
}
