"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Plus, RefreshCw } from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { daysUntil, formatDate } from "@/shared/lib/utils";
import { isActiveUnstopStatus, isCompletedUnstopStatus } from "@/shared/lib/unstop-status";
import { Button } from "@/components/ui/button";
import { SkeletonDashboard } from "@/components/ui/motion";
import type { Competition, Round, Task } from "@/types/database";

/**
 * Minimal overview. It answers four questions, in order:
 *  1. What should I do first, for which hackathon, and by when?
 *  2. How many active applications do I have (and which ones)?
 *  3. What are the important dates coming up?
 *  4. How many hackathons are active vs completed, and is GitHub connected?
 *
 * Active applications come from `unstop_events` (status registered/ongoing).
 * They are listed regardless of whether a deadline was synced or has passed —
 * previously they only appeared as deadline rows, so an application with no
 * synced date (or a past one) was invisible on the dashboard.
 */

interface UnstopApplication {
  id: string;
  title: string;
  organizer: string;
  status: string;
  category?: string | null;
  team_name?: string | null;
  form_status?: string | null;
  team_status?: string | null;
  application_status?: string | null;
  registration_date?: string | null;
  registration_deadline?: string | null;
  event_date?: string | null;
  submission_deadline?: string | null;
  official_url?: string | null;
  last_synced_at?: string | null;
  source_mode?: string | null;
}

interface GitHubStatus {
  configured: boolean;
  workspaceEnabled: boolean;
  connected: boolean;
  connection: {
    github_login: string;
    github_profile_url?: string;
    status: string;
    connected_at?: string;
    last_sync_at?: string | null;
    last_sync_error?: string | null;
  } | null;
}

interface EventsDiagnostics {
  storedInWorkspace: number;
  visibleToYou: number;
  hiddenPrivate: number;
  lastApplicationsSyncAt: string | null;
  syncTokenForThisWorkspace: boolean;
  syncTokenLastUsedAt: string | null;
  otherWorkspacesWithEvents: { id: string; name: string; count: number }[];
}

interface LinkedRepo {
  id: string;
  competition_id: string;
  repo_full_name: string;
  html_url: string;
  language: string | null;
  stargazers_count: number;
  commits?: { sha?: string; message?: string; date?: string; author?: string }[];
  issues?: unknown[];
}

const ACTIVE_COMPETITION = ["registered", "active", "shortlisted", "finalist"];
const DONE_COMPETITION = ["completed", "winner", "runner_up", "rejected"];
const PRIORITY_WEIGHT: Record<Task["priority"], number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function whenLabel(date: string | null | undefined): string {
  if (!date) return "No date synced yet";
  const d = daysUntil(date);
  if (d === null) return formatDate(date);
  if (d < 0) return `${formatDate(date)} · ${Math.abs(d)}d ago`;
  if (d === 0) return `${formatDate(date)} · today`;
  if (d === 1) return `${formatDate(date)} · tomorrow`;
  return `${formatDate(date)} · in ${d} days`;
}

