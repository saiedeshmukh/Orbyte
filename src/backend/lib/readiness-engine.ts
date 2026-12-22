import type {
  Competition,
  DailyBriefing,
  HackathonBlocker,
  HackathonMilestone,
  HackathonSubmissionState,
  ProjectStage,
  ReadinessBreakdown,
  ReadinessFactor,
  SubmissionChecklistItem,
  Task,
} from "@/types/database";

export const DEFAULT_PROJECT_STAGES: Array<{
  order: number;
  name: string;
  dependencies: string[];
}> = [
  { order: 1, name: "Ideation", dependencies: [] },
  { order: 2, name: "Planning", dependencies: ["Ideation"] },
  { order: 3, name: "Design", dependencies: ["Planning"] },
  { order: 4, name: "Development", dependencies: ["Design"] },
  { order: 5, name: "Testing", dependencies: ["Development"] },
  { order: 6, name: "Documentation", dependencies: ["Development"] },
  { order: 7, name: "Final Submission", dependencies: ["Testing", "Documentation"] },
];

export const SUGGESTED_CHECKLIST_ITEMS: Array<{
  title: string;
  category: SubmissionChecklistItem["category"];
}> = [
  { title: "Finalize GitHub repository & README", category: "code" },
  { title: "Deploy live prototype / demo URL", category: "deployment" },
  { title: "Record demo video / walkthrough", category: "demo" },
  { title: "Prepare pitch deck & architecture slides", category: "documentation" },
  { title: "Verify team & eligibility details on portal", category: "form" },
  { title: "Submit final project link before deadline", category: "form" },
];

export interface GitHubActivitySummary {
  linkedRepoCount: number;
  recentCommitCount: number;
  openPullRequests: number;
  openIssues: number;
  lastCommitAt: string | null;
}

