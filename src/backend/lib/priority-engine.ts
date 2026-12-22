import { daysUntil, formatDate } from "@/shared/lib/utils";
import type { Competition, Round, Task } from "@/types/database";

export type PriorityLevel = "critical" | "high" | "medium" | "low";

export interface PriorityItem {
  id: string;
  score: number;
  level: PriorityLevel;
  category: "competition" | "round" | "task" | "result";
  title: string;
  subtitle: string;
  explanation: string;
  dueDate: string | null;
  href: string;
  competitionId?: string;
}

function scoreToLevel(score: number): PriorityLevel {
  if (score >= 80) return "critical";
  if (score >= 55) return "high";
  if (score >= 30) return "medium";
  return "low";
}

function deadlineUrgencyScore(days: number | null): { score: number; label: string } {
  if (days === null) return { score: 0, label: "date TBA" };
  if (days < 0) return { score: 60, label: `${Math.abs(days)}d overdue` };
  if (days === 0) return { score: 55, label: "due today" };
  if (days === 1) return { score: 48, label: "due tomorrow" };
  if (days <= 3) return { score: 36, label: `due in ${days} days` };
  if (days <= 7) return { score: 22, label: `due in ${days} days` };
  if (days <= 14) return { score: 10, label: `due in ${days} days` };
  return { score: 2, label: `due in ${days} days` };
}

export function computeSmartPriorities({
  competitions,
  rounds,
  tasks,
}: {
  competitions: Competition[];
  rounds: Round[];
  tasks: Task[];
}): PriorityItem[] {
  const items: PriorityItem[] = [];
  const compMap = new Map(competitions.map((c) => [c.id, c]));

  const openTasksByComp = new Map<string, number>();
  for (const t of tasks) {
    if (t.status !== "completed" && t.competition_id) {
      openTasksByComp.set(t.competition_id, (openTasksByComp.get(t.competition_id) ?? 0) + 1);
    }
  }

  for (const c of competitions) {
    if (["completed", "rejected", "winner", "runner_up"].includes(c.status)) continue;
    const openTasks = openTasksByComp.get(c.id) ?? 0;

    if (["interested", "registration_pending"].includes(c.status) && c.registration_date) {
      const days = daysUntil(c.registration_date);
      const { score: urgency, label } = deadlineUrgencyScore(days);
      if (days !== null && days <= 14) {
        const score = Math.min(100, urgency + 15);
        items.push({
          id: `reg-${c.id}`,
          score,
          level: scoreToLevel(score),
          category: "competition",
          title: `Complete registration — ${c.name}`,
          subtitle: `${c.organizer || "Competition"} • Registration`,
          explanation: `Registration is ${label} (${formatDate(c.registration_date)}) and status is "${c.status.replace("_", " ")}".`,
          dueDate: c.registration_date,
          href: `/competitions/${c.id}`,
          competitionId: c.id,
        });
      }
    }

    if (["registered", "active", "shortlisted", "finalist"].includes(c.status) && c.submission_deadline) {
      const days = daysUntil(c.submission_deadline);
      const { score: urgency, label } = deadlineUrgencyScore(days);
      const stageBoost = c.status === "finalist" ? 20 : c.status === "shortlisted" ? 15 : 10;
      const taskBoost = Math.min(15, openTasks * 4);
      const score = Math.min(100, urgency + stageBoost + taskBoost);
      if (days !== null && days <= 21) {
        items.push({
          id: `sub-${c.id}`,
          score,
          level: scoreToLevel(score),
          category: "competition",
          title: `Submit project — ${c.name}`,
          subtitle: `${c.project_name || c.organizer || "Active competition"} • Round ${c.current_round_number ?? 1}`,
          explanation: `Submission is ${label} (${formatDate(c.submission_deadline)})${
            openTasks > 0 ? ` with ${openTasks} open task${openTasks > 1 ? "s" : ""} remaining` : ""
          }.`,
          dueDate: c.submission_deadline,
          href: `/competitions/${c.id}`,
          competitionId: c.id,
        });
      }
    }

    if (["results_pending", "shortlisted", "active"].includes(c.status) && c.result_announcement_date) {
      const days = daysUntil(c.result_announcement_date);
      if (days !== null && days <= 3 && days >= -7) {
        const score = days <= 0 ? 52 : 38;
        items.push({
          id: `res-${c.id}`,
          score,
          level: scoreToLevel(score),
          category: "result",
          title: `Check result announcement — ${c.name}`,
          subtitle: `${c.organizer || "Competition"} • Results`,
          explanation:
            days <= 0
              ? `Results were expected on ${formatDate(c.result_announcement_date)} — verify & record outcome.`
              : `Result announcement expected in ${days} day${days === 1 ? "" : "s"} (${formatDate(c.result_announcement_date)}).`,
          dueDate: c.result_announcement_date,
          href: `/competitions/${c.id}`,
          competitionId: c.id,
        });
      }
    }
  }

  for (const r of rounds) {
    if (!["upcoming", "in_progress"].includes(r.status) || !r.deadline) continue;
    const days = daysUntil(r.deadline);
    if (days === null || days > 14) continue;
    const comp = compMap.get(r.competition_id);
    const { score: urgency, label } = deadlineUrgencyScore(days);
    const score = Math.min(100, urgency + 14);
    items.push({
      id: `rnd-${r.id}`,
      score,
      level: scoreToLevel(score),
      category: "round",
      title: `Round ${r.round_number}: ${r.name}${comp ? ` — ${comp.name}` : ""}`,
      subtitle: `${r.status.replace("_", " ")}`,
      explanation: `Round deadline is ${label} (${formatDate(r.deadline)}).`,
      dueDate: r.deadline,
      href: `/competitions/${r.competition_id}`,
      competitionId: r.competition_id,
    });
  }

  for (const t of tasks) {
    if (t.status === "completed") continue;
    const days = daysUntil(t.due_date);
    const { score: urgency, label } = deadlineUrgencyScore(days);
    const priorityWeights: Record<string, number> = { critical: 30, high: 20, medium: 10, low: 3 };
    const pWeight = priorityWeights[t.priority] ?? 10;
    const blockedPenalty = t.status === "blocked" ? 10 : 0;
    const score = Math.min(100, urgency + pWeight + blockedPenalty);
    if (score < 25 && days === null) continue;

    const comp = t.competition_id ? compMap.get(t.competition_id) : undefined;
    items.push({
      id: `tsk-${t.id}`,
      score,
      level: scoreToLevel(score),
      category: "task",
      title: t.title,
      subtitle: `${t.priority.toUpperCase()} task${comp ? ` • ${comp.name}` : ""}`,
      explanation: `${
        t.due_date ? `Task is ${label} (${formatDate(t.due_date)})` : "No due date set"
      } with ${t.priority} priority.${t.status === "blocked" ? " Currently blocked." : ""}`,
      dueDate: t.due_date,
      href: `/tasks`,
      competitionId: t.competition_id ?? undefined,
    });
  }

  return items.sort((a, b) => b.score - a.score);
}
