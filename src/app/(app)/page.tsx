"use client";

import * as React from "react";
import Link from "next/link";
import {
  Trophy,
  Flame,
  Clock,
  CalendarClock,
  Zap,
  CheckSquare,
  Activity,
  ArrowUpRight,
  Layers,
  BellRing,
  GitBranch,
  GitCommit,
  ExternalLink,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { computeSmartPriorities } from "@/lib/priority-engine";
import {
  COMPETITION_STATUS_CONFIG,
  ROUND_STATUS_CONFIG,
  TASK_PRIORITY_CONFIG,
} from "@/lib/constants";
import {
  cn,
  daysUntil,
  formatDate,
  formatDateTime,
  formatRelativeDeadline,
} from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import type { ActivityLog, Competition, Round, Task } from "@/types/database";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function OverviewPage() {
  const { profile, activeWorkspace, members, notifications } = useWorkspace();
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [rounds, setRounds] = React.useState<Round[]>([]);
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [activities, setActivities] = React.useState<ActivityLog[]>([]);
  const [ghConnected, setGhConnected] = React.useState(false);
  const [linkedRepos, setLinkedRepos] = React.useState<
    {
      id: string;
      competition_id: string;
      repo_full_name: string;
      html_url: string;
      language: string | null;
      commits: { sha: string; message: string; author: string; html_url: string }[];
    }[]
  >([]);
  const [loading, setLoading] = React.useState(true);

  const fetchData = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    setCompetitions([]);
    setRounds([]);
    setTasks([]);
    setActivities([]);
    setLinkedRepos([]);
    const [cRes, rRes, tRes, aRes, gRes] = await Promise.all([
      fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/rounds?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/tasks?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/activity?workspaceId=${activeWorkspace.id}&limit=6`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/github/linked?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
    ]);
    setCompetitions(cRes.competitions ?? []);
    setRounds(rRes.rounds ?? []);
    setTasks(tRes.tasks ?? []);
    setActivities(aRes.logs ?? []);
    setGhConnected(Boolean(gRes.connected));
    setLinkedRepos(gRes.linked ?? []);
    setLoading(false);
  }, [activeWorkspace?.id]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  const stats = React.useMemo(() => {
    const active = competitions.filter((c) => ["registered", "active"].includes(c.status)).length;
    const resultsPending = competitions.filter((c) => c.status === "results_pending").length;
    const pendingTasks = tasks.filter((t) => t.status !== "completed").length;
    const completedTasks = tasks.filter((t) => t.status === "completed").length;
    return {
      total: competitions.length,
      active,
      resultsPending,
      pendingTasks,
      completedTasks,
    };
  }, [competitions, tasks]);

  const priorities = React.useMemo(
    () => computeSmartPriorities({ competitions, rounds, tasks }).slice(0, 5),
    [competitions, rounds, tasks]
  );

  const upcomingSchedule = React.useMemo(() => {
    const list: { id: string; title: string; kind: string; date: string; href: string }[] = [];
    for (const c of competitions) {
      if (c.registration_date && ["interested", "registration_pending"].includes(c.status)) {
        const d = daysUntil(c.registration_date);
        if (d !== null && d >= -2) {
          list.push({
            id: `reg-${c.id}`,
            title: c.name,
            kind: "Registration",
            date: c.registration_date,
            href: `/competitions/${c.id}`,
          });
        }
      }
      if (c.submission_deadline && ["registered", "active", "shortlisted", "finalist"].includes(c.status)) {
        const d = daysUntil(c.submission_deadline);
        if (d !== null && d >= -2) {
          list.push({
            id: `sub-${c.id}`,
            title: c.name,
            kind: "Submission",
            date: c.submission_deadline,
            href: `/competitions/${c.id}`,
          });
        }
      }
    }
    for (const r of rounds) {
      if (["upcoming", "in_progress"].includes(r.status) && r.deadline) {
        const d = daysUntil(r.deadline);
        if (d !== null && d >= -2) {
          list.push({
            id: `rnd-${r.id}`,
            title: `R${r.round_number}: ${r.name}`,
            kind: "Round",
            date: r.deadline,
            href: `/competitions/${r.competition_id}`,
          });
        }
      }
    }
    return list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 6);
  }, [competitions, rounds]);

  const activeCompetitions = React.useMemo(
    () =>
      competitions
        .filter((c) => ["registered", "active", "shortlisted", "finalist"].includes(c.status))
        .slice(0, 4),
    [competitions]
  );

  const pendingTasksList = React.useMemo(
    () => tasks.filter((t) => t.status !== "completed").slice(0, 5),
    [tasks]
  );

  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.user_id, m.profile])),
    [members]
  );

  const firstName = (profile?.full_name || profile?.email || "Competitor").split(" ")[0];
  const todayLabel = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="space-y-7">
      {/* Sophisticated Welcome Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent)]">
            {todayLabel}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Command center for{" "}
            <span className="text-[var(--text-secondary)] font-medium">
              {activeWorkspace?.name}
            </span>
            . Every Opportunity. One Orbit. Zero Missed Moments.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-[var(--text-muted)]">
          <div>
            <span className="block text-[10px] uppercase tracking-wider">Competitions</span>
            <span className="font-semibold text-[var(--text-primary)] tabular-nums">
              {loading ? "—" : stats.total} total
            </span>
          </div>
          <div className="h-6 w-px bg-[var(--border-subtle)]" />
          <div>
            <span className="block text-[10px] uppercase tracking-wider">Tasks Done</span>
            <span className="font-semibold text-[var(--text-primary)] tabular-nums">
              {loading ? "—" : `${stats.completedTasks}/${stats.completedTasks + stats.pendingTasks}`}
            </span>
          </div>
        </div>
      </div>

      {/* Actionable 4-Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="hover:border-[var(--border-strong)]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Active Competitions</span>
              <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
              {loading ? "—" : stats.active}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-[var(--border-strong)]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Upcoming Deadlines</span>
              <CalendarClock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-[var(--accent)] tabular-nums">
              {loading ? "—" : upcomingSchedule.length}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-[var(--border-strong)]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Pending Tasks</span>
              <CheckSquare className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
              {loading ? "—" : stats.pendingTasks}
            </p>
          </CardContent>
        </Card>

        <Card className="hover:border-[var(--border-strong)]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Results Pending</span>
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </div>
            <p className="mt-2.5 text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
              {loading ? "—" : stats.resultsPending}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Today's Priorities + Compact Upcoming Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[var(--accent)]" />
              Today&apos;s Priorities
            </CardTitle>
            <CardDescription>
              Ranked from deadlines, active rounds, and task urgency.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {priorities.length === 0 ? (
              <EmptyState
                icon={Zap}
                title="Clear runway"
                description="Add a competition or task to generate your ranked action list."
              />
            ) : (
              <div className="space-y-2.5">
                {priorities.map((item, idx) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 hover:border-[var(--accent-border)] transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-[var(--text-muted)]">
                            0{idx + 1}
                          </span>
                          <Badge
                            variant={item.level === "critical" || item.level === "high" ? "accent" : "default"}
                          >
                            {item.level.toUpperCase()}
                          </Badge>
                          <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                            {item.title}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--text-muted)]">{item.explanation}</p>
                      </div>
                      <span className="shrink-0 text-[11px] font-mono text-[var(--text-secondary)]">
                        {item.dueDate ? formatRelativeDeadline(item.dueDate) : "TBA"}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[var(--accent)]" />
                Upcoming Schedule
              </CardTitle>
              <CardDescription>Nearest deadlines & round cutoffs</CardDescription>
            </div>
            <Link
              href="/calendar"
              className="text-xs text-[var(--accent)] hover:underline flex items-center gap-1"
            >
              Calendar <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {upcomingSchedule.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="No upcoming dates"
                description="Competition and round deadlines will appear here."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {upcomingSchedule.map((item) => {
                  const diff = daysUntil(item.date);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="flex items-center justify-between py-2.5 hover:bg-[var(--bg-elevated)] -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {item.kind} • {formatDate(item.date)}
                        </p>
                      </div>
                      <Badge variant={diff !== null && diff <= 3 ? "accent" : "default"}>
                        {formatRelativeDeadline(item.date)}
                      </Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Competition Progress + Pending Tasks + Alerts & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[var(--accent)]" />
                Competition Progress
              </CardTitle>
              <CardDescription>Active pipeline & task completion</CardDescription>
            </div>
            <Link
              href="/competitions"
              className="text-xs text-[var(--accent)] hover:underline flex items-center gap-1"
            >
              All <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {activeCompetitions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                No active competitions right now.
              </p>
            ) : (
              <div className="space-y-3.5">
                {activeCompetitions.map((c) => {
                  const cfg = COMPETITION_STATUS_CONFIG[c.status];
                  const compTasks = tasks.filter((t) => t.competition_id === c.id);
                  const done = compTasks.filter((t) => t.status === "completed").length;
                  const pct = compTasks.length > 0 ? Math.round((done / compTasks.length) * 100) : 0;
                  return (
                    <Link
                      key={c.id}
                      href={`/competitions/${c.id}`}
                      className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3 hover:border-[var(--border-strong)] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {c.name}
                        </span>
                        <Badge className={cfg.color}>{cfg.label}</Badge>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>Round {c.current_round_number ?? 1}</span>
                        <span>
                          {compTasks.length > 0 ? `${done}/${compTasks.length} tasks` : "No tasks"}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Pending Tasks</CardTitle>
              <CardDescription>
                {stats.pendingTasks} open • {stats.completedTasks} completed
              </CardDescription>
            </div>
            <Link
              href="/tasks"
              className="text-xs text-[var(--accent)] hover:underline flex items-center gap-1"
            >
              Tasks <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {pendingTasksList.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                All caught up — no pending tasks.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingTasksList.map((t) => {
                  const pCfg = TASK_PRIORITY_CONFIG[t.priority];
                  const assignee = t.assigned_to ? memberMap.get(t.assigned_to) : null;
                  return (
                    <Link
                      key={t.id}
                      href="/tasks"
                      className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3 hover:border-[var(--border-strong)] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {t.title}
                        </span>
                        <Badge className={pCfg.color}>{pCfg.label}</Badge>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>{assignee?.full_name || "Unassigned"}</span>
                        <span>{t.due_date ? formatRelativeDeadline(t.due_date) : "No due date"}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[var(--accent)]" />
              Alerts & Activity
            </CardTitle>
            <CardDescription>Reminders and recent workspace updates</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {notifications.length > 0 && (
              <div className="space-y-2">
                {notifications.slice(0, 3).map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] p-2.5 text-xs"
                  >
                    <p className="font-medium text-[var(--text-primary)]">{n.title}</p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{n.message}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-[11px] font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                <Activity className="h-3 w-3 text-[var(--accent)]" />
                Recent Activity
              </p>
              {activities.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-3 text-center">
                  No activity recorded yet.
                </p>
              ) : (
                activities.map((a) => (
                  <div key={a.id} className="text-[11px] text-[var(--text-muted)]">
                    <span className="text-[var(--text-primary)]">{a.summary}</span>
                    <span className="block text-[10px] opacity-75">
                      {formatDateTime(a.created_at)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* GitHub Project Repositories & Recent Development Activity */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-[var(--accent)]" />
              GitHub Project Activity
            </CardTitle>
            <CardDescription>
              Linked competition repositories and recent development commits.
            </CardDescription>
          </div>
          <Link href="/profile" className="text-xs text-[var(--accent)] hover:underline">
            {ghConnected ? "Manage GitHub" : "Connect GitHub (Optional)"}
          </Link>
        </CardHeader>
        <CardContent>
          {linkedRepos.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4 text-center">
              {ghConnected
                ? "No repositories linked to competitions yet. Link a repository from Profile / Settings or a competition page."
                : "GitHub is optional. Connect your account in Profile / Settings to link repositories and view commits."}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {linkedRepos.map((repo) => {
                const comp = competitions.find((c) => c.id === repo.competition_id);
                return (
                  <div
                    key={repo.id}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <a
                        href={repo.html_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] inline-flex items-center gap-1 truncate"
                      >
                        {repo.repo_full_name}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      {repo.language && <Badge variant="outline">{repo.language}</Badge>}
                    </div>
                    {comp && (
                      <Link
                        href={`/competitions/${comp.id}`}
                        className="block text-[11px] text-[var(--accent)] hover:underline truncate"
                      >
                        {comp.name}
                      </Link>
                    )}
                    {repo.commits && repo.commits.length > 0 ? (
                      <div className="space-y-1 pt-1 border-t border-[var(--border-subtle)]">
                        {repo.commits.slice(0, 2).map((c) => (
                          <a
                            key={c.sha}
                            href={c.html_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] truncate"
                          >
                            <GitCommit className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                            <span className="font-mono text-[10px]">{c.sha}</span>
                            <span className="truncate">{c.message}</span>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {ghConnected ? "No recent commits" : "Connect GitHub to view live commits"}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
