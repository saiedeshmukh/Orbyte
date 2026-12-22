import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import {
  createGitHubIssue,
  createGitHubIssueComment,
  decryptToken,
  hasWriteScope,
} from "@/backend/lib/github";
import { logActivity } from "@/backend/lib/activity";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "");
    const fullName = String(body.fullName || "");
    const action = String(body.action || "");
    const isPrivate = Boolean(body.isPrivate);

    if (!workspaceId || !fullName || !action) {
      return noStoreJson({ error: "workspaceId, fullName, and action are required" }, { status: 400 });
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const conn = await db.collection("github_connections").findOne({ user_id: user.id });
    if (!conn || conn.status !== "connected" || typeof conn.access_token !== "string") {
      return noStoreJson({ error: "GitHub account not connected" }, { status: 401 });
    }

    if (!hasWriteScope(conn.scope, isPrivate)) {
      return noStoreJson(
        { error: "Your current GitHub connection does not have write scope for this repository." },
        { status: 403 }
      );
    }

    const token = decryptToken(conn.access_token);

    if (action === "create_issue") {
      const title = String(body.title || "").trim();
      const issueBody = String(body.body || "").trim();
      if (!title) return noStoreJson({ error: "Issue title is required" }, { status: 400 });

      const res = await createGitHubIssue(token, fullName, { title, body: issueBody || undefined });
      if (!res.ok || !res.data) {
        return noStoreJson({ error: res.error ?? "Failed to create issue" }, { status: res.status || 500 });
      }

      await logActivity({
        workspaceId,
        userId: user.id,
        entityType: "workspace",
        entityId: workspaceId,
        action: "github_issue_created",
        summary: `Created GitHub issue #${res.data.number} on "${fullName}"`,
      });

      return noStoreJson({ ok: true, issue: res.data });
    }

    if (action === "add_comment") {
      const issueNumber = Number(body.issueNumber);
      const commentBody = String(body.body || "").trim();
      if (!issueNumber || !commentBody) {
        return noStoreJson({ error: "issueNumber and body are required" }, { status: 400 });
      }

      const res = await createGitHubIssueComment(token, fullName, issueNumber, commentBody);
      if (!res.ok || !res.data) {
        return noStoreJson({ error: res.error ?? "Failed to post comment" }, { status: res.status || 500 });
      }

      await logActivity({
        workspaceId,
        userId: user.id,
        entityType: "workspace",
        entityId: workspaceId,
        action: "github_comment_added",
        summary: `Commented on #${issueNumber} in "${fullName}"`,
      });

      return noStoreJson({ ok: true, comment: res.data });
    }

    return noStoreJson({ error: "Unsupported GitHub action" }, { status: 400 });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "GitHub write action failed" },
      { status: 500 }
    );
  }
}