export function computeHackathonReadiness(params: {
  competition: Competition;
  milestones: HackathonMilestone[];
  tasks: Task[];
  stages: ProjectStage[];
  checklist: SubmissionChecklistItem[];
  blockers: HackathonBlocker[];
  submissionState: HackathonSubmissionState | null;
  github: GitHubActivitySummary;
  now?: Date;
}): ReadinessBreakdown {
  const {
    competition,
    milestones,
    tasks,
    stages,
    checklist,
    blockers,
    submissionState,
    github,
    now = new Date(),
  } = params;

  const nowMs = now.getTime();
  const completedRequirements: string[] = [];
  const remainingRequirements: string[] = [];
  const majorBlockers: string[] = [];

  // 1. Milestones (weight 20)
  let milestoneScore: number | null = null;
  let milestoneStatus: ReadinessFactor["status"] = "unknown";
  let milestoneDetail = "No milestones configured yet.";
  if (milestones.length > 0) {
    const done = milestones.filter((m) => m.status === "completed").length;
    const active = milestones.filter((m) => m.status === "in_progress").length;
    const overdue = milestones.filter(
      (m) =>
        m.status !== "completed" &&
        m.due_date &&
        new Date(m.due_date).getTime() < nowMs
    ).length;
    milestoneScore = Math.max(
      0,
      Math.round(((done + active * 0.5) / milestones.length) * 100 - overdue * 10)
    );
    milestoneStatus = overdue > 0 ? "critical" : milestoneScore >= 70 ? "good" : "warning";
    milestoneDetail = `${done}/${milestones.length} completed${overdue > 0 ? `, ${overdue} overdue` : ""}`;
    if (done === milestones.length) {
      completedRequirements.push(`All ${milestones.length} milestones completed`);
    } else {
      remainingRequirements.push(`${milestones.length - done} milestone(s) remaining`);
    }
  } else {
    remainingRequirements.push("Add hackathon milestones & round deadlines");
  }

  // 2. Tasks (weight 25)
  let taskScore: number | null = null;
  let taskStatus: ReadinessFactor["status"] = "unknown";
  let taskDetail = "No tasks linked to this hackathon.";
  const overdueTasks = tasks.filter(
    (t) =>
      t.status !== "completed" &&
      t.due_date &&
      new Date(t.due_date).getTime() < nowMs
  );
  if (tasks.length > 0) {
    const completed = tasks.filter((t) => t.status === "completed").length;
    const inReview = tasks.filter((t) => t.status === "in_review").length;
    const inProgress = tasks.filter((t) => t.status === "in_progress").length;
    const blocked = tasks.filter((t) => t.status === "blocked").length;
    const raw = ((completed + inReview * 0.75 + inProgress * 0.4) / tasks.length) * 100;
    taskScore = Math.max(0, Math.round(raw - overdueTasks.length * 10 - blocked * 5));
    taskStatus =
      overdueTasks.length > 0 || blocked > 0
        ? overdueTasks.length >= 2 || blocked >= 2
          ? "critical"
          : "warning"
        : taskScore >= 70
          ? "good"
          : "warning";
    taskDetail = `${completed}/${tasks.length} completed${overdueTasks.length > 0 ? `, ${overdueTasks.length} overdue` : ""}${blocked > 0 ? `, ${blocked} blocked` : ""}`;
    if (completed === tasks.length) {
      completedRequirements.push(`All ${tasks.length} tasks completed`);
    } else {
      remainingRequirements.push(`${tasks.length - completed} task(s) pending`);
    }
  } else {
    remainingRequirements.push("Break down work into tasks");
  }

  // 3. Project Stages (weight 15)
  let stageScore: number | null = null;
  let stageStatus: ReadinessFactor["status"] = "unknown";
  let stageDetail = "Project stages not initialized.";
  if (stages.length > 0) {
    const avg = Math.round(
      stages.reduce((acc, s) => acc + (s.status === "completed" ? 100 : s.progress || 0), 0) /
        stages.length
    );
    const doneStages = stages.filter((s) => s.status === "completed").length;
    stageScore = avg;
    stageStatus = avg >= 70 ? "good" : avg >= 30 ? "warning" : "critical";
    stageDetail = `${doneStages}/${stages.length} stages completed (${avg}% avg progress)`;
    if (doneStages === stages.length) {
      completedRequirements.push("All project development stages completed");
    } else {
      const nextStage = stages.find((s) => s.status !== "completed");
      if (nextStage) {
        remainingRequirements.push(`Advance "${nextStage.name}" stage`);
      }
    }
  }

  // 4. Submission Checklist (weight 20)
  let checklistScore: number | null = null;
  let checklistStatus: ReadinessFactor["status"] = "unknown";
  let checklistDetail = "No submission checklist items yet.";
  if (checklist.length > 0) {
    const done = checklist.filter((c) => c.is_completed).length;
    checklistScore = Math.round((done / checklist.length) * 100);
    checklistStatus = checklistScore >= 80 ? "good" : checklistScore >= 40 ? "warning" : "critical";
    checklistDetail = `${done}/${checklist.length} checklist items verified`;
    if (done === checklist.length) {
      completedRequirements.push("Submission checklist 100% verified");
    } else {
      remainingRequirements.push(`${checklist.length - done} submission checklist item(s) incomplete`);
    }
  } else {
    remainingRequirements.push("Create or seed submission checklist");
  }

  // 5. Required Documentation & Links (weight 10)
  const docItems = checklist.filter((c) => c.category === "documentation");
  let docScore: number | null = null;
  let docStatus: ReadinessFactor["status"] = "unknown";
  let docDetail = "Project name, description, and docs incomplete.";
  if (docItems.length > 0) {
    const done = docItems.filter((c) => c.is_completed).length;
    docScore = Math.round((done / docItems.length) * 100);
    docStatus = docScore === 100 ? "good" : docScore >= 50 ? "warning" : "critical";
    docDetail = `${done}/${docItems.length} documentation items done`;
  } else {
    const checks = [
      Boolean(competition.project_name?.trim()),
      Boolean(competition.description?.trim()),
      Boolean(competition.deployment_url?.trim() || competition.submission_url?.trim()),
    ];
    const passed = checks.filter(Boolean).length;
    docScore = Math.round((passed / checks.length) * 100);
    docStatus = passed === 3 ? "good" : passed >= 1 ? "warning" : "unknown";
    docDetail = `${passed}/3 project profile fields (name, description, live/submission URL)`;
    if (passed < 3) {
      remainingRequirements.push("Complete project title, description, and submission URL");
    } else {
      completedRequirements.push("Project metadata & links documented");
    }
  }

  // 6. GitHub Activity (weight 10)
  let githubScore: number | null = null;
  let githubStatus: ReadinessFactor["status"] = "unknown";
  let githubDetail = "No GitHub repository linked.";
  if (github.linkedRepoCount > 0) {
    if (github.recentCommitCount > 0) {
      const daysSinceCommit = github.lastCommitAt
        ? (nowMs - new Date(github.lastCommitAt).getTime()) / (1000 * 60 * 60 * 24)
        : 99;
      githubScore = daysSinceCommit <= 7 ? 100 : daysSinceCommit <= 21 ? 75 : 50;
      githubStatus = githubScore >= 75 ? "good" : "warning";
      githubDetail = `${github.linkedRepoCount} repo(s) linked, ${github.recentCommitCount} recent commit(s), ${github.openPullRequests} open PR(s)`;
      completedRequirements.push(`GitHub linked (${github.recentCommitCount} recent commits)`);
    } else {
      githubScore = 40;
      githubStatus = "warning";
      githubDetail = `${github.linkedRepoCount} repo(s) linked, awaiting recent commit sync`;
    }
  } else {
    remainingRequirements.push("Link a GitHub repository for development tracking");
  }

  const factors: ReadinessFactor[] = [
    {
      key: "milestones",
      label: "Timeline Milestones",
      weight: 20,
      score: milestoneScore,
      status: milestoneStatus,
      detail: milestoneDetail,
    },
    {
      key: "tasks",
      label: "Task Execution",
      weight: 25,
      score: taskScore,
      status: taskStatus,
      detail: taskDetail,
    },
    {
      key: "stages",
      label: "Development Stages",
      weight: 15,
      score: stageScore,
      status: stageStatus,
      detail: stageDetail,
    },
    {
      key: "checklist",
      label: "Submission Checklist",
      weight: 20,
      score: checklistScore,
      status: checklistStatus,
      detail: checklistDetail,
    },
    {
      key: "documentation",
      label: "Documentation & Links",
      weight: 10,
      score: docScore,
      status: docStatus,
      detail: docDetail,
    },
    {
      key: "github",
      label: "GitHub Activity",
      weight: 10,
      score: githubScore,
      status: githubStatus,
      detail: githubDetail,
    },
  ];

  const knownFactors = factors.filter((f) => f.score !== null);
  const knownWeight = knownFactors.reduce((acc, f) => acc + f.weight, 0);
  const weightedSum = knownFactors.reduce((acc, f) => acc + (f.score ?? 0) * f.weight, 0);

  const baseScore = knownWeight > 0 ? Math.round(weightedSum / knownWeight) : 0;

  // Apply explicit penalties for open blockers
  const openBlockers = blockers.filter((b) => b.status !== "resolved");
  let blockerPenalty = 0;
  for (const b of openBlockers) {
    if (b.severity === "critical") {
      blockerPenalty += 15;
      majorBlockers.push(`[CRITICAL] ${b.title}`);
    } else if (b.severity === "high") {
      blockerPenalty += 8;
      majorBlockers.push(`[HIGH] ${b.title}`);
    } else {
      blockerPenalty += 3;
    }
  }

  if (overdueTasks.length > 0) {
    majorBlockers.push(`${overdueTasks.length} overdue task(s) need attention`);
  }

  // If final submission is explicitly confirmed as submitted, boost floor to 95 unless critical blockers remain
  let overall = Math.max(0, Math.min(100, baseScore - blockerPenalty));
  if (submissionState?.state === "submitted" && openBlockers.filter((b) => b.severity === "critical").length === 0) {
    overall = Math.max(overall, 95);
    completedRequirements.unshift("Final submission confirmed as Submitted");
  } else if (submissionState?.state === "submission_ready") {
    completedRequirements.unshift("Marked Submission Ready (awaiting final portal submit)");
  }

  // Remaining time calculation
  let targetDeadline = competition.submission_deadline;
  if (!targetDeadline && milestones.length > 0) {
    const upcoming = milestones
      .filter((m) => m.status !== "completed" && m.due_date)
      .sort((a, b) => new Date(a.due_date!).getTime() - new Date(b.due_date!).getTime());
    if (upcoming[0]?.due_date) targetDeadline = upcoming[0].due_date;
  }

  const timeRemainingHours = targetDeadline
    ? Math.round((new Date(targetDeadline).getTime() - nowMs) / (1000 * 60 * 60))
    : null;

  const hasCriticalBlocker = openBlockers.some((b) => b.severity === "critical");
  let statusLabel: ReadinessBreakdown["status_label"] = "On Track";
  if (knownWeight < 35) {
    statusLabel = "Early Setup";
  } else if (
    overall < 45 ||
    hasCriticalBlocker ||
    (timeRemainingHours !== null && timeRemainingHours >= 0 && timeRemainingHours <= 48 && overall < 70)
  ) {
    statusLabel = "At Risk";
  } else if (overall < 75 || overdueTasks.length > 0) {
    statusLabel = "Needs Attention";
  }

  const unknownNames = factors.filter((f) => f.score === null).map((f) => f.label);
  const explanationParts = [
    `Calculated from ${knownFactors.length}/${factors.length} active signals (${knownWeight}% weight).`,
  ];
  if (blockerPenalty > 0) {
    explanationParts.push(`-${blockerPenalty} pts penalty from ${openBlockers.length} open blocker(s).`);
  }
  if (unknownNames.length > 0) {
    explanationParts.push(`Incomplete setup: ${unknownNames.join(", ")}.`);
  }

  return {
    overall_score: overall,
    known_weight_pct: knownWeight,
    status_label: statusLabel,
    explanation: explanationParts.join(" "),
    factors,
    completed_requirements: completedRequirements,
    remaining_requirements: remainingRequirements,
    major_blockers: majorBlockers,
    time_remaining_hours: timeRemainingHours,
  };
}

