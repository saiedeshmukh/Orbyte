import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";
import type { GitHubRepoSummary } from "@/backend/lib/github";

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
    const all = await db
      .collection("workspace_repositories")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ updated_at: -1 })
      .toArray();

    // Enforce private repository isolation: private repos are only visible to the owner
    // unless explicitly shared with the team.
    const visible = all.filter(
      (r) => !r.is_private || r.imported_by_user_id === user.id || r.shared_with_team === true
    );

    return noStoreJson({ repositories: visible });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load imported repositories" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "");
    const repos: GitHubRepoSummary[] = Array.isArray(body.repos)
      ? body.repos
      : body.repo
        ? [body.repo]
        : [];
    const sharedWithTeam = Boolean(body.sharedWithTeam);

    if (!workspaceId || repos.length === 0) {
      return noStoreJson({ error: "workspaceId and at least one repo are required" }, { status: 400 });
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const now = new Date().toISOString();
    let importedCount = 0;
    let updatedCount = 0;

    for (const repo of repos) {
      if (!repo?.full_name || !repo?.html_url) continue;
      const existing = await db.collection("workspace_repositories").findOne({
        workspace_id: workspaceId,
        repo_full_name: String(repo.full_name),
      });

      const fields = {
        repo_name: String(repo.name || repo.full_name),
        owner_login: repo.owner?.login ? String(repo.owner.login) : String(repo.full_name).split("/")[0],
        description: repo.description ? String(repo.description) : null,
        html_url: String(repo.html_url),
        language: repo.language ? String(repo.language) : null,
        is_private: Boolean(repo.private),
        stargazers_count: Number(repo.stargazers_count) || 0,
        forks_count: Number(repo.forks_count) || 0,
        open_issues_count: Number(repo.open_issues_count) || 0,
        default_branch: repo.default_branch ? String(repo.default_branch) : "main",
        pushed_at: repo.pushed_at ?? null,
        updated_at: now,
      };

      if (existing) {
        await db.collection("workspace_repositories").updateOne(
          { id: existing.id },
          { $set: fields }
        );
        updatedCount += 1;
      } else {
        await db.collection("workspace_repositories").insertOne({
          id: crypto.randomUUID(),
          workspace_id: workspaceId,
          imported_by_user_id: user.id,
          repo_full_name: String(repo.full_name),
          shared_with_team: repo.private ? sharedWithTeam : true,
          created_at: now,
          ...fields,
        });
        importedCount += 1;
      }
    }

    if (importedCount > 0) {
      await logActivity({
        workspaceId,
        userId: user.id,
        entityType: "workspace",
        entityId: workspaceId,
        action: "github_repos_imported",
        summary: `Imported ${importedCount} GitHub ${importedCount === 1 ? "repository" : "repositories"}`,
      });
    }

    return noStoreJson({ ok: true, importedCount, updatedCount });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to import repositories" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const id = String(body.id || "");
    if (!id) return noStoreJson({ error: "id required" }, { status: 400 });

    const db = await getDb();
    const existing = await db.collection("workspace_repositories").findOne({ id });
    if (!existing) return noStoreJson({ error: "Repository not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    if (existing.imported_by_user_id !== user.id && membership.role !== "admin") {
      return noStoreJson({ error: "Only the importer or workspace admin can change sharing" }, { status: 403 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.shared_with_team === "boolean") {
      updates.shared_with_team = body.shared_with_team;
    }
    if (typeof body.is_pinned === "boolean") {
      updates.is_pinned = body.is_pinned;
    }

    await db.collection("workspace_repositories").updateOne({ id }, { $set: updates });

    return noStoreJson({ ok: true });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to update repository" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return noStoreJson({ error: "id required" }, { status: 400 });

    const db = await getDb();
    const existing = await db.collection("workspace_repositories").findOne({ id });
    if (!existing) return noStoreJson({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    await db.collection("workspace_repositories").deleteOne({ id });

    await logActivity({
      workspaceId: existing.workspace_id,
      userId: user.id,
      entityType: "workspace",
      entityId: existing.workspace_id,
      action: "github_repo_removed",
      summary: `Removed imported repository "${existing.repo_full_name}" from Orbyte`,
    });

    return noStoreJson({ ok: true });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to remove repository" },
      { status: 500 }
    );
  }
}
