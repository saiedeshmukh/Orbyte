import type {
  AchievementOutcome,
  CalendarCategory,
  CompetitionStatus,
  RoundStatus,
  TaskPriority,
  TaskStatus,
} from "@/types/database";

export const COMPETITION_STATUS_CONFIG: Record<
  CompetitionStatus,
  { label: string; color: string }
> = {
  interested: {
    label: "Interested",
    color: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  },
  registration_pending: {
    label: "Reg. Pending",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  registered: {
    label: "Registered",
    color: "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]",
  },
  active: {
    label: "Active",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  results_pending: {
    label: "Results Pending",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  shortlisted: {
    label: "Shortlisted",
    color: "border-emerald-700/40 bg-emerald-500/10 text-emerald-500",
  },
  finalist: {
    label: "Finalist",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  winner: {
    label: "Winner",
    color: "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]",
  },
  runner_up: {
    label: "Runner-up",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  rejected: {
    label: "Rejected",
    color: "border-red-500/30 bg-red-500/10 text-red-400",
  },
  completed: {
    label: "Completed",
    color: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]",
  },
};

export const ROUND_STATUS_CONFIG: Record<RoundStatus, { label: string; color: string }> = {
  upcoming: {
    label: "Upcoming",
    color: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  },
  in_progress: {
    label: "In Progress",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  submitted: {
    label: "Submitted",
    color: "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]",
  },
  under_evaluation: {
    label: "Under Evaluation",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  cleared: {
    label: "Cleared",
    color: "border-emerald-700/40 bg-emerald-500/10 text-emerald-500",
  },
  rejected: {
    label: "Rejected",
    color: "border-red-500/30 bg-red-500/10 text-red-400",
  },
  completed: {
    label: "Completed",
    color: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]",
  },
};

export const TASK_PRIORITY_CONFIG: Record<TaskPriority, { label: string; color: string }> = {
  critical: { label: "Critical", color: "border-red-500/40 bg-red-500/10 text-red-400" },
  high: {
    label: "High",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  medium: {
    label: "Medium",
    color: "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  },
  low: {
    label: "Low",
    color: "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)]",
  },
};

export const TASK_STATUS_CONFIG: Record<TaskStatus, { label: string; color: string }> = {
  todo: {
    label: "To Do",
    color: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  },
  in_progress: {
    label: "In Progress",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  in_review: {
    label: "In Review",
    color: "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]",
  },
  completed: {
    label: "Completed",
    color: "border-emerald-700/40 bg-emerald-500/10 text-emerald-500",
  },
  blocked: { label: "Blocked", color: "border-red-500/30 bg-red-500/10 text-red-400" },
};

export const ACHIEVEMENT_OUTCOME_CONFIG: Record<AchievementOutcome, { label: string; color: string }> = {
  participated: {
    label: "Participated",
    color: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  },
  round_cleared: {
    label: "Round Cleared",
    color: "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]",
  },
  shortlisted: {
    label: "Shortlisted",
    color: "border-emerald-700/40 bg-emerald-500/10 text-emerald-500",
  },
  finalist: {
    label: "Finalist",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  winner: {
    label: "Winner",
    color: "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]",
  },
  runner_up: {
    label: "Runner-up",
    color: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  rejected: { label: "Rejected", color: "border-red-500/30 bg-red-500/10 text-red-400" },
  awaiting_results: {
    label: "Awaiting Results",
    color: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]",
  },
};

export const CALENDAR_CATEGORY_CONFIG: Record<CalendarCategory, { label: string; dot: string; badge: string }> = {
  registration_deadline: {
    label: "Registration",
    dot: "bg-[var(--text-secondary)]",
    badge: "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]",
  },
  submission_deadline: {
    label: "Submission",
    dot: "bg-[var(--accent)]",
    badge: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  round_date: {
    label: "Round",
    dot: "bg-[var(--accent)] opacity-75",
    badge: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
  },
  result_announcement: {
    label: "Results",
    dot: "bg-emerald-500",
    badge: "border-emerald-700/40 bg-emerald-500/10 text-emerald-500",
  },
  task_deadline: {
    label: "Task",
    dot: "bg-red-400",
    badge: "border-red-500/30 bg-red-500/10 text-red-400",
  },
  other: {
    label: "Event",
    dot: "bg-[var(--text-muted)]",
    badge: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  },
};

export const COMPETITION_CATEGORIES = [
  "AI / ML",
  "Web3 / Blockchain",
  "FinTech",
  "HealthTech",
  "Climate / Sustainability",
  "Developer Tools",
  "Cybersecurity",
  "Open Innovation",
  "Hardware / IoT",
  "General",
];
