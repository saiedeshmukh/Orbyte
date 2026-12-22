import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { decryptToken, fetchGitHubRepoActivity } from "@/backend/lib/github";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    const competitionId = searchParams.get("competitionId");
    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const query: Record<string, unknown> = { workspace_id: workspaceId };
    if (competitionId) query.competition_id = competitionId;

    const linked = await db
      .collection("competition_repositories")
      .find(query, { projection: { _id: 0 } })
      .sort({ updated_at: -1 })
      .toArray();

    const conn = await db.collection("github_connections").findOne({ user_id: user.id });
    const token =
      conn && conn.status === "connected" && typeof conn.access_token === "string"
        ? decryptToken(conn.access_token)
        : null;

    if (!token || linked.length === 0) {
      return noStoreJson({
        connected: Boolean(token),
        linked: linked.map((r) => ({ ...r, commits: [], issues: [] })),
      });
    }

    const enriched = await Promise.all(
      linked.slice(0, 6).map(async (repo) => {
        const act = await fetchGitHubRepoActivity(token, String(repo.repo_full_name));
        return {
          ...repo,
          commits: act.commits,
          issues: act.issues,
          rateLimited: act.rateLimited ?? false,
        };
      })
    );

    return noStoreJson({ connected: true, linked: enriched });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load linked repositories" },
      { status: 500 }
    );
  }
}
