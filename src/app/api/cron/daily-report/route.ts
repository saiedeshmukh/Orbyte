import { NextResponse, connection } from "next/server";
import { getDb } from "@/lib/mongodb";
import { computeSmartPriorities } from "@/lib/priority-engine";
import { sendIdempotentTelegramNotification } from "@/lib/telegram";
import { daysUntil } from "@/lib/utils";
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
    const [cList, rList, tList] = await Promise.all([
      db.collection("competitions").find({ workspace_id: ws.id }).toArray() as unknown as Promise<Competition[]>,
      db.collection("rounds").find({ workspace_id: ws.id }).toArray() as unknown as Promise<Round[]>,
      db.collection("tasks").find({ workspace_id: ws.id }).toArray() as unknown as Promise<Task[]>,
    ]);

    const activeCount = cList.filter((c) => ["registered", "active"].includes(c.status)).length;
    const upcomingDeadlinesCount = cList.filter((c) => {
      const d1 = daysUntil(c.registration_date);
      const d2 = daysUntil(c.submission_deadline);
      return (d1 !== null && d1 >= 0 && d1 <= 7) || (d2 !== null && d2 >= 0 && d2 <= 7);
    }).length;
    const overdueTasksCount = tList.filter((t) => {
      if (t.status === "completed") return false;
      const d = daysUntil(t.due_date);
      return d !== null && d < 0;
    }).length;
    const resultsPendingCount = cList.filter((c) => c.status === "results_pending").length;

    const priorities = computeSmartPriorities({
      competitions: cList,
      rounds: rList,
      tasks: tList,
    }).slice(0, 3);

    const priorityLines =
      priorities.length > 0
        ? priorities.map((p, idx) => `${idx + 1}. ${p.title}`).join("\n")
        : "No urgent priorities for today.";

    const message = [
      `Good morning, ${ws.name}!`,
      "",
      `Active competitions: ${activeCount}`,
      `Upcoming deadlines (7d): ${upcomingDeadlinesCount}`,
      `Overdue tasks: ${overdueTasksCount}`,
      `Results pending: ${resultsPendingCount}`,
      "",
      "Today's priorities:",
      priorityLines,
    ].join("\n");

    const res = await sendIdempotentTelegramNotification({
      workspaceId: ws.id,
      chatId: ws.telegram_chat_id,
      eventType: "daily_report",
      idempotencyKey: `daily:${ws.id}:${todayKey}`,
      title: "ORBYTE — DAILY BRIEFING",
      message,
    });

    if (res.sent) sentCount++;
  }

  return NextResponse.json({ ok: true, sentCount });
}
