import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, requireWorkspaceMembership } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { sendIdempotentTelegramNotification } from "@/lib/telegram";

const testSchema = z.object({
  workspaceId: z.string().min(1),
  chatId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const parsed = testSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

    const membership = await requireWorkspaceMembership(parsed.data.workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const ws = await db.collection("workspaces").findOne({ id: parsed.data.workspaceId });
    if (!ws) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });

    const targetChatId = parsed.data.chatId?.trim() || ws.telegram_chat_id;
    const result = await sendIdempotentTelegramNotification({
      workspaceId: ws.id,
      chatId: targetChatId,
      eventType: "test_notification",
      idempotencyKey: `test:${ws.id}:${Date.now()}`,
      title: "ORBYTE — Test Notification",
      message: `Telegram alerts are connected for *${ws.name}*! Triggered by ${user.email}.`,
      createInApp: false,
    });

    if (!result.sent) {
      return NextResponse.json(
        { ok: false, error: result.error || "Failed to send Telegram message" },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