export function generateDailyBriefing(params: {
  competition: Competition;
  readiness: ReadinessBreakdown;
  milestones: HackathonMilestone[];
  tasks: Task[];
  blockers: HackathonBlocker[];
  now?: Date;
}): DailyBriefing {
  const { competition, readiness, milestones, tasks, blockers, now = new Date() } = params;
  const nowMs = now.getTime();
  const in72hMs = nowMs + 72 * 60 * 60 * 1000;

  const deadlinesNext72h: string[] = [];
  for (const m of milestones) {
    if (m.status === "completed" || !m.due_date) continue;
    const dueMs = new Date(m.due_date).getTime();
    if (dueMs <= in72hMs) {
      const hrs = Math.round((dueMs - nowMs) / (1000 * 60 * 60));
      deadlinesNext72h.push(
        hrs < 0 ? `${m.name} (overdue by ${Math.abs(hrs)}h)` : `${m.name} (in ${hrs}h)`
      );
    }
  }

  if (competition.submission_deadline) {
    const subMs = new Date(competition.submission_deadline).getTime();
    if (subMs <= in72hMs) {
      const hrs = Math.round((subMs - nowMs) / (1000 * 60 * 60));
      deadlinesNext72h.push(
        hrs < 0
          ? `Final Submission Deadline (passed ${Math.abs(hrs)}h ago)`
          : `Final Submission Deadline (in ${hrs}h)`
      );
    }
  }

  const openBlockers = blockers.filter((b) => b.status !== "resolved");
  const criticalBlockers = openBlockers
    .filter((b) => b.severity === "critical" || b.severity === "high")
    .map((b) => `[${b.severity.toUpperCase()}] ${b.title}`);

  const pendingTasks = tasks
    .filter((t) => t.status !== "completed")
    .sort((a, b) => {
      const prioRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
      return (prioRank[a.priority] ?? 3) - (prioRank[b.priority] ?? 3);
    });

  const priorities = pendingTasks
    .slice(0, 3)
    .map((t) => `${t.title} (${t.priority.toUpperCase()}${t.due_date ? `, due ${t.due_date.slice(0, 10)}` : ""})`);

  let recommendedNextAction = "Review submission checklist and assign remaining tasks.";
  if (criticalBlockers.length > 0) {
    recommendedNextAction = `Resolve critical blocker first: ${openBlockers[0].title}`;
  } else if (deadlinesNext72h.length > 0) {
    recommendedNextAction = `Focus on imminent deadline: ${deadlinesNext72h[0]}`;
  } else if (pendingTasks.length > 0) {
    recommendedNextAction = `Execute highest-priority task: ${pendingTasks[0].title}`;
  } else if (readiness.remaining_requirements.length > 0) {
    recommendedNextAction = readiness.remaining_requirements[0];
  }

  const headline = `${competition.name} — ${readiness.overall_score}% Readiness (${readiness.status_label})`;
  const summary = `${pendingTasks.length} open task(s), ${openBlockers.length} open blocker(s), ${deadlinesNext72h.length} deadline(s) within 72h.`;

  return {
    generated_at: now.toISOString(),
    headline,
    summary,
    priorities,
    deadlines_next_72h: deadlinesNext72h,
    critical_blockers: criticalBlockers,
    recommended_next_action: recommendedNextAction,
  };
}
