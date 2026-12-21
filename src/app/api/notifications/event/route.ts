import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, requireWorkspaceMembership } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { sendIdempotentTelegramNotification } from "@/lib/telegram";

const eventSchema = z.object({
  workspaceId: z.string().min(1),
  eventType: z.string().min(1),
  title: z.string().min(1),
  message: z.string().min(1),
  competitionId: z.string().optional(),
  roundId: z.string().optional(),
  taskId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const parsed = eventSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });

    const membership = await requireWorkspaceMembership(parsed.data.workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const ws = await db.collection("workspaces").findOne({ id: parsed.data.workspaceId });

    const idempotencyKey = `evt:${parsed.data.eventType}:${parsed.data.taskId || parsed.data.roundId || parsed.data.competitionId || Date.now()}:${Date.now()}`;

    if (!ws?.telegram_enabled) {
      await db.collection("notifications").insertOne({
        id: crypto.randomUUID(),
        workspace_id: parsed.data.workspaceId,
        user_id: null,
        competition_id: parsed.data.competitionId ?? null,
        round_id: parsed.data.roundId ?? null,
        task_id: parsed.data.taskId ?? null,
        type: parsed.data.eventType,
        title: parsed.data.title,
        message: parsed.data.message,
        is_read: false,
        created_at: new Date().toISOString(),
      });
      return NextResponse.json({ sent: false, inAppOnly: true });
    }

    const result = await sendIdempotentTelegramNotification({
      workspaceId: parsed.data.workspaceId,
      chatId: ws.telegram_chat_id,
      eventType: parsed.data.eventType,
      idempotencyKey,
      title: parsed.data.title,
      message: parsed.data.message,
      competitionId: parsed.data.competitionId,
      roundId: parsed.data.roundId,
      taskId: parsed.data.taskId,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send event" },
      { status: 500 }
    );
  }
}
