import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { canonicalizeUnstopUrl, isValidUnstopUrl } from "@/backend/lib/unstop";
import { logActivity } from "@/backend/lib/activity";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const allEvents = await db
      .collection("unstop_events")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ created_at: -1 })
      .toArray();

    // Private registrations (shared_with_team === false) are visible only to their owner
    const events = allEvents.filter(
      (ev) => ev.shared_with_team !== false || ev.created_by === user.id
    );

    return noStoreJson({ events });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load Unstop events" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "");
    const title = String(body.title || "").trim();
    const officialUrl = body.official_url ? String(body.official_url).trim() : null;

    if (!workspaceId || !title) {
      return noStoreJson({ error: "workspaceId and title are required" }, { status: 400 });
    }
    if (officialUrl && !isValidUnstopUrl(officialUrl)) {
      return noStoreJson({ error: "Please enter a valid Unstop event URL." }, { status: 400 });
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const canon = officialUrl ? canonicalizeUnstopUrl(officialUrl) : { url: null, eventId: null };
    const resolvedUnstopId = body.unstop_id ? Number(body.unstop_id) : canon.eventId;

    const dupChecks: Record<string, unknown>[] = [];
    if (canon.url) dupChecks.push({ official_url: canon.url });
    if (resolvedUnstopId) dupChecks.push({ unstop_id: resolvedUnstopId });
    if (body.gmail_message_id) dupChecks.push({ gmail_message_id: String(body.gmail_message_id) });

    if (dupChecks.length > 0) {
      const dup = await db
        .collection("unstop_events")
        .findOne({ workspace_id: workspaceId, $or: dupChecks });
      if (dup) {
        return noStoreJson({ error: "This Unstop event is already saved." }, { status: 409 });
      }
    }

    const now = new Date().toISOString();
    const doc = {
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      unstop_id: resolvedUnstopId,
      gmail_message_id: body.gmail_message_id ? String(body.gmail_message_id) : null,
      title,
      organizer: String(body.organizer || "Unstop").trim(),
      logo_url: body.logo_url ? String(body.logo_url).trim() : null,
      category: String(body.category || "Hackathon").trim(),
      mode: ["online", "offline", "hybrid"].includes(body.mode) ? body.mode : "online",
      eligibility: body.eligibility ? String(body.eligibility).trim() : null,
      location: body.location ? String(body.location).trim() : null,
      prize_pool: body.prize_pool ? String(body.prize_pool).trim() : null,
      team_size: body.team_size ? String(body.team_size).trim() : null,
      team_name: body.team_name ? String(body.team_name).trim() : null,
      registration_date: body.registration_date ? String(body.registration_date) : null,
      description: body.description ? String(body.description).trim() : null,
      registration_deadline: body.registration_deadline ? String(body.registration_deadline) : null,
      event_date: body.event_date ? String(body.event_date) : null,
      submission_deadline: body.submission_deadline ? String(body.submission_deadline) : null,
      official_url: canon.url,
      status: ["interested", "registered", "ongoing", "completed", "missed"].includes(body.status)
        ? body.status
        : "interested",
      shared_with_team: typeof body.shared_with_team === "boolean" ? body.shared_with_team : false,
      notes: body.notes ? String(body.notes).trim() : null,
      source_mode:
        body.source_mode === "catalog" || body.source_mode === "extracted" || body.source_mode === "gmail_auto"
          ? body.source_mode
          : "manual",
      created_by: user.id,
      created_at: now,
      updated_at: now,
    };

    await db.collection("unstop_events").insertOne(doc);

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "unstop_event",
      entityId: doc.id,
      action: "unstop_event_saved",
      summary: `Saved Unstop event "${doc.title}"`,
    });

    return noStoreJson({ event: doc });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to save Unstop event" },
      { status: 500 }
    );
  }
}
