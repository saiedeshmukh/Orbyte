"use client";

import * as React from "react";
import {
  GitBranch,
  GitCommit,
  GitPullRequest,
  AlertCircle,
  Users,
  Star,
  GitFork,
  ExternalLink,
  Plus,
  Send,
  Activity,
  ShieldCheck,
  Loader2,
  Lock,
  Globe,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { SkeletonBlock } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, cn } from "@/shared/lib/utils";
import type { GitHubRepoDetail } from "@/backend/lib/github";

interface WebhookEventRow {
  id: string;
  event_type: string;
  sender_login?: string | null;
  summary: string;
  created_at: string;
}

export function RepoDashboardDialog({
  open,
  onOpenChange,
  fullName,
  workspaceId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fullName: string | null;
  workspaceId: string | null;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<GitHubRepoDetail | null>(null);
  const [canWrite, setCanWrite] = React.useState(false);
  const [webhookEvents, setWebhookEvents] = React.useState<WebhookEventRow[]>([]);
  const [tab, setTab] = React.useState<
    "overview" | "commits" | "prs" | "issues" | "branches" | "contributors"
  >("overview");

  // Optional write actions (permission-gated + confirmation)
  const [newIssueOpen, setNewIssueOpen] = React.useState(false);
  const [issueTitle, setIssueTitle] = React.useState("");
  const [issueBody, setIssueBody] = React.useState("");
  const [confirmIssue, setConfirmIssue] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const [commentTarget, setCommentTarget] = React.useState<number | null>(null);
  const [commentText, setCommentText] = React.useState("");

  const loadDetail = React.useCallback(async () => {
    if (!open || !fullName || !workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/github/repo-detail?fullName=${encodeURIComponent(fullName)}&workspaceId=${workspaceId}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to load repository dashboard");
        setDetail(null);
      } else {
        setDetail(data.detail);
        setCanWrite(Boolean(data.canWrite));
        setWebhookEvents(data.webhookEvents ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load repository details");
    } finally {
      setLoading(false);
    }
  }, [open, fullName, workspaceId]);

  React.useEffect(() => {
    loadDetail();
    setNewIssueOpen(false);
    setConfirmIssue(false);
    setCommentTarget(null);
  }, [loadDetail]);

  const handleCreateIssue = async () => {
    if (!fullName || !workspaceId || !issueTitle.trim() || !detail) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/github/repo-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          fullName,
          action: "create_issue",
          isPrivate: detail.repo.private,
          title: issueTitle.trim(),
          body: issueBody.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to create issue", description: data.error, variant: "error" });
      } else {
        toast({
          title: `Issue #${data.issue.number} created on GitHub`,
          description: data.issue.title,
          variant: "success",
        });
        setIssueTitle("");
        setIssueBody("");
        setConfirmIssue(false);
        setNewIssueOpen(false);
        loadDetail();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddComment = async (issueNumber: number) => {
    if (!fullName || !workspaceId || !commentText.trim() || !detail) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/github/repo-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          fullName,
          action: "add_comment",
          isPrivate: detail.repo.private,
          issueNumber,
          body: commentText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Failed to post comment", description: data.error, variant: "error" });
      } else {
        toast({ title: `Comment posted to #${issueNumber}`, variant: "success" });
        setCommentText("");
        setCommentTarget(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={fullName || "Repository Dashboard"}
      description="Live repository commits, pull requests, issues, branches, contributors, and webhook activity."
      maxWidth="max-w-4xl"
    >
      {loading ? (
        <div className="space-y-4">
          <SkeletonBlock className="h-20 w-full" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <SkeletonBlock key={i} className="h-16" />
            ))}
          </div>
          <SkeletonBlock className="h-56 w-full" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
          {error}
        </div>
      ) : detail ? (
        <div className="space-y-5">
          {/* Repo Summary Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {detail.repo.private ? (
                    <><Lock className="h-3 w-3 mr-1" /> Private</>
                  ) : (
                    <><Globe className="h-3 w-3 mr-1" /> Public</>
                  )}
                </Badge>
                {detail.repo.language && <Badge variant="accent">{detail.repo.language}</Badge>}
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <Star className="h-3 w-3 text-amber-400" />
                  {detail.repo.stargazers_count}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <GitFork className="h-3 w-3" />
                  {detail.repo.forks_count ?? 0}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
                  <GitBranch className="h-3 w-3" />
                  {detail.repo.default_branch || "main"}
                </span>
              </div>
              {detail.repo.description && (
                <p className="text-xs text-[var(--text-secondary)]">{detail.repo.description}</p>
              )}
            </div>
            <a
              href={detail.repo.html_url}
              target="_blank"
              rel="noreferrer"
              className="shrink-0"
            >
              <Button size="sm" variant="outline">
                <ExternalLink className="h-3.5 w-3.5" />
                Open on GitHub
              </Button>
            </a>
          </div>

          {/* Mini Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <span className="text-[var(--text-muted)]">Recent Commits</span>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.commits.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <span className="text-[var(--text-muted)]">Pull Requests</span>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.pullRequests.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <span className="text-[var(--text-muted)]">Issues</span>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.issues.length}</p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <span className="text-[var(--text-muted)]">Contributors</span>
              <p className="mt-1 text-lg font-bold text-[var(--text-primary)]">{detail.contributors.length}</p>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "overview", label: "Overview", icon: Activity },
                  { id: "commits", label: "Commits", icon: GitCommit },
                  { id: "prs", label: "Pull Requests", icon: GitPullRequest },
                  { id: "issues", label: "Issues", icon: AlertCircle },
                  { id: "branches", label: "Branches", icon: GitBranch },
                  { id: "contributors", label: "Contributors", icon: Users },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      tab === t.id
                        ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {canWrite && tab === "issues" && (
              <Button size="sm" variant="outline" onClick={() => setNewIssueOpen((v) => !v)}>
                <Plus className="h-3.5 w-3.5" />
                New GitHub Issue
              </Button>
            )}
          </div>

          {/* Optional Write Form with Confirmation */}
          {newIssueOpen && canWrite && (
            <div className="rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/40 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                Create Issue on GitHub ({fullName})
              </div>
              <Input
                placeholder="Issue title..."
                value={issueTitle}
                onChange={(e) => setIssueTitle(e.target.value)}
              />
              <Textarea
                placeholder="Optional description..."
                value={issueBody}
                onChange={(e) => setIssueBody(e.target.value)}
              />
              {!confirmIssue ? (
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => setNewIssueOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    disabled={!issueTitle.trim()}
                    onClick={() => setConfirmIssue(true)}
                  >
                    Review & Confirm
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
                  <span className="text-amber-300">
                    Confirm creating issue &ldquo;{issueTitle.trim()}&rdquo; on GitHub?
                  </span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setConfirmIssue(false)}>
                      Back
                    </Button>
                    <Button size="sm" disabled={submitting} onClick={handleCreateIssue}>
                      {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Post Issue
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab Content */}
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {tab === "overview" && (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--text-primary)]">Repository Summary</p>
                  <p className="text-[var(--text-secondary)]">
                    {detail.repo.description || "No description provided on GitHub."}
                  </p>
                </div>
                {webhookEvents.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Recent Webhook Activity
                    </p>
                    {webhookEvents.slice(0, 5).map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                      >
                        <span className="text-[var(--text-primary)]">{ev.summary}</span>
                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                          {formatDateTime(ev.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "commits" &&
              (detail.commits.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">No commits found.</p>
              ) : (
                detail.commits.map((c) => (
                  <a
                    key={c.sha}
                    href={c.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs hover:border-[var(--accent-border)] transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <GitCommit className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                      <span className="font-mono text-[11px] text-[var(--accent)] shrink-0">{c.sha}</span>
                      <span className="truncate font-medium text-[var(--text-primary)]">{c.message}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                      {c.author}
                    </span>
                  </a>
                ))
              ))}

            {tab === "issues" &&
              (detail.issues.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">No issues found.</p>
              ) : (
                detail.issues.map((i) => (
                  <div
                    key={i.number}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={i.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)] truncate"
                      >
                        #{i.number} {i.title}
                      </a>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={i.state === "open" ? "accent" : "outline"}>{i.state}</Badge>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() =>
                              setCommentTarget(commentTarget === i.number ? null : i.number)
                            }
                            className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            Comment
                          </button>
                        )}
                      </div>
                    </div>
                    {commentTarget === i.number && (
                      <div className="flex gap-2 pt-1">
                        <Input
                          placeholder={`Reply to #${i.number} on GitHub...`}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                        />
                        <Button
                          size="sm"
                          disabled={submitting || !commentText.trim()}
                          onClick={() => handleAddComment(i.number)}
                        >
                          <Send className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              ))}

            {tab === "prs" &&
              (detail.pullRequests.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">No pull requests found.</p>
              ) : (
                detail.pullRequests.map((pr) => (
                  <a
                    key={pr.number}
                    href={pr.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs hover:border-[var(--accent-border)] transition-colors"
                  >
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      #{pr.number} {pr.title}
                    </span>
                    <Badge variant={pr.state === "open" ? "accent" : "outline"}>{pr.state}</Badge>
                  </a>
                ))
              ))}

            {tab === "branches" &&
              (detail.branches.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">No branches found.</p>
              ) : (
                detail.branches.map((b) => (
                  <div
                    key={b.name}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs"
                  >
                    <span className="flex items-center gap-2 font-mono text-[var(--text-primary)] truncate">
                      <GitBranch className="h-3.5 w-3.5 text-[var(--accent)]" />
                      {b.name}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">{b.sha}</span>
                  </div>
                ))
              ))}

            {tab === "contributors" &&
              (detail.contributors.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">No contributors found.</p>
              ) : (
                detail.contributors.map((c) => (
                  <a
                    key={c.login}
                    href={c.html_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs hover:border-[var(--accent-border)]"
                  >
                    <span className="flex items-center gap-2 text-[var(--text-primary)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.avatar_url} alt={c.login} className="h-5 w-5 rounded-full" />
                      @{c.login}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {c.contributions} commits
                    </span>
                  </a>
                ))
              ))}
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
