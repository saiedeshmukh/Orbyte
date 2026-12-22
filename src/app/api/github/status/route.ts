import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { isGitHubConfigured } from "@/backend/lib/github";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");

    const db = await getDb();
    let workspaceEnabled = true;
    let canManageWorkspace = false;

    if (workspaceId) {
      const membership = await requireWorkspaceMembership(workspaceId, user.id);
      if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

      const ws = await db.collection("workspaces").findOne({ id: workspaceId });
      if (!ws) return noStoreJson({ error: "Workspace not found" }, { status: 404 });

      canManageWorkspace =
        ws.type === "personal" || ["admin", "owner"].includes(String(membership.role));
      // Personal workspaces are enabled by default unless explicitly disabled;
      // Team workspaces require explicit admin enablement (github_enabled === true).
      workspaceEnabled =
        ws.type === "personal" ? ws.github_enabled !== false : ws.github_enabled === true;
    }

    const conn = await db.collection("github_connections").findOne(
      { user_id: user.id },
      { projection: { _id: 0, access_token: 0 } }
    );

    return noStoreJson({
      configured: isGitHubConfigured(),
      workspaceEnabled,
      canManageWorkspace,
      connected: Boolean(conn && conn.status === "connected"),
      connection: conn ?? null,
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load GitHub status" },
      { status: 500 }
    );
  }
}
