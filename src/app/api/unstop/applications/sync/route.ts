import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { canonicalizeUnstopUrl } from "@/backend/lib/unstop";
import { logActivity } from "@/backend/lib/activity";
import { hashSyncToken } from "@/app/api/unstop/sync-token/route";

export interface IncomingUnstopApplication {
  application_id?: string | null;
  unstop_id?: number | null;
  title: string;
  official_url?: string | null;
  organizer?: string | null;
  category?: string | null;
  registration_date?: string | null;
  registered_by_email?: string | null;
  team_name?: string | null;
  form_status?: string | null;
  team_status?: string | null;
  deadline?: string | null;
  application_status?: string | null;
}

function normalizeTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function parseOptionalDate(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

function mapApplicationToOrbyteStatus(app: IncomingUnstopApplication): "registered" | "ongoing" | "completed" {
  const combined = `${app.application_status || ""} ${app.form_status || ""} ${app.team_status || ""}`.toLowerCase();
  if (/completed|winner|finalist|result\s+declared|closed|rejected|participated|attended/.test(combined)) {
    return "completed";
  }
  if (/shortlisted|selected|in\s+progress|ongoing|round\s+\d+|submitted/.test(combined)) {
    return "ongoing";
  }
  return "registered";
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: Request) {
  try {
    const db = await getDb();
    const now = new Date().toISOString();

    let userId: string | null = null;
    let workspaceId: string | null = null;

    const authHeader = request.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    const body = (await request.json().catch(() => ({}))) as {
      workspaceId?: string;
      applications?: IncomingUnstopApplication[];
      source?: string;
    };

    if (bearer && bearer.startsWith("orb_unstop_")) {
      const tokenHash = hashSyncToken(bearer);
      const tokenDoc = await db
        .collection("unstop_sync_tokens")
        .findOne({ token_hash: tokenHash });
      if (!tokenDoc) {
        return noStoreJson(
          { error: "Invalid or revoked ORBYTE Sync Token." },
          { status: 401, headers: corsHeaders() }
        );
      }
      userId = String(tokenDoc.user_id);
      workspaceId = String(tokenDoc.workspace_id);
      await db
        .collection("unstop_sync_tokens")
        .updateOne({ token_hash: tokenHash }, { $set: { last_used_at: now } });
    } else {
      const user = await getSessionUser();
      if (!user) {
        return noStoreJson({ error: "Unauthorized" }, { status: 401, headers: corsHeaders() });
      }
      workspaceId = String(body.workspaceId || "");
      if (!workspaceId) {
        return noStoreJson(
          { error: "workspaceId required" },
          { status: 400, headers: corsHeaders() }
        );
      }
      const membership = await requireWorkspaceMembership(workspaceId, user.id);
      if (!membership) {
        return noStoreJson({ error: "Forbidden" }, { status: 403, headers: corsHeaders() });
      }
      userId = user.id;
    }

    const apps = Array.isArray(body.applications) ? body.applications : [];
    if (apps.length === 0) {
      return noStoreJson(
        { error: "No Unstop applications were provided to sync." },
        { status: 400, headers: corsHeaders() }
      );
    }

    let createdCount = 0;
    let updatedCount = 0;
    const syncedEvents: Record<string, unknown>[] = [];

    const existingAll = await db
      .collection("unstop_events")
      .find({ workspace_id: workspaceId })
      .toArray();

    for (const rawApp of apps) {
      const title = String(rawApp.title || "").trim();
      if (!title || title.length < 2) continue;

      const canon = rawApp.official_url
        ? canonicalizeUnstopUrl(String(rawApp.official_url))
        : { url: null, eventId: null };
      const resolvedUnstopId = rawApp.unstop_id ? Number(rawApp.unstop_id) : canon.eventId;
      const appId = rawApp.application_id ? String(rawApp.application_id).trim() : null;
      const normTitle = normalizeTitle(title);

      const regDate = parseOptionalDate(rawApp.registration_date) || now.slice(0, 10);
      const deadlineDate = parseOptionalDate(rawApp.deadline);
      const mappedStatus = mapApplicationToOrbyteStatus(rawApp);

      // Deduplicate reliably across application_id, unstop_id, canonical URL, or normalized title
      const existing = existingAll.find(
        (ev) =>
          (appId && ev.unstop_application_id === appId) ||
          (resolvedUnstopId && ev.unstop_id === resolvedUnstopId) ||
          (canon.url && ev.official_url === canon.url) ||
          (normTitle.length > 3 && normalizeTitle(String(ev.title || "")) === normTitle)
      );

      if (existing) {
        const updateSet = {
          unstop_application_id: appId ?? existing.unstop_application_id ?? null,
          unstop_id: resolvedUnstopId ?? existing.unstop_id ?? null,
          official_url: canon.url ?? existing.official_url ?? null,
          organizer: rawApp.organizer?.trim() || existing.organizer || "Unstop",
          category: rawApp.category?.trim() || existing.category || "Competition",
          registration_date: regDate || existing.registration_date || null,
          registered_by_email: rawApp.registered_by_email?.trim() || existing.registered_by_email || null,
          team_name: rawApp.team_name?.trim() || existing.team_name || null,
          form_status: rawApp.form_status?.trim() || existing.form_status || null,
          team_status: rawApp.team_status?.trim() || existing.team_status || null,
          registration_deadline: deadlineDate ?? existing.registration_deadline ?? null,
          application_status: rawApp.application_status?.trim() || existing.application_status || null,
          status: existing.status === "completed" ? "completed" : mappedStatus,
          shared_with_team: true,
          source_mode: body.source === "file_import" ? "unstop_import" : "unstop_extension",
          last_synced_at: now,
          updated_at: now,
        };
        await db.collection("unstop_events").updateOne({ id: existing.id }, { $set: updateSet });
        syncedEvents.push({ ...existing, ...updateSet, _id: undefined });
        updatedCount += 1;
      } else {
        const newDoc = {
          id: crypto.randomUUID(),
          workspace_id: workspaceId,
          unstop_application_id: appId,
          unstop_id: resolvedUnstopId,
          title,
          organizer: rawApp.organizer?.trim() || "Unstop",
          logo_url: null,
          category: rawApp.category?.trim() || "Competition",
          mode: "online",
          eligibility: null,
          location: null,
          prize_pool: null,
          team_size: null,
          team_name: rawApp.team_name?.trim() || null,
          registration_date: regDate,
          registered_by_email: rawApp.registered_by_email?.trim() || null,
          form_status: rawApp.form_status?.trim() || null,
          team_status: rawApp.team_status?.trim() || null,
          application_status: rawApp.application_status?.trim() || null,
          description: null,
          registration_deadline: deadlineDate,
          event_date: deadlineDate,
          submission_deadline: null,
          official_url: canon.url,
          status: mappedStatus,
          shared_with_team: true,
          notes: `Synced from Unstop My Applications`,
          source_mode: body.source === "file_import" ? "unstop_import" : "unstop_extension",
          created_by: userId,
          last_synced_at: now,
          created_at: now,
          updated_at: now,
        };
        await db.collection("unstop_events").insertOne(newDoc);
        existingAll.push(newDoc as unknown as (typeof existingAll)[number]);
        syncedEvents.push({ ...newDoc, _id: undefined });
        createdCount += 1;

        if (deadlineDate) {
          const startAt = new Date(`${deadlineDate}T12:00:00Z`).toISOString();
          const calDup = await db.collection("calendar_events").findOne({
            workspace_id: workspaceId,
            created_by: userId,
            title: `${title} — Registered Event`,
            start_at: startAt,
          });
          if (!calDup) {
            await db.collection("calendar_events").insertOne({
              id: crypto.randomUUID(),
              workspace_id: workspaceId,
              competition_id: null,
              round_id: null,
              task_id: null,
              title: `${title} — Registered Event`,
              description: rawApp.organizer || "Unstop My Applications",
              category: "registration_deadline",
              start_at: startAt,
              end_at: null,
              all_day: true,
              location_or_url: canon.url,
              source: "unstop_my_applications",
              source_url: canon.url,
              shared_with_team: false,
              reminder_days: [7, 3, 1, 0],
              status: "active",
              created_by: userId,
              created_at: now,
              updated_at: now,
            });
          }
        }
      }
    }

    await db.collection("unstop_sync_state").updateOne(
      { id: `ws_${workspaceId}_${userId}` },
      {
        $set: {
          id: `ws_${workspaceId}_${userId}`,
          workspace_id: workspaceId,
          user_id: userId,
          last_sync_at: now,
          last_applications_sync_at: now,
          created_applications: createdCount,
          updated_applications: updatedCount,
        },
      },
      { upsert: true }
    );

    await logActivity({
      workspaceId,
      userId,
      entityType: "unstop_applications",
      entityId: workspaceId,
      action: "unstop_applications_synced",
      summary: `Synced Unstop My Applications: ${createdCount} new, ${updatedCount} updated`,
    });

    const workspaceDoc = await db
      .collection("workspaces")
      .findOne({ id: workspaceId }, { projection: { _id: 0, name: 1 } });

    return noStoreJson(
      {
        ok: true,
        workspaceId,
        workspaceName: workspaceDoc?.name ? String(workspaceDoc.name) : null,
        lastSyncAt: now,
        totalProcessed: apps.length,
        createdCount,
        updatedCount,
        events: syncedEvents,
      },
      { headers: corsHeaders() }
    );
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to sync Unstop applications" },
      { status: 500, headers: corsHeaders() }
    );
  }
}
