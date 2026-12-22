import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { decryptToken, fetchGitHubRepos } from "@/backend/lib/github";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const workspaceId = String(body.workspaceId || "");
    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const conn = await db.collection("github_connections").findOne({ user_id: user.id });
    if (!conn || conn.status !== "connected" || typeof conn.access_token !== "string") {
      return noStoreJson({ error: "GitHub account not connected" }, { status: 400 });
    }

    const now = new Date().toISOString();
    const token = decryptToken(conn.access_token);
    const reposRes = await fetchGitHubRepos(token, 1, 100);

    if (!reposRes.ok || !reposRes.data) {
      await db.collection("github_connections").updateOne(
        { user_id: user.id },
        {
          $set: {
            status: reposRes.status === 401 ? "revoked" : conn.status,
            last_sync_error: reposRes.error ?? "Sync failed",
            updated_at: now,
          },
        }
      );
      await db.collection("github_sync_history").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        user_id: user.id,
        status: "error",
        synced_count: 0,
        error: reposRes.error ?? "Sync failed",
        created_at: now,
      });
      return noStoreJson({ error: reposRes.error ?? "Sync failed" }, { status: reposRes.status || 500 });
    }

    const repoMap = new Map(reposRes.data.map((r) => [r.full_name, r]));
    const imported = await db
      .collection("workspace_repositories")
      .find({ workspace_id: workspaceId })
      .toArray();

    let syncedCount = 0;
    for (const item of imported) {
      const fresh = repoMap.get(String(item.repo_full_name));
      if (!fresh) continue;
      await db.collection("workspace_repositories").updateOne(
        { id: item.id },
        {
          $set: {
            description: fresh.description ?? null,
            language: fresh.language ?? null,
            is_private: Boolean(fresh.private),
            stargazers_count: Number(fresh.stargazers_count) || 0,
            forks_count: Number(fresh.forks_count) || 0,
            open_issues_count: Number(fresh.open_issues_count) || 0,
            default_branch: fresh.default_branch ?? "main",
            pushed_at: fresh.pushed_at ?? null,
            updated_at: now,
          },
        }
      );
      syncedCount += 1;
    }

    await db.collection("github_connections").updateOne(
      { user_id: user.id },
      {
        $set: {
          last_sync_at: now,
          last_sync_error: null,
          updated_at: now,
        },
      }
    );

    await db.collection("github_sync_history").insertOne({
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      user_id: user.id,
      status: "success",
      synced_count: syncedCount,
      error: null,
      created_at: now,
    });

    return noStoreJson({ ok: true, syncedCount, lastSyncAt: now });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to sync GitHub repositories" },
      { status: 500 }
    );
  }
}
