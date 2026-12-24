import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";

export function hashSyncToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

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
    const tokenDoc = await db.collection("unstop_sync_tokens").findOne(
      { user_id: user.id, workspace_id: workspaceId },
      { projection: { _id: 0, token_hash: 0 } }
    );

    return noStoreJson({ token: tokenDoc ?? null });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load sync token" },
      { status: 500 }
    );
  }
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

    const rawToken = `orb_unstop_${crypto.randomBytes(24).toString("hex")}`;
    const tokenHash = hashSyncToken(rawToken);
    const now = new Date().toISOString();

    const db = await getDb();
    await db.collection("unstop_sync_tokens").updateOne(
      { user_id: user.id, workspace_id: workspaceId },
      {
        $set: {
          id: crypto.randomUUID(),
          user_id: user.id,
          workspace_id: workspaceId,
          token_hash: tokenHash,
          token_prefix: rawToken.slice(0, 18) + "...",
          created_at: now,
          last_used_at: null,
        },
      },
      { upsert: true }
    );

    return noStoreJson({
      rawToken,
      token: {
        user_id: user.id,
        workspace_id: workspaceId,
        token_prefix: rawToken.slice(0, 18) + "...",
        created_at: now,
        last_used_at: null,
      },
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to generate sync token" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const db = await getDb();
    await db
      .collection("unstop_sync_tokens")
      .deleteOne({ user_id: user.id, workspace_id: workspaceId });

    return noStoreJson({ ok: true });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to revoke sync token" },
      { status: 500 }
    );
  }
}
