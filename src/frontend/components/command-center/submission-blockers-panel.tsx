"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertOctagon,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCommit,
  GitPullRequest,
  ListChecks,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/shared/lib/utils";
import type {
  BlockerSeverity,
  BlockerStatus,
  CompetitionRepository,
  HackathonBlocker,
  HackathonSubmissionState,
  SubmissionChecklistItem,
  SubmissionState,
} from "@/types/database";
import type { GitHubRepoDetail } from "@/backend/lib/github";

export function SubmissionBlockersPanel({
  workspaceId,
  competitionId,
  checklist,
  blockers,
  submissionState,
  githubConnected,
  linkedRepos,
  repoDetails,
  onRefresh,
}: {
  workspaceId: string;
  competitionId: string;
  checklist: SubmissionChecklistItem[];
  blockers: HackathonBlocker[];
  submissionState: HackathonSubmissionState | null;
  githubConnected?: boolean;
  linkedRepos: CompetitionRepository[];
  repoDetails: GitHubRepoDetail[];
  onRefresh: () => Promise<void>;
}) {
  const [newItemTitle, setNewItemTitle] = React.useState("");
  const [blockerTitle, setBlockerTitle] = React.useState("");
  const [blockerSeverity, setBlockerSeverity] = React.useState<BlockerSeverity>("high");
  const [submissionUrl, setSubmissionUrl] = React.useState(submissionState?.submission_url || "");
  const [busy, setBusy] = React.useState(false);

  async function seedChecklist() {
    setBusy(true);
    try {
      await fetch("/api/command-center/checklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          competition_id: competitionId,
          seed_suggested: true,
        }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function addChecklistItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newItemTitle.trim()) return;
    await fetch("/api/command-center/checklist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspace_id: workspaceId,
        competition_id: competitionId,
        title: newItemTitle.trim(),
        category: "custom",
      }),
    });
    setNewItemTitle("");
    await onRefresh();
  }

  async function toggleChecklistItem(item: SubmissionChecklistItem) {
    await fetch("/api/command-center/checklist", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: item.id,
        workspace_id: workspaceId,
        competition_id: competitionId,
        is_completed: !item.is_completed,
      }),
    });
    await onRefresh();
  }

  async function deleteChecklistItem(id: string) {
    await fetch(`/api/command-center/checklist?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await onRefresh();
  }

  async function updateSubmissionState(state: SubmissionState) {
    setBusy(true);
    try {
      await fetch("/api/command-center/checklist", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          competition_id: competitionId,
          submission_state: state,
          submission_url: submissionUrl || null,
        }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function reportBlocker(e: React.FormEvent) {
    e.preventDefault();
    if (!blockerTitle.trim()) return;
    await fetch("/api/command-center/blockers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspace_id: workspaceId,
        competition_id: competitionId,
        title: blockerTitle.trim(),
        severity: blockerSeverity,
      }),
    });
    setBlockerTitle("");
    await onRefresh();
  }

  async function updateBlockerStatus(b: HackathonBlocker, status: BlockerStatus) {
    await fetch("/api/command-center/blockers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: b.id,
        workspace_id: workspaceId,
        competition_id: competitionId,
        status,
      }),
    });
    await onRefresh();
  }

  const currentSubState = submissionState?.state || "in_progress";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Submission Checklist & Confirmation */}
        <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Submission Checklist
              </h3>
            </div>
            {checklist.length === 0 && (
              <Button size="sm" variant="secondary" onClick={seedChecklist} disabled={busy}>
                Seed Suggested Items
              </Button>
            )}
          </div>

          <form onSubmit={addChecklistItem} className="flex gap-2">
            <Input
              placeholder="Add checklist item (e.g., Pitch deck PDF)..."
              value={newItemTitle}
              onChange={(e) => setNewItemTitle(e.target.value)}
            />
            <Button type="submit" size="sm" variant="secondary">
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </form>

          <div className="space-y-2">
            {checklist.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                No checklist items yet. Click &ldquo;Seed Suggested Items&rdquo; or add custom requirements.
              </p>
            ) : (
              checklist.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleChecklistItem(item)}
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        item.is_completed
                          ? "border-[var(--accent-emerald)] bg-[var(--accent-emerald)]/20 text-[var(--accent-emerald)]"
                          : "border-white/25 hover:border-[var(--accent)]"
                      }`}
                      aria-label="Toggle checklist item"
                    >
                      {item.is_completed && <CheckCircle2 className="h-3 w-3" />}
                    </button>
                    <span
                      className={`text-xs truncate ${
                        item.is_completed
                          ? "line-through text-[var(--text-muted)]"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {item.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteChecklistItem(item.id)}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-[#FCA5A5]"
                    aria-label="Delete checklist item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Explicit Submission State Confirmation */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/30 p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Submission Verification State
            </div>
            <Input
              placeholder="Official submission URL (Devfolio / Unstop / GitHub release)"
              value={submissionUrl}
              onChange={(e) => setSubmissionUrl(e.target.value)}
            />
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "in_progress", label: "Work In Progress" },
                  { id: "submission_ready", label: "Submission Ready" },
                  { id: "submitted", label: "Actually Submitted" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={busy}
                  onClick={() => updateSubmissionState(s.id)}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    currentSubState === s.id
                      ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                      : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-white/5"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Blockers & Risks */}
        <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#FCA5A5]" />
              <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Blockers & Risks
              </h3>
            </div>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {blockers.filter((b) => b.status !== "resolved").length} open
            </span>
          </div>

          <form onSubmit={reportBlocker} className="flex flex-wrap gap-2">
            <Input
              className="flex-1 min-w-[180px]"
              placeholder="Report a blocker (e.g., Auth token refresh failing)..."
              value={blockerTitle}
              onChange={(e) => setBlockerTitle(e.target.value)}
            />
            <select
              value={blockerSeverity}
              onChange={(e) => setBlockerSeverity(e.target.value as BlockerSeverity)}
              className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2.5 text-xs text-[var(--text-primary)]"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <Button type="submit" size="sm" variant="destructive">
              <AlertOctagon className="h-3.5 w-3.5" />
              Report
            </Button>
          </form>

          <div className="space-y-2">
            {blockers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                No blockers reported for this hackathon.
              </p>
            ) : (
              blockers.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-mono uppercase ${
                          b.severity === "critical"
                            ? "bg-[#EF4444]/20 text-[#FCA5A5]"
                            : b.severity === "high"
                              ? "bg-[#F59E0B]/20 text-[#FCD34D]"
                              : "bg-white/10 text-[var(--text-secondary)]"
                        }`}
                      >
                        {b.severity}
                      </span>
                      <span
                        className={`text-xs font-medium truncate ${
                          b.status === "resolved"
                            ? "line-through text-[var(--text-muted)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {b.title}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Reported {formatDate(b.created_at)}
                    </div>
                  </div>
                  <select
                    value={b.status}
                    onChange={(e) => updateBlockerStatus(b, e.target.value as BlockerStatus)}
                    className="h-7 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2 text-[11px] text-[var(--text-primary)]"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* GitHub Development Intelligence */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[var(--accent-cyan)]" />
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              GitHub Development Intelligence
            </h3>
          </div>
          <Link
            href="/integrations"
            className="text-xs text-[var(--accent)] hover:underline"
          >
            Manage GitHub & Link Repos →
          </Link>
        </div>

        {linkedRepos.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            {githubConnected
              ? "No GitHub repository is linked to this hackathon yet. Link one from Integrations → GitHub to track live commits, PRs, and issues."
              : "GitHub is not connected. Connect your GitHub account in Integrations to stream repository activity here."}
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {linkedRepos.map((repo) => {
              const detail = repoDetails.find((d) => d.repo.full_name === repo.repo_full_name);
              return (
                <div
                  key={repo.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={repo.html_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                    >
                      {repo.repo_full_name}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {detail?.repo.default_branch || "main"} · {repo.language || "Code"}
                    </span>
                  </div>

                  {detail ? (
                    <>
                      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <GitCommit className="h-3.5 w-3.5 text-[var(--accent)]" />
                          {detail.commits.length} recent commits
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <GitPullRequest className="h-3.5 w-3.5 text-[var(--accent-cyan)]" />
                          {detail.pullRequests.filter((p) => p.state === "open").length} open PRs
                        </span>
                        <span>
                          {detail.issues.filter((i) => i.state === "open").length} open issues
                        </span>
                      </div>
                      {detail.commits.slice(0, 3).map((c) => (
                        <a
                          key={c.sha}
                          href={c.html_url}
                          target="_blank"
                          rel="noreferrer"
                          className="block rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-white/[0.06] truncate"
                        >
                          <span className="font-mono text-[var(--accent)]">{c.sha}</span> {c.message}
                        </a>
                      ))}
                    </>
                  ) : (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {repo.description || "Repository linked. Connect GitHub in Integrations to fetch live commits & PRs."}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
