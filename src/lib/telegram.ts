import crypto from "crypto";
import { getDb } from "@/lib/mongodb";

interface SendTelegramParams {
  workspaceId: string;
  chatId?: string | null;
  eventType: string;
  idempotencyKey: string;
  title: string;
  message: string;
  competitionId?: string | null;
  roundId?: string | null;
  taskId?: string | null;
  createInApp?: boolean;
}

export async function sendIdempotentTelegramNotification(params: SendTelegramParams): Promise<{
  sent: boolean;
  skipped?: boolean;
  error?: string;
}> {
  const db = await getDb();
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const targetChatId = params.chatId || process.env.TELEGRAM_DEFAULT_CHAT_ID || "";
  const now = new Date().toISOString();

  const existing = await db
    .collection("notification_logs")
    .findOne({ idempotency_key: params.idempotencyKey });

  if (existing) {
    return { sent: false, skipped: true };
  }

  if (params.createInApp !== false) {
    await db.collection("notifications").insertOne({
      id: crypto.randomUUID(),
      workspace_id: params.workspaceId,
      user_id: null,
      competition_id: params.competitionId ?? null,
      round_id: params.roundId ?? null,
      task_id: params.taskId ?? null,
      type: params.eventType,
      title: params.title,
      message: params.message,
      is_read: false,
      created_at: now,
    });
  }

  const baseLog = {
    id: crypto.randomUUID(),
    workspace_id: params.workspaceId,
    competition_id: params.competitionId ?? null,
    round_id: params.roundId ?? null,
    task_id: params.taskId ?? null,
    event_type: params.eventType,
    idempotency_key: params.idempotencyKey,
    channel: "telegram" as const,
    recipient: targetChatId || "unconfigured",
    payload: { title: params.title, message: params.message },
    sent_at: now,
  };

  if (!botToken || !targetChatId) {
    await db.collection("notification_logs").insertOne({
      ...baseLog,
      status: "skipped",
      error_message: "TELEGRAM_BOT_TOKEN or chat_id not configured",
    });
    return { sent: false, error: "Telegram bot token or chat ID is not configured." };
  }

  const text = `*${params.title}*\n\n${params.message}`;

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: targetChatId,
        text,
        parse_mode: "Markdown",
        disable_web_page_preview: true,
      }),
    });

    const json = (await res.json()) as { ok: boolean; description?: string };
    if (!res.ok || !json.ok) {
      const errMsg = json.description || `Telegram API error (${res.status})`;
      await db.collection("notification_logs").insertOne({
        ...baseLog,
        status: "failed",
        error_message: errMsg,
      });
      return { sent: false, error: errMsg };
    }

    await db.collection("notification_logs").insertOne({
      ...baseLog,
      status: "sent",
      error_message: null,
    });

    return { sent: true };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Network error calling Telegram";
    await db.collection("notification_logs").insertOne({
      ...baseLog,
      status: "failed",
      error_message: errMsg,
    });
    return { sent: false, error: errMsg };
  }
}
