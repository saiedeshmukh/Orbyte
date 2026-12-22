import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { isWebhookSecretConfigured } from "@/backend/lib/github";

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
    const members = await db
      .collection("workspace_members")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .toArray();

    const userIds = members.map((m) => String(m.user_id));

    const [profiles, ghConnections, syncHistory, importedRepos] = await Promise.all([
      db
        .collection("profiles")
        .find({ id: { $in: userIds } }, { projection: { _id: 0, id: 1, full_name: 1, email: 1 } })
        .toArray(),
      db
        .collection("github_connections")
        .find(
          { user_id: { $in: userIds } },
          {
            projection: {
              _id: 0,
              user_id: 1,
              github_login: 1,
              github_avatar_url: 1,
              github_profile_url: 1,
              status: 1,
            },
          }
        )
        .toArray(),
      db
        .collection("github_sync_history")
        .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
        .sort({ created_at: -1 })
        .limit(5)
        .toArray(),
      db
        .collection("workspace_repositories")
        .find({ workspace_id: workspaceId }, { projection: { _id: 0, repo_full_name: 1 } })
        .toArray(),
    ]);

    const profileMap = new Map(profiles.map((p) => [String(p.id), p]));
    const ghMap = new Map(ghConnections.map((c) => [String(c.user_id), c]));

    const teamConnections = members.map((m) => {
      const uid = String(m.user_id);
      const prof = profileMap.get(uid);
      const gh = ghMap.get(uid);
      return {
        user_id: uid,
        role: m.role,
        full_name: prof?.full_name || prof?.email || "Member",
        connected: Boolean(gh && gh.status === "connected"),
        github_login: gh?.github_login ?? null,
        github_avatar_url: gh?.github_avatar_url ?? null,
        github_profile_url: gh?.github_profile_url ?? null,
      };
    });

    const repoNames = importedRepos.map((r) => String(r.repo_full_name));
    const webhookEvents =
      repoNames.length > 0
        ? await db
            .collection("github_webhook_events")
            .find({ repo_full_name: { $in: repoNames } }, { projection: { _id: 0 } })
            .sort({ created_at: -1 })
            .limit(10)
            .toArray()
        : [];

    return noStoreJson({
      teamConnections,
      syncHistory,
      webhookEvents,
      webhookConfigured: isWebhookSecretConfigured(),
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load team GitHub status" },
      { status: 500 }
    );
  }
}
