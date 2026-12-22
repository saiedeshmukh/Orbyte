import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { decryptToken, fetchGitHubRepoDetail, hasWriteScope } from "@/backend/lib/github";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const fullName = searchParams.get("fullName");
    const workspaceId = searchParams.get("workspaceId");
    if (!fullName || !fullName.includes("/")) {
      return noStoreJson({ error: "Valid fullName (owner/repo) is required" }, { status: 400 });
    }

    if (workspaceId) {
      const membership = await requireWorkspaceMembership(workspaceId, user.id);
      if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });
    }

    const db = await getDb();
    const conn = await db.collection("github_connections").findOne({ user_id: user.id });
    if (!conn || conn.status !== "connected" || typeof conn.access_token !== "string") {
      return noStoreJson({ error: "Connect your GitHub account to view repository details." }, { status: 401 });
    }

    const token = decryptToken(conn.access_token);
    const res = await fetchGitHubRepoDetail(token, fullName);
    if (!res.ok || !res.detail) {
      return noStoreJson({ error: res.error ?? "Failed to load repository details" }, { status: res.status || 500 });
    }

    const webhookEvents = await db
      .collection("github_webhook_events")
      .find({ repo_full_name: fullName }, { projection: { _id: 0 } })
      .sort({ created_at: -1 })
      .limit(15)
      .toArray();

    return noStoreJson({
      detail: res.detail,
      canWrite: hasWriteScope(conn.scope, Boolean(res.detail.repo.private)),
      webhookEvents,
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load repository dashboard" },
      { status: 500 }
    );
  }
}
