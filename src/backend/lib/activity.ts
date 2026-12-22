import crypto from "crypto";
import { getDb } from "@/backend/lib/mongodb";

interface LogActivityInput {
  workspaceId: string;
  userId?: string | null;
  entityType: string;
  entityId?: string | null;
  action: string;
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function logActivity(input: LogActivityInput) {
  try {
    const db = await getDb();
    await db.collection("activity_logs").insertOne({
      id: crypto.randomUUID(),
      workspace_id: input.workspaceId,
      user_id: input.userId ?? null,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      action: input.action,
      summary: input.summary,
      metadata: input.metadata ?? {},
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[activity_logs] Failed to insert:", error);
  }
}
