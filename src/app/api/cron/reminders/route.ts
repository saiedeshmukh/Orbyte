import { NextResponse, connection } from "next/server";
import { getDb } from "@/lib/mongodb";
import { sendIdempotentTelegramNotification } from "@/lib/telegram";
import { daysUntil, formatDate } from "@/lib/utils";
import type { Competition, Round, Task, Workspace } from "@/types/database";

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  await connection();
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await getDb();
  const todayKey = new Date().toISOString().slice(0, 10);
  const workspaces = (await db
    .collection("workspaces")
    .find({ telegram_enabled: true })
    .toArray()) as unknown as Workspace[];

  let sentCount = 0;

  for (const ws of workspaces) {
    const prefs = ws.notification_preferences;
    const enabledDays = new Set<number>();
    if (prefs?.deadline_7d !== false) enabledDays.add(7);
    if (prefs?.deadline_3d !== false) enabledDays.add(3);
    if (prefs?.deadline_1d !== false) enabledDays.add(1);
    if (prefs?.deadline_0d !== false) enabledDays.add(0);

    const [competitions, rounds, tasks] = await Promise.all([
      db.collection("competitions").find({ workspace_id: ws.id }).toArray() as unknown as Promise<Competition[]>,
      db.collection("rounds").find({ workspace_id: ws.id }).toArray() as unknown as Promise<Round[]>,
      db.collection("tasks").find({ workspace_id: ws.id, status: { $ne: "completed" } }).toArray() as unknown as Promise<Task[]>,
    ]);

    for (const c of competitions) {
      if (["completed", "rejected"].includes(c.status)) continue;

      const regDays = daysUntil(c.registration_date);
      if (regDays !== null && enabledDays.has(regDays)) {
        const res = await sendIdempotentTelegramNotification({
          workspaceId: ws.id,
          chatId: ws.telegram_chat_id,
          eventType: `reg_reminder_${regDays}d`,
          idempotencyKey: `reg:${c.id}:${regDays}d:${todayKey}`,
          competitionId: c.id,
          title: `Registration ${regDays === 0 ? "Deadline Today" : `in ${regDays} day(s)`}`,
          message: `Competition: *${c.name}*\nDate: ${formatDate(c.registration_date)}`,
        });
        if (res.sent) sentCount++;
      }

      const subDays = daysUntil(c.submission_deadline);
      if (subDays !== null && enabledDays.has(subDays)) {
        const res = await sendIdempotentTelegramNotification({
          workspaceId: ws.id,
          chatId: ws.telegram_chat_id,
          eventType: `sub_reminder_${subDays}d`,
          idempotencyKey: `sub:${c.id}:${subDays}d:${todayKey}`,
          competitionId: c.id,
          title: `Submission ${subDays === 0 ? "Deadline Today" : `in ${subDays} day(s)`}`,
          message: `Competition: *${c.name}*\nDeadline: ${formatDate(c.submission_deadline)}`,
        });
        if (res.sent) sentCount++;
      }
    }

    if (prefs?.round_updates !== false) {
      for (const r of rounds) {
        if (!["upcoming", "in_progress"].includes(r.status)) continue;
        const rDays = daysUntil(r.deadline);
        if (rDays !== null && enabledDays.has(rDays)) {
          const res = await sendIdempotentTelegramNotification({
            workspaceId: ws.id,
            chatId: ws.telegram_chat_id,
            eventType: `round_reminder_${rDays}d`,
            idempotencyKey: `round:${r.id}:${rDays}d:${todayKey}`,
            competitionId: r.competition_id,
            roundId: r.id,
            title: `Round ${r.round_number} ${rDays === 0 ? "Due Today" : `Due in ${rDays}d`}`,
            message: `Round: *${r.name}*\nDeadline: ${formatDate(r.deadline)}`,
          });
          if (res.sent) sentCount++;
        }
      }
    }

    if (prefs?.overdue_tasks !== false) {
      for (const t of tasks) {
        const tDays = daysUntil(t.due_date);
        if (tDays !== null && tDays < 0) {
          const res = await sendIdempotentTelegramNotification({
            workspaceId: ws.id,
            chatId: ws.telegram_chat_id,
            eventType: "task_overdue",
            idempotencyKey: `overdue:${t.id}:${todayKey}`,
            competitionId: t.competition_id,
            taskId: t.id,
            title: "Overdue Task Alert",
            message: `Task: *${t.title}* is ${Math.abs(tDays)} day(s) overdue.`,
          });
          if (res.sent) sentCount++;
        }
      }
    }
  }

  return NextResponse.json({ ok: true, sentCount });
}
