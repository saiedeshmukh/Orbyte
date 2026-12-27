"use client";

import * as React from "react";
import Link from "next/link";
import {
  Trophy,
  CalendarClock,
  CheckSquare,
  ArrowUpRight,
  Layers,
  Users,
  Plus,
  TriangleAlert,
  RefreshCw,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { COMPETITION_STATUS_CONFIG, TASK_PRIORITY_CONFIG } from "@/shared/lib/constants";
import { daysUntil, formatDate, formatRelativeDeadline, getInitials } from "@/shared/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { AnimatedNumber, MotionGrid, MotionItem, MotionPage, SkeletonDashboard } from "@/components/ui/motion";
import { OverviewAnalytics } from "@/components/dashboard/overview-analytics";
import { DeadlineRadar } from "@/components/dashboard/deadline-radar";
import type { Competition, Round, Task } from "@/types/database";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function OverviewPage() {
  const { profile, activeWorkspace, members } = useWorkspace();
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [rounds, setRounds] = React.useState<Round[]>([]);
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [unstopRegistered, setUnstopRegistered] = React.useState<
    {
      id: string;
      title: string;
      organizer: string;
      registration_deadline: string | null;
      event_date: string | null;
      status: string;
    }[]
  >([]);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [fetchError, setFetchError] = React.useState<string | null>(null);
  const [retryNonce, setRetryNonce] = React.useState(0);
  const fetchKey = activeWorkspace?.id ? `${activeWorkspace.id}:${retryNonce}` : null;
  const loading = fetchKey !== null && loadedKey !== fetchKey;

  React.useEffect(() => {
    if (!activeWorkspace?.id) return;
    let cancelled = false;
    const workspaceId = activeWorkspace.id;
    const key = `${workspaceId}:${retryNonce}`;
    const getJson = async (url: string) => {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return res.json();
    };
    (async () => {
      try {
        const [cRes, rRes, tRes, uRes] = await Promise.all([
          getJson(`/api/competitions?workspaceId=${workspaceId}`),
          getJson(`/api/rounds?workspaceId=${workspaceId}`),
          getJson(`/api/tasks?workspaceId=${workspaceId}`),
          getJson(`/api/unstop/events?workspaceId=${workspaceId}`),
        ]);
        if (cancelled) return;
        setCompetitions(cRes.competitions ?? []);
        setRounds(rRes.rounds ?? []);
        setTasks(tRes.tasks ?? []);
        const uAll: typeof unstopRegistered = uRes.events ?? [];
        setUnstopRegistered(uAll.filter((e) => ["registered", "ongoing"].includes(e.status)));
        setFetchError(null);
      } catch {
        if (!cancelled) {
          setFetchError(
            "We could not load your latest competitions and tasks. Check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoadedKey(key);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace?.id, retryNonce]);

  const activeProjects = React.useMemo(
    () => competitions.filter((c) => ["registered", "active", "shortlisted", "finalist"].includes(c.status)),
    [competitions]
  );

  const pendingTasks = React.useMemo(() => tasks.filter((t) => t.status !== "completed"), [tasks]);

  const upcomingDeadlines = React.useMemo(() => {
    const items: { id: string; title: string; subtitle: string; date: string; href: string }[] = [];
    for (const u of unstopRegistered) {
      const dt = u.event_date || u.registration_deadline;
      if (dt) {
        const d = daysUntil(dt);
        if (d !== null && d >= -1) {
          items.push({
            id: `u-${u.id}`,
            title: u.title,
            subtitle: `${u.organizer} • Registered`,
            date: dt,
            href: `/integrations/unstop/${u.id}`,
          });
        }
      }
    }
    for (const c of competitions) {
      const dt = c.submission_deadline || c.registration_date;
      if (dt && !["completed", "rejected"].includes(c.status)) {
        const d = daysUntil(dt);
        if (d !== null && d >= -1) {
          items.push({
            id: `c-${c.id}`,
            title: c.name,
            subtitle: c.submission_deadline ? "Submission deadline" : "Registration deadline",
            date: dt,
            href: `/competitions/${c.id}`,
          });
        }
      }
    }
    for (const r of rounds) {
      if (["upcoming", "in_progress"].includes(r.status) && r.deadline) {
        const d = daysUntil(r.deadline);
        if (d !== null && d >= -1) {
          items.push({
            id: `r-${r.id}`,
            title: `R${r.round_number}: ${r.name}`,
            subtitle: "Round deadline",
            date: r.deadline,
            href: `/competitions/${r.competition_id}`,
          });
        }
      }
    }
    return items.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 6);
  }, [competitions, rounds, unstopRegistered]);

  const memberMap = React.useMemo(() => new Map(members.map((m) => [m.user_id, m.profile])), [members]);

  const memberProgress = React.useMemo(() => {
    return members.slice(0, 5).map((m) => {
      const mTasks = tasks.filter((t) => t.assigned_to === m.user_id);
      const done = mTasks.filter((t) => t.status === "completed").length;
      const pct = mTasks.length > 0 ? Math.round((done / mTasks.length) * 100) : 0;
      return { member: m, total: mTasks.length, done, pct };
    });
  }, [members, tasks]);

  const firstName = (profile?.full_name || profile?.email || "Competitor").split(" ")[0];

  const tasksDueToday = React.useMemo(
    () => pendingTasks.filter((t) => t.due_date && daysUntil(t.due_date) === 0).length,
    [pendingTasks]
  );

  const overdueTasksCount = React.useMemo(
    () => pendingTasks.filter((t) => t.due_date && (daysUntil(t.due_date) ?? 0) < 0).length,
    [pendingTasks]
  );

  return (
    <MotionPage className="space-y-7">
      {/* Centered Editorial Hero */}
      <div className="mx-auto max-w-2xl text-center pt-2 pb-1 space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-medium text-[var(--accent)]">
          {activeWorkspace?.name || "Workspace"}
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
          {getGreeting()}, <span className="gradient-text">{firstName}</span>
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-muted)]">
          {tasksDueToday > 0 ? `${tasksDueToday} due today • ` : ""}
          {overdueTasksCount > 0 ? `${overdueTasksCount} overdue • ` : ""}
          {upcomingDeadlines.length} upcoming deadline{upcomingDeadlines.length === 1 ? "" : "s"} •{" "}
          {activeProjects.length} active project{activeProjects.length === 1 ? "" : "s"}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Link href="/command-center">
            <Button size="sm">
              <Trophy className="h-3.5 w-3.5" />
              Command Center
            </Button>
          </Link>
          <Link href="/competitions?new=1">
            <Button size="sm" variant="outline">
              <Plus className="h-3.5 w-3.5" />
              New Competition
            </Button>
          </Link>
          <Link href="/tasks">
            <Button size="sm" variant="outline">
              <CheckSquare className="h-3.5 w-3.5" />
              Tasks
            </Button>
          </Link>
          <Link href="/integrations">
            <Button size="sm" variant="outline">
              Integrations
            </Button>
          </Link>
        </div>
      </div>

      {/* Compact Productivity Summary Strip */}
      {!loading && (
        <MotionGrid className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MotionItem>
          <Link
            href="/tasks"
            aria-label={`${tasksDueToday} tasks due today. View tasks`}
            className="tile-lift block h-full rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-3 hover:border-[var(--accent-border)]"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Due Today
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-semibold text-[var(--text-primary)]">
                <AnimatedNumber value={tasksDueToday} />
              </span>
              <span className="text-[10px] text-[var(--accent)]">tasks</span>
            </div>
          </Link>
          </MotionItem>

          <MotionItem>
          <Link
            href="/tasks"
            aria-label={`${overdueTasksCount} overdue tasks. View tasks`}
            className="tile-lift block h-full rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-3 hover:border-[var(--accent-border)]"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Overdue
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span
                className={`font-mono text-xl font-semibold ${
                  overdueTasksCount > 0 ? "text-[#FCA5A5]" : "text-[var(--text-primary)]"
                }`}
              >
                <AnimatedNumber value={overdueTasksCount} />
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                {overdueTasksCount > 0 ? "attention" : "on track"}
              </span>
            </div>
          </Link>
          </MotionItem>

          <MotionItem>
          <Link
            href="/command-center"
            aria-label={`${activeProjects.length} active projects. Open command center`}
            className="tile-lift block h-full rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-3 hover:border-[var(--accent-border)]"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Active Projects
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-semibold text-[var(--text-primary)]">
                <AnimatedNumber value={activeProjects.length} />
              </span>
              <span className="text-[10px] text-[var(--accent-cyan)]">active</span>
            </div>
          </Link>
          </MotionItem>

          <MotionItem>
          <Link
            href="/calendar"
            aria-label={`${upcomingDeadlines.length} upcoming deadlines. Open calendar`}
            className="tile-lift block h-full rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3.5 py-3 hover:border-[var(--accent-border)]"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Deadlines
            </div>
            <div className="mt-0.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-semibold text-[var(--text-primary)]">
                <AnimatedNumber value={upcomingDeadlines.length} />
              </span>
              <span className="text-[10px] text-[var(--accent-emerald)]">upcoming</span>
            </div>
          </Link>
          </MotionItem>
        </MotionGrid>
      )}

      {loading ? (
        <SkeletonDashboard />
      ) : (
        <div className="space-y-5">
          {fetchError && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {fetchError}
              </span>
              <Button size="sm" variant="outline" onClick={() => setRetryNonce((n) => n + 1)}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            </div>
          )}
          <DeadlineRadar competitions={competitions} rounds={rounds} tasks={tasks} />
          {(competitions.length > 0 || tasks.length > 0) && (
            <OverviewAnalytics competitions={competitions} tasks={tasks} />
          )}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Upcoming Registered Hackathons + Active Projects */}
          <div className="lg:col-span-7 space-y-5">
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Upcoming Deadlines & Registered Events
                </h2>
                <Link href="/competitions" className="text-xs text-[var(--accent)] hover:underline">
                  View all
                </Link>
              </div>
              {upcomingDeadlines.length === 0 ? (
                <EmptyState
                  icon={CalendarClock}
                  title="No upcoming deadlines"
                  description="Save a registered hackathon or add a competition deadline."
                  action={
                    <Link href="/competitions">
                      <Button size="sm" variant="outline">
                        Explore Competitions
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <Card className="divide-y divide-[var(--border-subtle)]">
                  {upcomingDeadlines.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="group flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-[var(--bg-elevated)]/60"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">{item.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">{item.subtitle}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-right">
                        <span>
                        <span
                          className={`font-medium ${
                            (daysUntil(item.date) ?? 99) < 0
                              ? "text-rose-300"
                              : (daysUntil(item.date) ?? 99) <= 3
                                ? "text-amber-300"
                                : "text-[var(--accent)]"
                          }`}
                        >
                          {formatRelativeDeadline(item.date)}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)]">
                          {formatDate(item.date)}
                        </span>
                        </span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  ))}
                </Card>
              )}
            </section>

            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  Active Projects
                </h2>
                <Link href="/competitions?new=1" className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                  + New
                </Link>
              </div>
              {activeProjects.length === 0 ? (
                <EmptyState
                  icon={Trophy}
                  title="No active projects"
                  description="Track a hackathon project to manage rounds and repositories."
                  action={
                    <Link href="/competitions?new=1">
                      <Button size="sm" variant="outline">
                        <Plus className="h-3.5 w-3.5" />
                        Add Project
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <Card className="divide-y divide-[var(--border-subtle)]">
                  {activeProjects.slice(0, 5).map((c) => {
                    const cfg = COMPETITION_STATUS_CONFIG[c.status];
                    return (
                      <Link
                        key={c.id}
                        href={`/competitions/${c.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[var(--bg-elevated)]/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--text-primary)] truncate">
                            {c.project_name || c.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">{c.name}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge className={cfg.color}>{cfg.label}</Badge>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        </div>
                      </Link>
                    );
                  })}
                </Card>
              )}
            </section>
          </div>

          {/* Right: Pending Tasks + Compact Team Progress */}
          <div className="lg:col-span-5 space-y-5">
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <CheckSquare className="h-3.5 w-3.5" />
                  Pending Tasks
                </h2>
                <Link href="/tasks" className="text-xs text-[var(--accent)] hover:underline">
                  All tasks
                </Link>
              </div>
              {pendingTasks.length === 0 ? (
                <EmptyState
                  icon={CheckSquare}
                  title="No pending tasks"
                  description="All tasks are completed or none have been created yet."
                  action={
                    <Link href="/tasks">
                      <Button size="sm" variant="outline">
                        Create Task
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <Card className="divide-y divide-[var(--border-subtle)]">
                  {pendingTasks.slice(0, 5).map((t) => {
                    const assignee = t.assigned_to ? memberMap.get(t.assigned_to) : null;
                    const pCfg = TASK_PRIORITY_CONFIG[t.priority];
                    return (
                      <Link
                        key={t.id}
                        href="/tasks"
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-[var(--bg-elevated)]/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--text-primary)] truncate">{t.title}</p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {assignee ? assignee.full_name || assignee.email : "Unassigned"}
                            {t.due_date ? ` • ${formatRelativeDeadline(t.due_date)}` : ""}
                          </p>
                        </div>
                        <Badge className={pCfg.color}>{pCfg.label}</Badge>
                      </Link>
                    );
                  })}
                </Card>
              )}
            </section>

            {memberProgress.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" />
                    Team Progress
                  </h2>
                  <Link href="/tasks" className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                    Details
                  </Link>
                </div>
                <Card>
                  <CardHeader className="sr-only">
                    <CardTitle>Team Progress</CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 space-y-2.5">
                    {memberProgress.map(({ member, total, done, pct }) => (
                      <div key={member.user_id} className="flex items-center gap-2.5 text-xs">
                        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[9px] font-semibold">
                          {getInitials(member.profile?.full_name, member.profile?.email)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-[var(--text-primary)] truncate">
                              {member.profile?.full_name || member.profile?.email}
                            </span>
                            <span className="font-mono text-[var(--text-muted)]">
                              {done}/{total}
                            </span>
                          </div>
                          <div
                            className="mt-1 h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden"
                            role="progressbar"
                            aria-label={`${member.profile?.full_name || member.profile?.email || "Member"} completed ${done} of ${total} tasks`}
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#21d4c5] to-[#39ff9c] transition-[width] duration-700 ease-out"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </section>
            )}
          </div>
          </div>
        </div>
      )}
    </MotionPage>
  );
}
