import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/backend/lib/mongodb";
import { isWebhookSecretConfigured, verifyGitHubWebhookSignature } from "@/backend/lib/github";
import { logActivity } from "@/backend/lib/activity";

function summarizeWebhookEvent(eventType: string, payload: Record<string, unknown>): string {
  const repo = (payload.repository as { full_name?: string } | undefined)?.full_name || "repository";
  const sender = (payload.sender as { login?: string } | undefined)?.login || "someone";

  if (eventType === "push") {
    const commits = Array.isArray(payload.commits) ? payload.commits.length : 0;
    const ref = String(payload.ref || "").replace("refs/heads/", "");
    return `${sender} pushed ${commits} commit${commits === 1 ? "" : "s"} to ${repo} (${ref})`;
  }
  if (eventType === "pull_request") {
    const action = String(payload.action || "updated");
    const pr = payload.pull_request as { number?: number; title?: string; merged?: boolean } | undefined;
    const label = action === "closed" && pr?.merged ? "merged" : action;
    return `${sender} ${label} PR #${pr?.number ?? ""} in ${repo}: ${pr?.title ?? ""}`.trim();
  }
  if (eventType === "issues") {
    const action = String(payload.action || "updated");
    const issue = payload.issue as { number?: number; title?: string } | undefined;
    return `${sender} ${action} issue #${issue?.number ?? ""} in ${repo}: ${issue?.title ?? ""}`.trim();
  }
  if (eventType === "create" || eventType === "delete") {
    const refType = String(payload.ref_type || "branch");
    const ref = String(payload.ref || "");
    return `${sender} ${eventType === "create" ? "created" : "deleted"} ${refType} "${ref}" in ${repo}`;
  }
  if (eventType === "release") {
    const action = String(payload.action || "published");
    const rel = payload.release as { tag_name?: string } | undefined;
    return `${sender} ${action} release ${rel?.tag_name ?? ""} in ${repo}`.trim();
  }
  return `${sender} triggered ${eventType} on ${repo}`;
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const eventType = request.headers.get("x-github-event") || "unknown";
    const deliveryId = request.headers.get("x-github-delivery") || crypto.randomUUID();
    const signature = request.headers.get("x-hub-signature-256");

    if (isWebhookSecretConfigured() && !verifyGitHubWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }

    if (eventType === "ping") {
      return NextResponse.json({ ok: true, pong: true });
    }

    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const repoFullName =
      (payload.repository as { full_name?: string } | undefined)?.full_name || null;

    const db = await getDb();
    // Deduplicate webhook retries by X-GitHub-Delivery
    const existing = await db.collection("github_webhook_events").findOne({ delivery_id: deliveryId });
    if (existing) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    const now = new Date().toISOString();
    const summary = summarizeWebhookEvent(eventType, payload);
    const senderLogin = (payload.sender as { login?: string } | undefined)?.login ?? null;

    await db.collection("github_webhook_events").insertOne({
      id: crypto.randomUUID(),
      delivery_id: deliveryId,
      event_type: eventType,
      repo_full_name: repoFullName,
      sender_login: senderLogin,
      summary,
      created_at: now,
    });

    if (repoFullName) {
      const [importedMatches, linkedMatches] = await Promise.all([
        db
          .collection("workspace_repositories")
          .find({ repo_full_name: repoFullName })
          .toArray(),
        db
          .collection("competition_repositories")
          .find({ repo_full_name: repoFullName })
          .toArray(),
      ]);

      const workspaceIds = new Set<string>([
        ...importedMatches.map((m) => String(m.workspace_id)),
        ...linkedMatches.map((m) => String(m.workspace_id)),
      ]);

      for (const workspaceId of workspaceIds) {
        await logActivity({
          workspaceId,
          userId: "github-webhook",
          entityType: "workspace",
          entityId: workspaceId,
          action: `github_${eventType}`,
          summary,
        });
      }
    }

    return NextResponse.json({ ok: true, deliveryId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}
