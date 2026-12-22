import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";
import { isValidUnstopUrl } from "@/backend/lib/unstop";
import type { CalendarCategory } from "@/types/database";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "");
    const title = String(body.title || "").trim();
    const organizer = String(body.organizer || "Unstop").trim();
    const description = body.description ? String(body.description).trim() : null;
    const sourceUrl = body.source_url ? String(body.source_url).trim() : null;
    const sharedWithTeam = Boolean(body.shared_with_team);
    const createCompetition = body.create_competition !== false;
    const reminderDays: number[] = Array.isArray(body.reminder_days)
      ? body.reminder_days.map(Number).filter((n: number) => Number.isFinite(n))
      : [7, 3, 1, 0];

    if (!workspaceId || !title) {
      return noStoreJson({ error: "workspaceId and title are required" }, { status: 400 });
    }
    if (sourceUrl && !isValidUnstopUrl(sourceUrl)) {
      return noStoreJson({ error: "Invalid Unstop URL" }, { status: 400 });
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const now = new Date().toISOString();

    let competitionId: string | null = null;
    if (createCompetition) {
      const existingComp = sourceUrl
        ? await db.collection("competitions").findOne({
            workspace_id: workspaceId,
            registration_url: sourceUrl,
          })
        : null;

      if (existingComp) {
        competitionId = String(existingComp.id);
      } else {
        competitionId = crypto.randomUUID();
        await db.collection("competitions").insertOne({
          id: competitionId,
          workspace_id: workspaceId,
          name: title,
          organizer,
          platform: "Unstop",
          registration_url: sourceUrl,
          official_url: sourceUrl,
          description,
          category: "Hackathon",
          registration_date: body.registration_deadline
            ? new Date(`${body.registration_deadline}T12:00:00Z`).toISOString()
            : null,
          submission_deadline: body.submission_deadline
            ? new Date(`${body.submission_deadline}T12:00:00Z`).toISOString()
            : null,
          result_announcement_date: null,
          current_round_number: 1,
          status: "registered",
          project_name: null,
          github_url: null,
          deployment_url: null,
          submission_url: null,
          notes: "Imported from Unstop",
          created_by: user.id,
          created_at: now,
          updated_at: now,
        });
      }
    }

    const candidateEvents: {
      title: string;
      category: CalendarCategory;
      dateStr: string | null;
    }[] = [
      {
        title: `${title} — Event Date`,
        category: "other",
        dateStr: body.event_date ? String(body.event_date) : null,
      },
      {
        title: `${title} — Registration Deadline`,
        category: "registration_deadline",
        dateStr: body.registration_deadline ? String(body.registration_deadline) : null,
      },
      {
        title: `${title} — Submission Deadline`,
        category: "submission_deadline",
        dateStr: body.submission_deadline ? String(body.submission_deadline) : null,
      },
    ];

    if (Array.isArray(body.round_dates)) {
      for (const r of body.round_dates) {
        if (r?.name && r?.date) {
          candidateEvents.push({
            title: `${title} — ${String(r.name).trim()}`,
            category: "round_date",
            dateStr: String(r.date),
          });
        }
      }
    }

    let createdEvents = 0;
    let skippedDuplicates = 0;

    for (const item of candidateEvents) {
      if (!item.dateStr) continue;
      const startAt = new Date(`${item.dateStr}T12:00:00Z`).toISOString();

      const dup = await db.collection("calendar_events").findOne({
        workspace_id: workspaceId,
        title: item.title,
        start_at: startAt,
        category: item.category,
      });

      if (dup) {
        skippedDuplicates += 1;
        continue;
      }

      await db.collection("calendar_events").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: competitionId,
        round_id: null,
        task_id: null,
        title: item.title,
        description,
        category: item.category,
        start_at: startAt,
        end_at: null,
        all_day: true,
        location_or_url: sourceUrl,
        source: body.source || "unstop",
        source_url: sourceUrl,
        shared_with_team: sharedWithTeam,
        reminder_days: reminderDays,
        status: "active",
        created_by: user.id,
        created_at: now,
        updated_at: now,
      });
      createdEvents += 1;
    }

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "calendar",
      entityId: competitionId || workspaceId,
      action: "unstop_event_imported",
      summary: `Imported Unstop event "${title}" (${createdEvents} calendar ${createdEvents === 1 ? "entry" : "entries"})`,
    });

    return noStoreJson({ ok: true, competitionId, createdEvents, skippedDuplicates });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to import Unstop event" },
      { status: 500 }
    );
  }
}
