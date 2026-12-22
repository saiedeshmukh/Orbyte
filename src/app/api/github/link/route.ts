import crypto from "crypto";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { logActivity } from "@/backend/lib/activity";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "");
    const competitionId = String(body.competitionId || "");
    const repo = body.repo;

    if (!workspaceId || !competitionId || !repo?.full_name || !repo?.html_url) {
      return noStoreJson({ error: "workspaceId, competitionId, and repo are required" }, { status: 400 });
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const competition = await db
      .collection("competitions")
      .findOne({ id: competitionId, workspace_id: workspaceId });
    if (!competition) return noStoreJson({ error: "Competition not found" }, { status: 404 });

    const now = new Date().toISOString();
    const id = crypto.randomUUID();

    const doc = {
      id,
      workspace_id: workspaceId,
      competition_id: competitionId,
      linked_by_user_id: user.id,
      repo_full_name: String(repo.full_name),
      repo_name: String(repo.name || repo.full_name),
      description: repo.description ? String(repo.description) : null,
      html_url: String(repo.html_url),
      language: repo.language ? String(repo.language) : null,
      is_private: Boolean(repo.private),
      stargazers_count: Number(repo.stargazers_count) || 0,
      created_at: now,
      updated_at: now,
    };

    try {
      await db.collection("competition_repositories").insertOne(doc);
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) {
        return noStoreJson(
          { error: "This repository is already linked to this competition." },
          { status: 409 }
        );
      }
      throw err;
    }

    if (!competition.github_url) {
      await db
        .collection("competitions")
        .updateOne({ id: competitionId }, { $set: { github_url: doc.html_url, updated_at: now } });
    }

    await logActivity({
      workspaceId,
      userId: user.id,
      entityType: "competition",
      entityId: competitionId,
      action: "github_repo_linked",
      summary: `Linked GitHub repository "${doc.repo_full_name}" to "${competition.name}"`,
    });

    return noStoreJson({ linked: doc });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to link repository" },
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
    const existing = await db.collection("competition_repositories").findOne({ id });
    if (!existing) return noStoreJson({ error: "Not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(existing.workspace_id, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    await db.collection("competition_repositories").deleteOne({ id });

    await logActivity({
      workspaceId: existing.workspace_id,
      userId: user.id,
      entityType: "competition",
      entityId: existing.competition_id,
      action: "github_repo_unlinked",
      summary: `Unlinked GitHub repository "${existing.repo_full_name}"`,
    });

    return noStoreJson({ ok: true });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to unlink repository" },
      { status: 500 }
    );
  }
}
