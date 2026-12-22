"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  Crosshair,
  ExternalLink,
  FolderGit2,
  Plus,
  RefreshCw,
  Trophy,
  Users,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Button } from "@/components/ui/button";
import { SkeletonBlock } from "@/components/ui/motion";
import { ReadinessPanel } from "@/components/command-center/readiness-panel";
import { TimelineStagesPanel } from "@/components/command-center/timeline-stages-panel";
import { ExecutionPanel } from "@/components/command-center/execution-panel";
import { SubmissionBlockersPanel } from "@/components/command-center/submission-blockers-panel";
import type { CommandCenterPayload } from "@/components/command-center/types";
import { COMPETITION_STATUS_CONFIG } from "@/shared/lib/constants";
import { formatDate } from "@/shared/lib/utils";

type TabId = "overview" | "timeline" | "execution" | "submission";

function CommandCenterInner() {
  const { activeWorkspace } = useWorkspace();
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlCompId = searchParams.get("id");

  const [data, setData] = React.useState<CommandCenterPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<TabId>("overview");
  const [planningBusy, setPlanningBusy] = React.useState(false);
  const [planMessage, setPlanMessage] = React.useState<string | null>(null);
  const [pendingPlan, setPendingPlan] = React.useState<{
    type: "create_plan_tasks";
    summary: string;
    payload: Record<string, unknown>;
  } | null>(null);

  const loadCommandCenter = React.useCallback(
    async (compId?: string | null) => {
      if (!activeWorkspace) return;
      try {
        const params = new URLSearchParams({ workspaceId: activeWorkspace.id });
        if (compId) params.set("competitionId", compId);
        const res = await fetch(`/api/command-center?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const json = (await res.json()) as CommandCenterPayload;
          setData(json);
        }
      } finally {
        setLoading(false);
      }
    },
    [activeWorkspace]
  );

  React.useEffect(() => {
    void loadCommandCenter(urlCompId);
  }, [loadCommandCenter, urlCompId]);

  async function handleGenerateAiPlan() {
    if (!activeWorkspace || !data?.competition) return;
    setPlanningBusy(true);
    setPlanMessage(null);
    setPendingPlan(null);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          question: `Plan next steps for ${data.competition.name}`,
          context: { selectedCompetitionId: data.competition.id },
        }),
      });
      const json = await res.json();
      if (json.answer) setPlanMessage(json.answer);
      if (json.pendingConfirmation?.type === "create_plan_tasks") {
        setPendingPlan(json.pendingConfirmation);
      }
    } finally {
      setPlanningBusy(false);
    }
  }

  async function handleConfirmAiPlan() {
    if (!activeWorkspace || !pendingPlan) return;
    setPlanningBusy(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          question: "Confirm plan",
          confirmedAction: pendingPlan,
        }),
      });
      const json = await res.json();
      setPlanMessage(json.answer || "Plan tasks created.");
      setPendingPlan(null);
      await loadCommandCenter(data?.competition?.id);
    } finally {
      setPlanningBusy(false);
    }
  }

  if (!activeWorkspace) {
    return (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        Loading workspace...
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <SkeletonBlock className="h-9 w-9 rounded-xl" />
              <div className="space-y-1.5">
                <SkeletonBlock className="h-3 w-36" />
                <SkeletonBlock className="h-5 w-56" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-9 w-44 rounded-xl" />
              <SkeletonBlock className="h-9 w-24 rounded-xl" />
            </div>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <SkeletonBlock key={i} className="h-12 rounded-xl" />
            ))}
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <SkeletonBlock className="lg:col-span-7 h-72 rounded-2xl" />
          <SkeletonBlock className="lg:col-span-5 h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!data || !data.competition) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Hackathon Command Center
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Select or create a hackathon to track readiness, milestones, stages, blockers, and submissions.
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-8 text-center space-y-3">
          <Trophy className="mx-auto h-8 w-8 text-[var(--accent)]" />
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            No hackathons in {activeWorkspace.name} yet
          </h2>
          <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
            Add a competition or track an Unstop event to launch its dedicated Command Center.
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <Link href="/competitions">
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" />
                Go to Competitions
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const comp = data.competition;
  const statusMeta = COMPETITION_STATUS_CONFIG[comp.status];
  const nextMilestone = data.milestones.find((m) => m.status !== "completed" && m.due_date);

  return (
    <div className="space-y-5">
      {/* Top Selector & Header */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)]">
              <Crosshair className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Hackathon Command Center
              </div>
              <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">
                {comp.name}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={comp.id}
              onChange={(e) => {
                const nextId = e.target.value;
                router.replace(`/command-center?id=${encodeURIComponent(nextId)}`);
              }}
              className="h-9 rounded-xl border border-[var(--border-subtle)] bg-[#0A0D10] px-3 text-xs font-medium text-[var(--text-primary)]"
              aria-label="Select hackathon"
            >
              {data.competitions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => loadCommandCenter(comp.id)}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {(comp.official_url || comp.registration_url) && (
              <a
                href={comp.official_url || comp.registration_url || "#"}
                target="_blank"
                rel="noreferrer"
              >
                <Button size="sm" variant="secondary">
                  Event Portal
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </a>
            )}
          </div>
        </div>

        {/* Metadata Strip */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Organizer & Status
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-primary)]">
              <span className="truncate">{comp.organizer || "Organizer TBA"}</span>
              <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px]">
                {statusMeta?.label || comp.status}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Next Deadline
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-[var(--text-primary)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="truncate">
                {nextMilestone?.due_date
                  ? `${nextMilestone.name} (${formatDate(nextMilestone.due_date)})`
                  : comp.submission_deadline
                    ? formatDate(comp.submission_deadline)
                    : "Not set"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Linked Project
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] truncate">
              <FolderGit2 className="h-3.5 w-3.5 text-[var(--accent-cyan)] shrink-0" />
              <span className="truncate">
                {comp.project_name || data.github.linked_repos[0]?.repo_name || "Unassigned"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Participating Team
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
              <Users className="h-3.5 w-3.5 text-[var(--accent-violet)]" />
              <span>
                {activeWorkspace.type === "personal"
                  ? "Solo Workspace"
                  : `${data.team_workload.length} Member(s)`}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Submission State
            </div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--accent)]">
              {data.submission_state?.state === "submitted"
                ? "Actually Submitted"
                : data.submission_state?.state === "submission_ready"
                  ? "Submission Ready"
                  : "Work In Progress"}
            </div>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-3">
          {(
            [
              { id: "overview", label: "Readiness & Briefing" },
              { id: "timeline", label: `Timeline (${data.milestones.length}) & Stages` },
              { id: "execution", label: `Tasks (${data.tasks.length}) & Team` },
              {
                id: "submission",
                label: `Checklist (${data.checklist.length}), Blockers (${data.blockers.filter((b) => b.status !== "resolved").length}) & GitHub`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? "bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30"
                  : "text-[var(--text-secondary)] hover:bg-white/5"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* AI Plan Preview Banner */}
      {planMessage && (
        <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 p-4 space-y-3">
          <div className="text-xs whitespace-pre-wrap text-[var(--text-primary)]">
            {planMessage}
          </div>
          {pendingPlan && (
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={handleConfirmAiPlan} disabled={planningBusy}>
                Approve & Create Tasks
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPendingPlan(null);
                  setPlanMessage(null);
                }}
              >
                Dismiss
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Active Tab Content */}
      {tab === "overview" && data.readiness && (
        <ReadinessPanel
          readiness={data.readiness}
          briefing={data.briefing}
          onGenerateAiPlan={handleGenerateAiPlan}
          planningBusy={planningBusy}
        />
      )}

      {tab === "timeline" && (
        <TimelineStagesPanel
          workspaceId={activeWorkspace.id}
          competitionId={comp.id}
          milestones={data.milestones}
          stages={data.stages}
          team={data.team_workload}
          onRefresh={() => loadCommandCenter(comp.id)}
        />
      )}

      {tab === "execution" && (
        <ExecutionPanel
          workspaceId={activeWorkspace.id}
          competitionId={comp.id}
          tasks={data.tasks}
          team={data.team_workload}
          onRefresh={() => loadCommandCenter(comp.id)}
        />
      )}

      {tab === "submission" && (
        <SubmissionBlockersPanel
          workspaceId={activeWorkspace.id}
          competitionId={comp.id}
          checklist={data.checklist}
          blockers={data.blockers}
          submissionState={data.submission_state}
          githubConnected={data.github.connected}
          linkedRepos={data.github.linked_repos}
          repoDetails={data.github.details}
          onRefresh={() => loadCommandCenter(comp.id)}
        />
      )}
    </div>
  );
}

export default function CommandCenterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="py-12 text-center text-sm text-[var(--text-muted)]">
          Loading Command Center...
        </div>
      }
    >
      <CommandCenterInner />
    </React.Suspense>
  );
}
