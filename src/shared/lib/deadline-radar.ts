import type { Competition, Round, Task } from "@/types/database";
import { daysUntil } from "@/shared/lib/utils";

/**
 * Deadline Radar — Orbyte's readiness & momentum engine.
 *
 * Pure, deterministic scoring over data the dashboard already loads
 * (competitions, rounds, tasks). No extra API calls or credentials.
 * Every number is explainable: the score is a weighted blend of four
 * named signals, and the "next best action" follows a fixed priority
 * ladder so the recommendation is never a black box.
 */

export type Urgency = "overdue" | "critical" | "soon" | "watch" | "calm";

export interface RadarBlip {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  days: number;
  urgency: Urgency;
  href: string;
}

export interface RadarSignal {
  key: "execution" | "schedule" | "pipeline" | "focus";
  label: string;
  /** 0–100 */
  value: number;
  detail: string;
}

export interface NextBestAction {
  title: string;
  reason: string;
  cta: string;
  href: string;
  tone: "danger" | "warning" | "accent" | "calm";
}

export interface DeadlineRadarResult {
  /** null when there is nothing to score yet */
  score: number | null;
  verdict: string;
  signals: RadarSignal[];
  blips: RadarBlip[];
  nearest: RadarBlip | null;
  nextAction: NextBestAction;
  counts: {
    overdueTasks: number;
    dueSoonTasks: number;
    blockedTasks: number;
    unassignedUrgent: number;
    activeCompetitions: number;
    completedTasks: number;
    totalTasks: number;
  };
}