function statusLabel(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({
  href,
  title,
  detail,
  right,
}: {
  href: string;
  title: string;
  detail?: string;
  right?: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
          {title}
        </span>
        {detail && (
          <span className="mt-0.5 block truncate text-xs text-[var(--text-muted)]">{detail}</span>
        )}
      </span>
      {right && (
        <span className="shrink-0 text-right text-xs text-[var(--text-secondary)]">{right}</span>
      )}
    </Link>
  );
}

const cardClass =
  "divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]";

export default function OverviewPage() {
  const { profile, activeWorkspace } = useWorkspace();
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [rounds, setRounds] = React.useState<Round[]>([]);
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [applications, setApplications] = React.useState<UnstopApplication[]>([]);
  const [eventsDiag, setEventsDiag] = React.useState<EventsDiagnostics | null>(null);
  const [eventsError, setEventsError] = React.useState<string | null>(null);
  const [github, setGithub] = React.useState<GitHubStatus | null>(null);
  const [linkedRepos, setLinkedRepos] = React.useState<LinkedRepo[]>([]);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [partialError, setPartialError] = React.useState<string | null>(null);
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
      // allSettled: one failing source must not blank the whole dashboard.
      const [c, r, t, u, g, l] = await Promise.allSettled([
        getJson(`/api/competitions?workspaceId=${workspaceId}`),
        getJson(`/api/rounds?workspaceId=${workspaceId}`),
        getJson(`/api/tasks?workspaceId=${workspaceId}`),
        getJson(`/api/unstop/events?workspaceId=${workspaceId}`),
        getJson(`/api/github/status?workspaceId=${workspaceId}`),
        getJson(`/api/github/linked?workspaceId=${workspaceId}`),
      ]);
      if (cancelled) return;
      if (c.status === "fulfilled") setCompetitions(c.value.competitions ?? []);
      if (r.status === "fulfilled") setRounds(r.value.rounds ?? []);
      if (t.status === "fulfilled") setTasks(t.value.tasks ?? []);
      if (u.status === "fulfilled") {
        setApplications(u.value.events ?? []);
        setEventsDiag(u.value.diagnostics ?? null);
        setEventsError(null);
      } else {
        // Never let a failed events fetch look like "no applications".
        setEventsError("Your applications could not be loaded just now. This is a loading error, not an empty list — tap Retry above.");
      }
      if (g.status === "fulfilled") setGithub(g.value);
      if (l.status === "fulfilled") setLinkedRepos(l.value.linked ?? []);
      const failed = [c, r, t, u, g, l].filter((x) => x.status === "rejected").length;
      setPartialError(
        failed > 0
          ? "Some data could not be loaded. What is shown below may be incomplete."
          : null
      );
      setLoadedKey(key);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace?.id, retryNonce]);

  const activeApplications = React.useMemo(
    () =>
      applications
        .filter((a) => isActiveUnstopStatus(a.status))
        .sort((a, b) => {
          const da = a.submission_deadline || a.event_date || a.registration_deadline;
          const db = b.submission_deadline || b.event_date || b.registration_deadline;
          if (!da && !db) return a.title.localeCompare(b.title);
          if (!da) return 1;
          if (!db) return -1;
          return new Date(da).getTime() - new Date(db).getTime();
        }),
    [applications]
  );
  const completedApplications = React.useMemo(
    () => applications.filter((a) => isCompletedUnstopStatus(a.status)),
    [applications]
  );
  const activeHackathons = React.useMemo(
    () => competitions.filter((c) => ACTIVE_COMPETITION.includes(c.status)),
    [competitions]
  );
  const completedHackathons = React.useMemo(
    () => competitions.filter((c) => DONE_COMPETITION.includes(c.status)),
    [competitions]
  );

  const competitionName = React.useCallback(
    (id: string | null) => competitions.find((c) => c.id === id)?.name ?? null,
    [competitions]
  );

  const overdueTasks = React.useMemo(
    () =>
      tasks.filter(
        (t) => t.status !== "completed" && t.due_date && (daysUntil(t.due_date) ?? 0) < 0
      ).length,
    [tasks]
  );

  // Do-first: open tasks, overdue first, then blocked, then nearest due date,
  // then priority. Every row names its hackathon and date.
  const doFirst = React.useMemo(() => {
    const pending = tasks.filter((t) => t.status !== "completed");
    const score = (t: Task) => {
      const d = t.due_date ? daysUntil(t.due_date) : null;
      return [
        d !== null && d < 0 ? 0 : t.status === "blocked" ? 1 : 2,
        d ?? 9999,
        -PRIORITY_WEIGHT[t.priority],
      ] as const;
    };
    return [...pending]
      .sort((a, b) => {
        const sa = score(a);
        const sb = score(b);
        return sa[0] - sb[0] || sa[1] - sb[1] || sa[2] - sb[2];
      })
      .slice(0, 5)
      .map((t) => {
        const d = t.due_date ? daysUntil(t.due_date) : null;
        const reason =
          d !== null && d < 0
            ? `${Math.abs(d)} day${Math.abs(d) === 1 ? "" : "s"} overdue · ${t.priority} priority`
            : t.status === "blocked"
              ? `Blocked · ${t.priority} priority — unblock this first`
              : d === 0
                ? `Due today · ${t.priority} priority`
                : d === 1
                  ? `Due tomorrow · ${t.priority} priority`
                  : `${t.priority} priority${t.assigned_to ? "" : " · unassigned"}`;
        return { task: t, reason };
      });
  }, [tasks]);

  const importantDates = React.useMemo(() => {
    const items: { id: string; title: string; label: string; date: string; href: string }[] = [];
    const push = (
      id: string,
      title: string,
      label: string,
      date: string | null | undefined,
      href: string
    ) => {
      if (!date) return;
      const d = daysUntil(date);
      if (d === null || d < -7) return;
      // Past registration/result dates are noise; overdue submissions and
      // round deadlines still matter, so only those stay visible.
      if (d < 0 && !["Submission", "Round deadline", "Event"].includes(label)) return;
      items.push({ id, title, label, date, href });
    };
    for (const a of activeApplications) {
      push(
        `app-${a.id}`,
        a.title,
        a.submission_deadline ? "Submission" : a.event_date ? "Event" : "Registration closes",
        a.submission_deadline || a.event_date || a.registration_deadline,
        `/integrations/unstop/${a.id}`
      );
    }
    for (const c of competitions) {
      if (DONE_COMPETITION.includes(c.status)) continue;
      push(`reg-${c.id}`, c.name, "Registration", c.registration_date, `/competitions/${c.id}`);
      push(`sub-${c.id}`, c.name, "Submission", c.submission_deadline, `/competitions/${c.id}`);
      push(
        `res-${c.id}`,
        c.name,
        "Results",
        c.result_announcement_date,
        `/competitions/${c.id}`
      );
    }
    for (const r of rounds) {
      if (!["upcoming", "in_progress"].includes(r.status)) continue;
      push(
        `round-${r.id}`,
        `${competitionName(r.competition_id) ?? "Hackathon"} — Round ${r.round_number}: ${r.name}`,
        "Round deadline",
        r.deadline,
        `/competitions/${r.competition_id}`
      );
    }
    const seen = new Set<string>();
    return items
      .filter((i) => {
        const k = `${i.title}|${i.label}|${i.date.slice(0, 10)}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 8);
  }, [activeApplications, competitions, rounds, competitionName]);

  const nextDeadline = React.useMemo(
    () => importantDates.find((d) => (daysUntil(d.date) ?? -1) >= 0) ?? importantDates[0],
    [importantDates]
  );

  const lastApplicationSync = React.useMemo(() => {
    const dates = applications
      .map((a) => a.last_synced_at)
      .filter((d): d is string => Boolean(d))
      .sort();
    return dates.length ? dates[dates.length - 1] : null;
  }, [applications]);

  const firstName = (profile?.full_name || profile?.email || "there").split(" ")[0];
  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Hi {firstName}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {activeWorkspace?.name || "Workspace"} · {activeApplications.length} active
            application{activeApplications.length === 1 ? "" : "s"} ·{" "}
            {activeHackathons.length} active hackathon
            {activeHackathons.length === 1 ? "" : "s"} ·{" "}
            {completedHackathons.length + completedApplications.length} completed ·{" "}
            {tasks.filter((t) => t.status !== "completed").length} open tasks
            {overdueTasks > 0 ? ` (${overdueTasks} overdue)` : ""}
          </p>
        </div>
        <Link href="/competitions?new=1">
          <Button size="sm" variant="outline">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New competition
          </Button>
        </Link>
      </header>

      {partialError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-secondary)]"
        >
          <span>{partialError}</span>
          <Button size="sm" variant="outline" onClick={() => setRetryNonce((n) => n + 1)}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <SkeletonDashboard />
      ) : (
        <>
          {nextDeadline && (
            <Link
              href={nextDeadline.href}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]"
            >
              <span className="text-sm text-[var(--text-secondary)]">
                Next deadline:{" "}
                <span className="font-medium text-[var(--text-primary)]">
                  {nextDeadline.title}
                </span>{" "}
                · {nextDeadline.label}
              </span>
              <span className="text-sm font-semibold text-[var(--accent)]">
                {whenLabel(nextDeadline.date)}
              </span>
            </Link>
          )}

          <Section
            title="Do this first"
            action={
              <Link href="/tasks" className="text-xs text-[var(--accent)] hover:underline">
                All tasks
              </Link>
            }
          >
            {doFirst.length === 0 ? (
              <div className={`${cardClass} px-4 py-4 text-sm text-[var(--text-muted)]`}>
                No open tasks.{" "}
                {importantDates[0]
                  ? `Next date is ${nextDeadline.title} (${whenLabel(nextDeadline.date)}). Add tasks for it so nothing slips.`
                  : "Add a competition or sync your applications to get started."}
              </div>
            ) : (
              <ol className={cardClass}>
                {doFirst.map(({ task, reason }, i) => (
                  <li key={task.id}>
                    <Link
                      href="/tasks"
                      className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-secondary)]">
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
                          {task.title}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-[var(--text-muted)]">
                          {competitionName(task.competition_id) ?? "General"} · {reason}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-[var(--text-secondary)]">
                        {task.due_date ? whenLabel(task.due_date) : "No due date"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Section>

          <div className="grid gap-8 lg:grid-cols-2">
            <Section
              title={`Active applications (${activeApplications.length})`}
              action={
                <Link
                  href="/integrations/unstop"
                  className="text-xs text-[var(--accent)] hover:underline"
                >
                  Unstop sync
                </Link>
              }
            >
              {eventsError ? (
                <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4">
                  <p className="text-sm text-[var(--text-secondary)]">{eventsError}</p>
                  <Button size="sm" variant="outline" onClick={() => setRetryNonce((n) => n + 1)}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry
                  </Button>
                </div>
              ) : activeApplications.length === 0 ? (
                <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4">
                  <p className="text-sm text-[var(--text-secondary)]">
                    No active applications in{" "}
                    <strong>{activeWorkspace?.name || "this workspace"}</strong> yet
                    {eventsDiag
                      ? ` (${eventsDiag.storedInWorkspace} event${eventsDiag.storedInWorkspace === 1 ? "" : "s"} stored here${eventsDiag.lastApplicationsSyncAt ? `, last applications sync ${formatDate(eventsDiag.lastApplicationsSyncAt)}` : ", applications never synced here"})`
                      : ""}
                    .
                  </p>
                  {eventsDiag && eventsDiag.otherWorkspacesWithEvents.length > 0 && (
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      Your events are in another workspace:{" "}
                      {eventsDiag.otherWorkspacesWithEvents
                        .map((w) => `${w.name} (${w.count})`)
                        .join(", ")}
                      . Switch to that workspace (top bar), or sync again while this
                      workspace is active — the extension token is tied to one workspace.
                    </p>
                  )}
                  {eventsDiag && eventsDiag.hiddenPrivate > 0 && (
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      {eventsDiag.hiddenPrivate} event(s) here are private to a teammate
                      and hidden from you. Ask them to share, or sync your own applications.
                    </p>
                  )}
                  <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[var(--text-muted)]">
                    <li>Open Integrations → Unstop → Sync My Applications.</li>
                    <li>
                      Generate the sync token there and paste it, plus the Orbyte URL shown
                      there, into the Chrome extension.
                    </li>
                    <li>On Unstop, open My Activity → My Applications and click Sync in the extension.</li>
                    <li>Come back here — applications appear in this workspace.</li>
                  </ol>
                  <Link href="/integrations/unstop">
                    <Button size="sm" variant="outline">
                      Open Unstop sync
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              ) : (
                <>
                  <div className={cardClass}>
                    {activeApplications.slice(0, 8).map((a) => (
                      <Row
                        key={a.id}
                        href={`/integrations/unstop/${a.id}`}
                        title={a.title}
                        detail={[
                          a.organizer,
                          statusLabel(a.status),
                          a.team_name,
                          a.form_status ? `Form: ${a.form_status}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        right={whenLabel(
                          a.submission_deadline || a.event_date || a.registration_deadline
                        )}
                      />
                    ))}
                  </div>
                  {lastApplicationSync && (
                    <p className="text-xs text-[var(--text-muted)]">
                      Last synced {formatDate(lastApplicationSync)}
                    </p>
                  )}
                </>
              )}
            </Section>

            <Section
              title="Important dates"
              action={
                <Link href="/calendar" className="text-xs text-[var(--accent)] hover:underline">
                  Calendar
                </Link>
              }
            >
              {importantDates.length === 0 ? (
                <div className={`${cardClass} px-4 py-4 text-sm text-[var(--text-muted)]`}>
                  No upcoming dates. Deadlines from your applications, competitions and
                  rounds will show here, nearest first.
                </div>
              ) : (
                <div className={cardClass}>
                  {importantDates.map((d) => (
                    <Row
                      key={d.id}
                      href={d.href}
                      title={d.title}
                      detail={d.label}
                      right={whenLabel(d.date)}
                    />
                  ))}
                </div>
              )}
            </Section>
          </div>

          <div>
            <Section
              title="GitHub"
              action={
                <Link
                  href="/integrations/github"
                  className="text-xs text-[var(--accent)] hover:underline"
                >
                  Manage
                </Link>
              }
            >
              <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4">
                {github?.connected && github.connection ? (
                  <>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Connected as{" "}
                      <span className="font-medium text-[var(--text-primary)]">
                        @{github.connection.github_login}
                      </span>
                      {github.connection.last_sync_at
                        ? ` · last synced ${formatDate(github.connection.last_sync_at)}`
                        : ""}
                    </p>
                    {!github.workspaceEnabled && (
                      <p className="text-xs text-[var(--text-muted)]">
                        GitHub is connected to your account but not enabled for this team
                        workspace yet. Enable it in Integrations → GitHub to link repos
                        here.
                      </p>
                    )}
                    {linkedRepos.length === 0 ? (
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                        No repositories linked to hackathons in this workspace yet. Link a
                        repo to a competition and its latest commits and issues will show
                        here.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--border-subtle)]">
                        {linkedRepos.slice(0, 5).map((repo) => (
                          <li key={repo.id} className="py-2.5 first:pt-0 last:pb-0">
                            <a
                              href={repo.html_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sm font-medium text-[var(--text-primary)] hover:underline"
                            >
                              {repo.repo_full_name}
                            </a>
                            <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                              {[
                                competitionName(repo.competition_id),
                                repo.language,
                                repo.commits?.[0]?.message
                                  ? `Latest: ${repo.commits[0].message}`
                                  : null,
                                repo.issues && repo.issues.length > 0
                                  ? `${repo.issues.length} open issue${repo.issues.length === 1 ? "" : "s"}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-sm text-[var(--text-secondary)]">
                      GitHub is not connected
                      {github && !github.configured
                        ? " on this deployment yet (OAuth is not configured)"
                        : ""}
                      .
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                      Connect your GitHub account to link hackathon repositories and see
                      commits and issues here. Connecting GitHub alone does not import
                      hackathon applications — those come from Unstop sync above.
                    </p>
                    <Link href="/integrations/github">
                      <Button size="sm" variant="outline">
                        Connect GitHub
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </Section>
          </div>
        </>
      )}
    </div>
  );
}