const ACTIVE_STATUSES = ["registered", "active", "shortlisted", "finalist"];
const PRIORITY_WEIGHT: Record<Task["priority"], number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function urgencyFor(days: number): Urgency {
  if (days < 0) return "overdue";
  if (days <= 3) return "critical";
  if (days <= 7) return "soon";
  if (days <= 14) return "watch";
  return "calm";
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function collectBlips(
  competitions: Competition[],
  rounds: Round[]
): RadarBlip[] {
  const blips: RadarBlip[] = [];

  for (const c of competitions) {
    if (["completed", "rejected", "winner", "runner_up"].includes(c.status)) continue;
    const date = c.submission_deadline || c.registration_date;
    if (!date) continue;
    const days = daysUntil(date);
    if (days === null || days < -7) continue;
    blips.push({
      id: `c-${c.id}`,
      title: c.project_name || c.name,
      subtitle: c.submission_deadline ? "Submission deadline" : "Registration deadline",
      date,
      days,
      urgency: urgencyFor(days),
      href: `/competitions/${c.id}`,
    });
  }

  for (const r of rounds) {
    if (!["upcoming", "in_progress"].includes(r.status) || !r.deadline) continue;
    const days = daysUntil(r.deadline);
    if (days === null || days < -7) continue;
    blips.push({
      id: `r-${r.id}`,
      title: `Round ${r.round_number}: ${r.name}`,
      subtitle: "Round deadline",
      date: r.deadline,
      days,
      urgency: urgencyFor(days),
      href: `/competitions/${r.competition_id}`,
    });
  }

  return blips.sort((a, b) => a.days - b.days).slice(0, 8);
}

function pickNextAction(args: {
  pending: Task[];
  nearest: RadarBlip | null;
  activeCompetitions: Competition[];
  tasks: Task[];
}): NextBestAction {
  const { pending, nearest, activeCompetitions, tasks } = args;
  const byPriorityThenDue = [...pending].sort((a, b) => {
    const p = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    if (p !== 0) return p;
    const da = a.due_date ? (daysUntil(a.due_date) ?? 999) : 999;
    const db = b.due_date ? (daysUntil(b.due_date) ?? 999) : 999;
    return da - db;
  });

  const overdue = byPriorityThenDue.find(
    (t) => t.due_date && (daysUntil(t.due_date) ?? 0) < 0
  );
  if (overdue) {
    const d = Math.abs(daysUntil(overdue.due_date) ?? 0);
    return {
      title: `Clear “${overdue.title}” first`,
      reason: `It is ${d} day${d === 1 ? "" : "s"} overdue and marked ${overdue.priority} priority — overdue work drags every deadline behind it.`,
      cta: "Open tasks",
      href: "/tasks",
      tone: "danger",
    };
  }

  const blocked = byPriorityThenDue.find((t) => t.status === "blocked");
  if (blocked) {
    return {
      title: `Unblock “${blocked.title}”`,
      reason:
        "A blocked task silently stalls the whole pipeline. Resolve the blocker or reassign it before starting anything new.",
      cta: "Open tasks",
      href: "/tasks",
      tone: "warning",
    };
  }

  const dueImminent = byPriorityThenDue.find((t) => {
    const d = t.due_date ? daysUntil(t.due_date) : null;
    return d !== null && d >= 0 && d <= 1;
  });
  if (dueImminent) {
    const d = daysUntil(dueImminent.due_date) ?? 0;
    return {
      title: `Finish “${dueImminent.title}” ${d === 0 ? "today" : "by tomorrow"}`,
      reason: `It is your highest-priority task due ${d === 0 ? "today" : "tomorrow"} — closing it protects the nearest deadline.`,
      cta: "Open tasks",
      href: "/tasks",
      tone: "warning",
    };
  }

  if (nearest && nearest.days <= 7) {
    const linkedPending = pending.filter(
      (t) => nearest.id === `c-${t.competition_id}`
    );
    if (linkedPending.length === 0 && nearest.id.startsWith("c-")) {
      return {
        title: `Plan the run-up to ${nearest.title}`,
        reason: `The deadline lands in ${nearest.days} day${nearest.days === 1 ? "" : "s"} but no open tasks are linked to it yet. Break it into tasks now while there is still slack.`,
        cta: "Create tasks",
        href: "/tasks",
        tone: "accent",
      };
    }
    return {
      title: `Protect the ${nearest.title} deadline`,
      reason: `${nearest.subtitle} is ${nearest.days === 0 ? "today" : `in ${nearest.days} day${nearest.days === 1 ? "" : "s"}`} — your nearest hard deadline. Keep ${linkedPending.length || "its"} open task${linkedPending.length === 1 ? "" : "s"} moving.`,
      cta: "View competition",
      href: nearest.href,
      tone: nearest.days <= 3 ? "warning" : "accent",
    };
  }

  const unassignedUrgent = byPriorityThenDue.find(
    (t) => !t.assigned_to && (t.priority === "critical" || t.priority === "high")
  );
  if (unassignedUrgent) {
    return {
      title: `Assign “${unassignedUrgent.title}”`,
      reason: `It is ${unassignedUrgent.priority} priority with no owner. Unowned urgent work is where deadlines quietly die.`,
      cta: "Open tasks",
      href: "/tasks",
      tone: "accent",
    };
  }

  if (activeCompetitions.length > 0 && tasks.length === 0) {
    return {
      title: "Turn your active project into tasks",
      reason:
        "You have active competitions but no tasks yet. A short task list is what turns a deadline into a plan.",
      cta: "Create tasks",
      href: "/tasks",
      tone: "accent",
    };
  }

  if (pending.length > 0) {
    const top = byPriorityThenDue[0];
    return {
      title: `Keep momentum on “${top.title}”`,
      reason: "Nothing is overdue or blocked. This is your highest-priority open task — steady progress beats deadline-week heroics.",
      cta: "Open tasks",
      href: "/tasks",
      tone: "calm",
    };
  }

  return {
    title: "All clear — pick your next arena",
    reason:
      "No overdue, blocked or imminent work. A good moment to scout the next competition while the radar is quiet.",
    cta: "Explore competitions",
    href: "/competitions",
    tone: "calm",
  };
}

export function computeDeadlineRadar(
  competitions: Competition[],
  rounds: Round[],
  tasks: Task[]
): DeadlineRadarResult {
  const blips = collectBlips(competitions, rounds);
  const nearest = blips[0] ?? null;
  const pending = tasks.filter((t) => t.status !== "completed");
  const completed = tasks.filter((t) => t.status === "completed");
  const activeCompetitions = competitions.filter((c) =>
    ACTIVE_STATUSES.includes(c.status)
  );

  const overdueTasks = pending.filter(
    (t) => t.due_date && (daysUntil(t.due_date) ?? 0) < 0
  ).length;
  const dueSoonTasks = pending.filter((t) => {
    const d = t.due_date ? daysUntil(t.due_date) : null;
    return d !== null && d >= 0 && d <= 3;
  }).length;
  const blockedTasks = pending.filter((t) => t.status === "blocked").length;
  const unassignedUrgent = pending.filter(
    (t) => !t.assigned_to && (t.priority === "critical" || t.priority === "high")
  ).length;

  const hasData = competitions.length > 0 || tasks.length > 0;

  // --- Signals (each 0–100, higher is healthier) ---
  const execution =
    tasks.length === 0
      ? activeCompetitions.length > 0
        ? 25 // active work with no task plan is a real risk, not neutral
        : 60
      : clamp((completed.length / tasks.length) * 100);

  const schedule = clamp(
    100 - overdueTasks * 22 - dueSoonTasks * 6 - (nearest && nearest.days < 0 ? 25 : 0)
  );

  const pipeline =
    competitions.length === 0
      ? 50
      : clamp(
          40 +
            (activeCompetitions.length / Math.max(competitions.length, 1)) * 45 +
            (competitions.some((c) =>
              ["shortlisted", "finalist", "winner", "runner_up"].includes(c.status)
            )
              ? 15
              : 0)
        );

  const focus = clamp(100 - blockedTasks * 25 - unassignedUrgent * 12);

  const signals: RadarSignal[] = [
    {
      key: "execution",
      label: "Execution",
      value: execution,
      detail:
        tasks.length === 0
          ? "No tasks tracked yet"
          : `${completed.length}/${tasks.length} tasks completed`,
    },
    {
      key: "schedule",
      label: "Schedule health",
      value: schedule,
      detail:
        overdueTasks > 0
          ? `${overdueTasks} overdue task${overdueTasks === 1 ? "" : "s"}`
          : dueSoonTasks > 0
            ? `${dueSoonTasks} due within 3 days`
            : "Nothing overdue",
    },
    {
      key: "pipeline",
      label: "Pipeline",
      value: pipeline,
      detail:
        competitions.length === 0
          ? "No competitions yet"
          : `${activeCompetitions.length} active of ${competitions.length} tracked`,
    },
    {
      key: "focus",
      label: "Focus",
      value: focus,
      detail:
        blockedTasks > 0
          ? `${blockedTasks} blocked task${blockedTasks === 1 ? "" : "s"}`
          : unassignedUrgent > 0
            ? `${unassignedUrgent} urgent task${unassignedUrgent === 1 ? "" : "s"} unassigned`
            : "No blockers",
    },
  ];

  const score = hasData
    ? clamp(execution * 0.4 + schedule * 0.3 + pipeline * 0.15 + focus * 0.15)
    : null;

  const verdict =
    score === null
      ? "Radar warming up"
      : score >= 80
        ? "In orbit — strong momentum"
        : score >= 60
          ? "On trajectory"
          : score >= 40
            ? "Drifting — needs attention"
            : "Off course — act now";

  return {
    score,
    verdict,
    signals,
    blips,
    nearest,
    nextAction: pickNextAction({ pending, nearest, activeCompetitions, tasks }),
    counts: {
      overdueTasks,
      dueSoonTasks,
      blockedTasks,
      unassignedUrgent,
      activeCompetitions: activeCompetitions.length,
      completedTasks: completed.length,
      totalTasks: tasks.length,
    },
  };
}
