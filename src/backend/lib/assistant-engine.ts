import crypto from "crypto";
import { getDb } from "@/backend/lib/mongodb";
import { computeSmartPriorities } from "@/backend/lib/priority-engine";
import { decryptToken, fetchGitHubRepoDetail } from "@/backend/lib/github";
import { fetchPublicUnstopOpportunities } from "@/backend/lib/unstop";
import { logActivity } from "@/backend/lib/activity";
import { daysUntil, formatDate } from "@/shared/lib/utils";
import {
  computeHackathonReadiness,
  generateDailyBriefing,
} from "@/backend/lib/readiness-engine";
import type {
  CalendarEvent,
  Competition,
  HackathonBlocker,
  HackathonMilestone,
  HackathonSubmissionState,
  Profile,
  ProjectStage,
  Round,
  SubmissionChecklistItem,
  Task,
  TaskPriority,
  TaskStatus,
  WorkspaceMember,
} from "@/types/database";

export interface AssistantContextState {
  lastTaskId?: string | null;
  lastCompetitionId?: string | null;
  selectedCompetitionId?: string | null;
  lastTopic?: string | null;
}

export interface PendingConfirmation {
  type: "delete_task" | "create_calendar_event" | "create_plan_tasks";
  summary: string;
  payload: Record<string, unknown>;
}

export interface AssistantResponsePayload {
  answer: string;
  toolExecuted?: string;
  actionResult?: {
    ok: boolean;
    label: string;
  };
  pendingConfirmation?: PendingConfirmation;
  insights?: string[];
  contextPatch?: AssistantContextState;
}

function parseDateExpression(text: string): string | null {
  const lower = text.toLowerCase();
  const now = new Date();

  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) return `${iso[1]}T12:00:00.000Z`;

  if (/\btoday\b/.test(lower)) {
    return `${now.toISOString().slice(0, 10)}T12:00:00.000Z`;
  }
  if (/\btomorrow\b/.test(lower)) {
    const d = new Date(now.getTime() + 86400000);
    return `${d.toISOString().slice(0, 10)}T12:00:00.000Z`;
  }
  if (/\bnext week\b/.test(lower)) {
    const d = new Date(now.getTime() + 7 * 86400000);
    return `${d.toISOString().slice(0, 10)}T12:00:00.000Z`;
  }
  return null;
}

function parsePriority(text: string): TaskPriority | null {
  const lower = text.toLowerCase();
  if (/\bcritical\b|\burgent\b/.test(lower)) return "critical";
  if (/\bhigh\b/.test(lower)) return "high";
  if (/\bmedium\b|\bnormal\b/.test(lower)) return "medium";
  if (/\blow\b/.test(lower)) return "low";
  return null;
}

function parseStatus(text: string): TaskStatus | null {
  const lower = text.toLowerCase();
  if (/\bcompleted?\b|\bdone\b|\bfinish(?:ed)?\b/.test(lower)) return "completed";
  if (/\bin progress\b|\bworking\b|\bstarted\b/.test(lower)) return "in_progress";
  if (/\bin review\b|\breview\b/.test(lower)) return "in_review";
  if (/\bblocked\b/.test(lower)) return "blocked";
  if (/\bto\s*do\b|\bpending\b|\bopen\b/.test(lower)) return "todo";
  return null;
}

function findMatchingMember(
  text: string,
  members: WorkspaceMember[],
  profileMap: Map<string, Profile>
): { member?: WorkspaceMember; profile?: Profile; ambiguous?: string[] } {
  const lower = text.toLowerCase();
  const matches: { member: WorkspaceMember; profile: Profile }[] = [];

  for (const m of members) {
    const p = profileMap.get(m.user_id);
    if (!p) continue;
    const full = (p.full_name || "").toLowerCase();
    const first = full.split(/\s+/)[0];
    const emailPrefix = p.email.split("@")[0].toLowerCase();
    if (
      (full && lower.includes(full)) ||
      (first && first.length >= 2 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower)) ||
      (emailPrefix && lower.includes(emailPrefix))
    ) {
      matches.push({ member: m, profile: p });
    }
  }

  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    return {
      ambiguous: matches.map((x) => x.profile.full_name || x.profile.email),
    };
  }
  return {};
}

export async function runAssistantCommand(params: {
  workspaceId: string;
  userId: string;
  userRole: string;
  question: string;
  rulebookText?: string;
  context?: AssistantContextState;
  confirmedAction?: PendingConfirmation;
}): Promise<AssistantResponsePayload> {
  const { workspaceId, userId, userRole, question, rulebookText, context, confirmedAction } = params;
  const db = await getDb();

  // Execute confirmed consequential action first
  if (confirmedAction) {
    if (confirmedAction.type === "delete_task") {
      if (!["admin", "owner"].includes(userRole)) {
        const taskDoc = await db
          .collection("tasks")
          .findOne({ id: confirmedAction.payload.taskId, workspace_id: workspaceId });
        if (!taskDoc || taskDoc.created_by !== userId) {
          return {
            answer: "Authorization denied: Only workspace admins or the task creator can delete this task.",
            actionResult: { ok: false, label: "Permission denied" },
          };
        }
      }
      const taskId = String(confirmedAction.payload.taskId);
      await db.collection("tasks").deleteOne({ id: taskId, workspace_id: workspaceId });
      await db.collection("calendar_events").deleteMany({ task_id: taskId });
      return {
        answer: `Deleted task **${String(confirmedAction.payload.title)}** from your workspace.`,
        toolExecuted: "delete_task",
        actionResult: { ok: true, label: "Task deleted" },
      };
    }

    if (confirmedAction.type === "create_calendar_event") {
      const now = new Date().toISOString();
      const evDoc = {
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: null,
        round_id: null,
        task_id: null,
        title: String(confirmedAction.payload.title),
        description: "Created by ORBYTE Assistant",
        category: "other",
        start_at: String(confirmedAction.payload.start_at),
        end_at: null,
        all_day: true,
        location_or_url: null,
        source: "assistant",
        shared_with_team: true,
        reminder_days: [7, 3, 1, 0],
        status: "active",
        created_by: userId,
        created_at: now,
        updated_at: now,
      };
      await db.collection("calendar_events").insertOne(evDoc);
      return {
        answer: `Added **${evDoc.title}** to your Calendar for **${formatDate(evDoc.start_at)}**.`,
        toolExecuted: "create_calendar_event",
        actionResult: { ok: true, label: "Calendar event created" },
      };
    }

    if (confirmedAction.type === "create_plan_tasks") {
      const compId = String(confirmedAction.payload.competition_id || "");
      const items = Array.isArray(confirmedAction.payload.tasks)
        ? (confirmedAction.payload.tasks as Array<{ title: string; priority?: TaskPriority; due_date?: string | null }>)
        : [];
      if (items.length === 0) {
        return { answer: "No tasks were included in the plan." };
      }
      const now = new Date().toISOString();
      const insertedTitles: string[] = [];
      for (const item of items) {
        const id = crypto.randomUUID();
        const title = String(item.title || "").trim();
        if (!title) continue;
        await db.collection("tasks").insertOne({
          id,
          workspace_id: workspaceId,
          competition_id: compId || null,
          round_id: null,
          milestone_id: null,
          depends_on: [],
          title,
          description: "Generated via ORBYTE Hackathon Command Center plan",
          assigned_to: null,
          priority: item.priority || "high",
          start_date: null,
          due_date: item.due_date || null,
          status: "todo",
          completed_by: null,
          created_by: userId,
          completed_at: null,
          created_at: now,
          updated_at: now,
        });
        if (item.due_date) {
          await db.collection("calendar_events").insertOne({
            id: crypto.randomUUID(),
            workspace_id: workspaceId,
            competition_id: compId || null,
            round_id: null,
            milestone_id: null,
            task_id: id,
            title: `Task: ${title}`,
            description: null,
            category: "task_deadline",
            start_at: item.due_date,
            end_at: null,
            all_day: true,
            location_or_url: "",
            created_by: userId,
            created_at: now,
            updated_at: now,
          });
        }
        insertedTitles.push(title);
      }

      await logActivity({
        workspaceId,
        userId,
        entityType: "task",
        entityId: compId || workspaceId,
        action: "plan_tasks_created",
        summary: `Created ${insertedTitles.length} planned task(s) via ORBYTE AI`,
      });

      return {
        answer: `Created **${insertedTitles.length} tasks** for your hackathon:\n${insertedTitles.map((t) => `- ${t}`).join("\n")}`,
        toolExecuted: "create_plan_tasks",
        actionResult: { ok: true, label: `${insertedTitles.length} tasks created` },
        contextPatch: compId ? { lastCompetitionId: compId } : undefined,
      };
    }
  }

  // Load workspace records scoped to workspaceId
  const [competitions, rounds, tasks, rawMembers, allCalendar, allUnstop, activities] = await Promise.all([
    db.collection("competitions").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<Competition[]>,
    db.collection("rounds").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<Round[]>,
    db.collection("tasks").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<Task[]>,
    db.collection("workspace_members").find({ workspace_id: workspaceId, status: "active" }).toArray() as unknown as Promise<WorkspaceMember[]>,
    db.collection("calendar_events").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<CalendarEvent[]>,
    db.collection("unstop_events").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<Record<string, unknown>[]>,
    db.collection("activity_logs").find({ workspace_id: workspaceId }).sort({ created_at: -1 }).limit(8).toArray(),
  ]);

  const calendarEvents = allCalendar.filter((ev) => ev.shared_with_team !== false || ev.created_by === userId);
  const unstopEvents = allUnstop.filter((ev) => ev.shared_with_team !== false || ev.created_by === userId);

  const userIds = rawMembers.map((m) => m.user_id);
  const profiles = (await db
    .collection("users")
    .find({ id: { $in: userIds } }, { projection: { password_hash: 0 } })
    .toArray()) as unknown as Profile[];
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  // Proactive insights (computed from real records)
  const insights: string[] = [];
  const overdueTasks = tasks.filter((t) => t.status !== "completed" && t.due_date && (daysUntil(t.due_date) ?? 0) < 0);
  if (overdueTasks.length > 0) {
    insights.push(`${overdueTasks.length} overdue task${overdueTasks.length > 1 ? "s" : ""} need attention`);
  }
  const urgentComps = competitions.filter((c) => {
    const d = daysUntil(c.submission_deadline);
    return d !== null && d >= 0 && d <= 3 && !["completed", "rejected"].includes(c.status);
  });
  if (urgentComps.length > 0) {
    insights.push(`${urgentComps[0].name} submission is due in ${daysUntil(urgentComps[0].submission_deadline)}d`);
  }

  const q = question.trim();
  const lower = q.toLowerCase();

  // 0. Natural greeting
  if (/^(hi|hello|hey|yo|sup|good\s+(morning|afternoon|evening))[\s!.,?]*$/i.test(lower)) {
    const activeCount = competitions.filter((c) =>
      ["registered", "active", "shortlisted", "finalist"].includes(c.status)
    ).length;
    const pendingCount = tasks.filter((t) => t.status !== "completed").length;
    return {
      answer: `Hey! Your workspace currently has **${activeCount} active competition${activeCount === 1 ? "" : "s"}** and **${pendingCount} pending task${pendingCount === 1 ? "" : "s"}**.\n\nWhat would you like to check, assign, or prioritize?`,
      insights,
    };
  }

  // 1. Rulebook analysis
  if (rulebookText && rulebookText.trim().length > 20) {
    const lines = rulebookText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const deadlineLines = lines.filter((l) => /deadline|submit|submission|date|round|phase|schedule|due/i.test(l));
    const ruleLines = lines.filter((l) => /eligib|team|size|prize|judge|criteria|must|require|deliverable|github|deck|video/i.test(l));
    return {
      answer: [
        "**Rulebook Analysis:**",
        deadlineLines.length > 0
          ? `**Dates & Milestones (${deadlineLines.length}):**\n${deadlineLines.slice(0, 5).map((l) => `- ${l}`).join("\n")}`
          : "- No explicit deadline lines found.",
        ruleLines.length > 0
          ? `**Requirements & Eligibility (${ruleLines.length}):**\n${ruleLines.slice(0, 6).map((l) => `- ${l}`).join("\n")}`
          : "- No explicit requirement lines found.",
      ].join("\n\n"),
      insights,
    };
  }

  // 2. Delete Task (requires confirmation + authorization)
  if (/^(delete|remove)\s+(the\s+)?task\b/i.test(lower)) {
    const targetName = q.replace(/^(delete|remove)\s+(the\s+)?task\s*/i, "").trim().toLowerCase();
    const matched = tasks.find((t) => t.title.toLowerCase().includes(targetName)) ||
      (context?.lastTaskId ? tasks.find((t) => t.id === context.lastTaskId) : undefined);
    if (!matched) {
      return { answer: "I couldn't find a matching task to delete. Please specify the exact task title.", insights };
    }
    if (!["admin", "owner"].includes(userRole) && matched.created_by !== userId) {
      return {
        answer: `You are not authorized to delete **${matched.title}** (only workspace admins or the task creator can delete it).`,
        actionResult: { ok: false, label: "Unauthorized" },
        insights,
      };
    }
    return {
      answer: `Please confirm if you want me to permanently delete **${matched.title}**.`,
      pendingConfirmation: {
        type: "delete_task",
        summary: `Delete task "${matched.title}"`,
        payload: { taskId: matched.id, title: matched.title },
      },
      insights,
    };
  }

  // 3. Create / Assign Task via Natural Language
  // e.g. "Assign the backend authentication task to Rahul with high priority and a deadline of tomorrow"
  // or "Create task Pitch Deck assigned to Saie due tomorrow"
  const isCreateOrAssign =
    /^(create|add|new|assign)\s+(a\s+)?(the\s+)?/i.test(lower) &&
    (/\btask\b/i.test(lower) || /\bto\s+[a-z]/i.test(lower)) &&
    !lower.startsWith("who is") &&
    !lower.includes("assigned to each");

  if (isCreateOrAssign) {
    const memberMatch = findMatchingMember(q, rawMembers, profileMap);
    if (memberMatch.ambiguous) {
      return {
        answer: `Multiple team members matched (${memberMatch.ambiguous.join(", ")}). Please specify the full name or email.`,
        insights,
      };
    }

    const priority = parsePriority(q) || "medium";
    const dueDate = parseDateExpression(q);

    // Extract clean task title
    let title = q
      .replace(/^(create|add|new|assign)\s+(a\s+)?(the\s+)?(task\s+)?/i, "")
      .replace(/\bwith\s+(critical|high|medium|low)\s+priority\b/gi, "")
      .replace(/\b(and\s+)?(a\s+)?(deadline\s+of|due\s+on|due)\s+(today|tomorrow|next week|20\d{2}-\d{2}-\d{2})\b/gi, "")
      .replace(/\b(assigned\s+)?to\s+[a-z0-9._@-]+/i, "")
      .replace(/\btask\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!title || title.length < 2) {
      return {
        answer: "What should the task title be? (Example: `Assign the API testing task to Alex with high priority due tomorrow`)",
        insights,
      };
    }

    // Check if user is updating an existing task with the same title
    const existingTask = tasks.find((t) => t.title.toLowerCase() === title.toLowerCase());
    const now = new Date().toISOString();

    if (existingTask) {
      const updates: Record<string, unknown> = { updated_at: now };
      if (memberMatch.member) updates.assigned_to = memberMatch.member.user_id;
      if (parsePriority(q)) updates.priority = priority;
      if (dueDate) updates.due_date = dueDate;
      await db.collection("tasks").updateOne({ id: existingTask.id }, { $set: updates });
      const assigneeName = memberMatch.profile
        ? memberMatch.profile.full_name || memberMatch.profile.email
        : "unassigned";
      return {
        answer: `Updated existing task **${existingTask.title}** → Assigned to **${assigneeName}**, priority **${priority}**${dueDate ? `, due **${formatDate(dueDate)}**` : ""}.`,
        toolExecuted: "update_task",
        actionResult: { ok: true, label: `Updated "${existingTask.title}"` },
        contextPatch: { lastTaskId: existingTask.id, lastTopic: "tasks" },
        insights,
      };
    }

    const taskId = crypto.randomUUID();
    const assignedTo = memberMatch.member?.user_id ?? null;
    const newTask = {
      id: taskId,
      workspace_id: workspaceId,
      competition_id: context?.lastCompetitionId ?? null,
      round_id: null,
      title,
      description: null,
      assigned_to: assignedTo,
      priority,
      start_date: null,
      due_date: dueDate,
      status: "todo" as TaskStatus,
      completed_at: null,
      completed_by: null,
      created_by: userId,
      created_at: now,
      updated_at: now,
    };
    await db.collection("tasks").insertOne(newTask);

    if (dueDate) {
      await db.collection("calendar_events").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: newTask.competition_id,
        round_id: null,
        task_id: taskId,
        title: `Task: ${title}`,
        description: null,
        category: "task_deadline",
        start_at: dueDate,
        end_at: null,
        all_day: true,
        location_or_url: "",
        created_by: userId,
        created_at: now,
        updated_at: now,
      });
    }

    if (assignedTo && assignedTo !== userId) {
      await db.collection("notifications").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        user_id: assignedTo,
        competition_id: newTask.competition_id,
        round_id: null,
        task_id: taskId,
        type: "task_assigned",
        title: "New Task Assigned",
        message: `You were assigned "${title}".`,
        is_read: false,
        created_at: now,
      });
    }

    await logActivity({
      workspaceId,
      userId,
      entityType: "task",
      entityId: taskId,
      action: "assistant_task_created",
      summary: `ORBYTE AI created task "${title}"`,
    });

    const assigneeLabel = memberMatch.profile
      ? memberMatch.profile.full_name || memberMatch.profile.email
      : "Unassigned";

    return {
      answer: `Created task **${title}**\n- **Assignee:** ${assigneeLabel}\n- **Priority:** ${priority}\n- **Due:** ${dueDate ? formatDate(dueDate) : "Not set"}`,
      toolExecuted: "create_task",
      actionResult: { ok: true, label: `Created "${title}"` },
      contextPatch: { lastTaskId: taskId, lastTopic: "tasks" },
      insights,
    };
  }

  // 4. Update Task Status / Priority / Due Date (including follow-up "mark it completed")
  if (
    /^(mark|set|update|change|complete|finish)\b/i.test(lower) &&
    (parseStatus(q) || parsePriority(q) || parseDateExpression(q))
  ) {
    const cleanQuery = lower
      .replace(/^(mark|set|update|change|complete|finish)\s+/i, "")
      .replace(/\b(as|to|status|priority|due\s*date|on|the|task|it|this)\b/gi, " ")
      .replace(/\b(completed?|done|in progress|in review|blocked|todo|critical|high|medium|low|today|tomorrow|next week)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    const targetTask =
      (cleanQuery.length >= 2
        ? tasks.find((t) => t.title.toLowerCase().includes(cleanQuery))
        : undefined) ||
      (context?.lastTaskId ? tasks.find((t) => t.id === context.lastTaskId) : undefined);

    if (!targetTask) {
      return {
        answer: "Which task would you like to update? Please include part of the task name.",
        insights,
      };
    }

    const newStatus = parseStatus(q);
    const newPriority = parsePriority(q);
    const newDue = parseDateExpression(q);
    const now = new Date().toISOString();
    const updates: Record<string, unknown> = { updated_at: now };

    if (newStatus) {
      updates.status = newStatus;
      updates.completed_at = newStatus === "completed" ? now : null;
      updates.completed_by = newStatus === "completed" ? userId : null;
    }
    if (newPriority) updates.priority = newPriority;
    if (newDue) updates.due_date = newDue;

    await db.collection("tasks").updateOne({ id: targetTask.id }, { $set: updates });

    const changes: string[] = [];
    if (newStatus) changes.push(`status → **${newStatus.replace("_", " ")}**`);
    if (newPriority) changes.push(`priority → **${newPriority}**`);
    if (newDue) changes.push(`due → **${formatDate(newDue)}**`);

    return {
      answer: `Updated **${targetTask.title}** (${changes.join(", ")}).`,
      toolExecuted: "update_task",
      actionResult: { ok: true, label: `Updated "${targetTask.title}"` },
      contextPatch: { lastTaskId: targetTask.id, lastTopic: "tasks" },
      insights,
    };
  }

  // 5. Schedule Calendar Event (with confirmation)
  if (/^(schedule|add calendar|create event)\b/i.test(lower)) {
    const dt = parseDateExpression(q) || new Date().toISOString();
    const title = q
      .replace(/^(schedule|add calendar event|add calendar|create event)\s*/i, "")
      .replace(/\b(on|for)?\s*(today|tomorrow|next week|20\d{2}-\d{2}-\d{2})\b/gi, "")
      .trim() || "Team Sync";
    return {
      answer: `Confirm adding **${title}** to your Calendar on **${formatDate(dt)}**?`,
      pendingConfirmation: {
        type: "create_calendar_event",
        summary: `Add "${title}" on ${formatDate(dt)}`,
        payload: { title, start_at: dt },
      },
      insights,
    };
  }

  // 6. GitHub Activity Query (live API + DB)
  if (lower.includes("github") || lower.includes("commit") || lower.includes("pull request") || /\bpr\b|\bprs\b|issue/i.test(lower)) {
    const ghConn = await db.collection("github_connections").findOne({ user_id: userId });
    const importedRepos = await db
      .collection("workspace_repositories")
      .find({ workspace_id: workspaceId })
      .toArray();
    const visibleRepos = importedRepos.filter(
      (r) => !r.is_private || r.imported_by_user_id === userId || r.shared_with_team === true
    );

    if (!ghConn || ghConn.status !== "connected" || typeof ghConn.access_token !== "string") {
      return {
        answer:
          "Your GitHub account is not connected yet. Connect GitHub in **Integrations → GitHub** to inspect commits, pull requests, and issues.",
        insights,
      };
    }

    if (visibleRepos.length === 0) {
      return {
        answer: `GitHub is connected as **@${ghConn.github_login}**, but no repositories are imported into this workspace yet. Import repositories under **Integrations → GitHub**.`,
        insights,
      };
    }

    const token = decryptToken(ghConn.access_token);
    const summaries: string[] = [];
    for (const r of visibleRepos.slice(0, 3)) {
      const detail = await fetchGitHubRepoDetail(token, String(r.repo_full_name));
      if (detail.ok && detail.detail) {
        const openPRs = detail.detail.pullRequests.filter((p) => p.state === "open").length;
        const openIssues = detail.detail.issues.filter((i) => i.state === "open").length;
        const latestCommit = detail.detail.commits[0];
        summaries.push(
          `- **${r.repo_full_name}**: ${openPRs} open PR(s), ${openIssues} open issue(s)` +
            (latestCommit ? ` — Latest: \`${latestCommit.sha}\` ${latestCommit.message}` : "")
        );
      }
    }

    return {
      answer:
        summaries.length > 0
          ? `**GitHub Activity (@${ghConn.github_login}):**\n${summaries.join("\n")}`
          : "Could not fetch live repository details right now.",
      contextPatch: { lastTopic: "github" },
      insights,
    };
  }

  // 7. Who is responsible for <task> / Pending tasks / Completed this week
  if (lower.includes("responsible") || lower.includes("who is doing") || lower.includes("assigned to")) {
    const clean = lower.replace(/.*(responsible for|assigned to)\s*/i, "").replace(/\?$/, "").trim();
    const match = tasks.find((t) => clean && t.title.toLowerCase().includes(clean));
    if (match) {
      const p = match.assigned_to ? profileMap.get(match.assigned_to) : null;
      return {
        answer: `**${match.title}** is assigned to **${p ? p.full_name || p.email : "Unassigned"}** (Status: **${match.status}**, Priority: **${match.priority}**${match.due_date ? `, Due: ${formatDate(match.due_date)}` : ""}).`,
        contextPatch: { lastTaskId: match.id, lastTopic: "tasks" },
        insights,
      };
    }
  }

  if (lower.includes("most pending") || lower.includes("workload") || lower.includes("team progress") || lower.includes("everyone working on")) {
    const rows = rawMembers.map((m) => {
      const p = profileMap.get(m.user_id);
      const name = p?.full_name || p?.email || "Member";
      const mTasks = tasks.filter((t) => t.assigned_to === m.user_id);
      const done = mTasks.filter((t) => t.status === "completed").length;
      const pending = mTasks.length - done;
      return { name, total: mTasks.length, done, pending };
    });
    rows.sort((a, b) => b.pending - a.pending);
    if (rows.length === 0) return { answer: "No team members found in this workspace.", insights };
    const top = rows[0];
    return {
      answer: [
        `**Team Progress & Workload (${rows.length} members):**`,
        ...rows.map((r) => `- **${r.name}**: ${r.done}/${r.total} completed (${r.pending} pending)`),
        top.pending > 0 ? `\nHighest pending workload: **${top.name}** (${top.pending} pending).` : "",
      ]
        .filter(Boolean)
        .join("\n"),
      contextPatch: { lastTopic: "team" },
      insights,
    };
  }

  if (lower.includes("completed this week") || lower.includes("finished this week")) {
    const weekAgo = Date.now() - 7 * 86400000;
    const doneWeek = tasks.filter(
      (t) => t.status === "completed" && t.completed_at && new Date(t.completed_at).getTime() >= weekAgo
    );
    if (doneWeek.length === 0) {
      return { answer: "No tasks have been marked completed in the last 7 days.", insights };
    }
    return {
      answer: `**Completed This Week (${doneWeek.length}):**\n${doneWeek
        .map((t) => `- **${t.title}** (${formatDate(t.completed_at)})`)
        .join("\n")}`,
      insights,
    };
  }

  if (lower.includes("pending task") || lower.includes("show me all tasks") || lower.includes("finish today")) {
    const pending = tasks.filter((t) => t.status !== "completed");
    if (pending.length === 0) {
      return { answer: "All tasks in this workspace are completed!", insights };
    }
    return {
      answer: `**Pending Tasks (${pending.length}):**\n${pending
        .slice(0, 8)
        .map((t) => {
          const p = t.assigned_to ? profileMap.get(t.assigned_to) : null;
          return `- **${t.title}** [${t.priority}] — ${p ? p.full_name || p.email : "Unassigned"}${t.due_date ? ` (Due ${formatDate(t.due_date)})` : ""}`;
        })
        .join("\n")}`,
      contextPatch: { lastTaskId: pending[0]?.id, lastTopic: "tasks" },
      insights,
    };
  }

  // 8. Nearest Deadline / Calendar / Priorities
  if (lower.includes("nearest") || lower.includes("closest") || lower.includes("deadline")) {
    const deadlines: { label: string; date: string; days: number }[] = [];
    for (const c of competitions) {
      if (["completed", "rejected"].includes(c.status)) continue;
      for (const [kind, d] of [["Registration", c.registration_date], ["Submission", c.submission_deadline]] as const) {
        const diff = daysUntil(d);
        if (d && diff !== null && diff >= 0) deadlines.push({ label: `${c.name} (${kind})`, date: d, days: diff });
      }
    }
    for (const u of unstopEvents) {
      const dt = (u.event_date || u.registration_deadline) as string | null;
      const diff = daysUntil(dt);
      if (dt && diff !== null && diff >= 0) deadlines.push({ label: `${String(u.title)} (Unstop)`, date: dt, days: diff });
    }
    for (const ev of calendarEvents) {
      const diff = daysUntil(ev.start_at);
      if (ev.status !== "cancelled" && diff !== null && diff >= 0) {
        deadlines.push({ label: ev.title, date: ev.start_at, days: diff });
      }
    }
    deadlines.sort((a, b) => a.days - b.days);
    if (deadlines.length === 0) {
      return { answer: "No upcoming deadlines are recorded in this workspace.", insights };
    }
    return {
      answer: `**Nearest Deadlines:**\n${deadlines
        .slice(0, 5)
        .map((d, i) => `${i + 1}. **${d.label}** — ${formatDate(d.date)} (${d.days === 0 ? "Today" : `in ${d.days}d`})`)
        .join("\n")}`,
      insights,
    };
  }

  if (lower.includes("today") || lower.includes("tomorrow") || lower.includes("priorit") || lower.includes("attention")) {
    const priorities = computeSmartPriorities({ competitions, rounds, tasks }).slice(0, 5);
    if (priorities.length === 0) {
      return { answer: "No urgent priorities right now. Your workspace is clear.", insights };
    }
    return {
      answer: `**Recommended Priorities:**\n${priorities
        .map((p, i) => `${i + 1}. **[${p.level.toUpperCase()}] ${p.title}** — ${p.explanation}`)
        .join("\n")}`,
      insights,
    };
  }

  // 8b. Command Center Readiness, Blockers, Daily Briefing & Hackathon Planning
  const targetCompId = context?.selectedCompetitionId || context?.lastCompetitionId;
  const wantsReadinessOrPlan =
    /\b(readiness|blocker|briefing|checklist|milestone|stage|submission|command center)\b/i.test(lower) ||
    (/\b(plan|break down|next steps?|roadmap)\b/i.test(lower) && (Boolean(targetCompId) || /\bhackathon|competition|project\b/i.test(lower)));

  if (wantsReadinessOrPlan) {
    const targetComp =
      (targetCompId ? competitions.find((c) => c.id === targetCompId) : undefined) ||
      competitions.find((c) => lower.includes(c.name.toLowerCase())) ||
      competitions.find((c) => ["active", "registered", "shortlisted", "finalist"].includes(c.status)) ||
      competitions[0];

    if (!targetComp) {
      return {
        answer: "No competitions exist in this workspace yet. Add or track a competition first, then open **Command Center**.",
        insights,
      };
    }

    const [ccMilestones, ccStages, ccChecklist, ccBlockers, ccSubmission, ccRepos] = await Promise.all([
      db.collection("hackathon_milestones").find({ workspace_id: workspaceId, competition_id: targetComp.id }, { projection: { _id: 0 } }).toArray() as unknown as Promise<HackathonMilestone[]>,
      db.collection("project_stages").find({ workspace_id: workspaceId, competition_id: targetComp.id }, { projection: { _id: 0 } }).toArray() as unknown as Promise<ProjectStage[]>,
      db.collection("submission_checklist").find({ workspace_id: workspaceId, competition_id: targetComp.id }, { projection: { _id: 0 } }).toArray() as unknown as Promise<SubmissionChecklistItem[]>,
      db.collection("hackathon_blockers").find({ workspace_id: workspaceId, competition_id: targetComp.id }, { projection: { _id: 0 } }).toArray() as unknown as Promise<HackathonBlocker[]>,
      db.collection("hackathon_submissions").findOne({ workspace_id: workspaceId, competition_id: targetComp.id }, { projection: { _id: 0 } }) as unknown as Promise<HackathonSubmissionState | null>,
      db.collection("competition_repositories").find({ workspace_id: workspaceId, competition_id: targetComp.id }, { projection: { _id: 0 } }).toArray(),
    ]);

    const compTasks = tasks.filter((t) => t.competition_id === targetComp.id);
    const readiness = computeHackathonReadiness({
      competition: targetComp,
      milestones: ccMilestones,
      tasks: compTasks,
      stages: ccStages,
      checklist: ccChecklist,
      blockers: ccBlockers,
      submissionState: ccSubmission,
      github: {
        linkedRepoCount: ccRepos.length,
        recentCommitCount: ccRepos.length > 0 ? 1 : 0,
        openPullRequests: 0,
        openIssues: 0,
        lastCommitAt: null,
      },
    });
    const briefing = generateDailyBriefing({
      competition: targetComp,
      readiness,
      milestones: ccMilestones,
      tasks: compTasks,
      blockers: ccBlockers,
    });

    // If user asked for a plan / task breakdown, propose tasks for explicit approval
    if (/\b(plan|break down|next steps?|roadmap)\b/i.test(lower)) {
      const dueFallback = targetComp.submission_deadline || new Date(Date.now() + 2 * 86400000).toISOString();
      const suggestedTasks: Array<{ title: string; priority: TaskPriority; due_date: string }> = [];

      for (const b of ccBlockers.filter((bl) => bl.status !== "resolved").slice(0, 2)) {
        suggestedTasks.push({
          title: `Resolve blocker: ${b.title}`,
          priority: "critical",
          due_date: dueFallback,
        });
      }
      for (const req of readiness.remaining_requirements.slice(0, 3)) {
        suggestedTasks.push({
          title: req,
          priority: "high",
          due_date: dueFallback,
        });
      }
      if (suggestedTasks.length === 0) {
        suggestedTasks.push(
          { title: `Final QA & end-to-end test for ${targetComp.name}`, priority: "high", due_date: dueFallback },
          { title: `Record demo & verify submission portal for ${targetComp.name}`, priority: "high", due_date: dueFallback }
        );
      }

      return {
        answer: [
          `**Proposed Completion Plan for ${targetComp.name}** (Current Readiness: **${readiness.overall_score}%** — ${readiness.status_label}):`,
          ...suggestedTasks.map((t, i) => `${i + 1}. **${t.title}** (${t.priority.toUpperCase()})`),
          `\nApprove below to add these **${suggestedTasks.length} tasks** to your hackathon workspace.`,
        ].join("\n"),
        pendingConfirmation: {
          type: "create_plan_tasks",
          summary: `Create ${suggestedTasks.length} planned tasks for ${targetComp.name}`,
          payload: {
            competition_id: targetComp.id,
            tasks: suggestedTasks,
          },
        },
        contextPatch: { lastCompetitionId: targetComp.id, lastTopic: "command_center" },
        insights,
      };
    }

    return {
      answer: [
        `**${briefing.headline}**`,
        briefing.summary,
        readiness.major_blockers.length > 0
          ? `**Major Blockers:**\n${readiness.major_blockers.map((b) => `- ${b}`).join("\n")}`
          : "- **Blockers:** None open.",
        briefing.priorities.length > 0
          ? `**Top Priorities:**\n${briefing.priorities.map((p) => `- ${p}`).join("\n")}`
          : "- **Tasks:** No pending tasks.",
        readiness.remaining_requirements.length > 0
          ? `**Remaining for 100% Readiness:**\n${readiness.remaining_requirements.slice(0, 4).map((r) => `- ${r}`).join("\n")}`
          : "- All readiness requirements complete.",
        `\n**Recommended Next Action:** ${briefing.recommended_next_action}`,
      ].join("\n\n"),
      contextPatch: { lastCompetitionId: targetComp.id, lastTopic: "command_center" },
      insights,
    };
  }

  // 8c. Suggest / Discover Hackathons (live Unstop catalog)
  if (
    (/\b(suggest|recommend|find|discover|list|upcoming|open)\b/i.test(lower) && /\bhackathons?|competitions?|opportunities\b/i.test(lower)) ||
    /\bhackathons?\s+to\s+participate\b/i.test(lower)
  ) {
    let opps = await db
      .collection("unstop_catalog")
      .find({ is_closed: { $ne: true } }, { projection: { _id: 0 } })
      .sort({ registration_deadline: 1 })
      .limit(6)
      .toArray();

    if (opps.length === 0) {
      const live = await fetchPublicUnstopOpportunities({ categories: ["hackathons"], perPage: 10 });
      if (live.ok) {
        opps = live.items.slice(0, 6) as unknown as typeof opps;
      }
    }

    if (opps.length === 0) {
      return {
        answer: "No open hackathons were found in the catalog right now. Open **Integrations → Unstop** and click **Sync Now** to refresh.",
        insights,
      };
    }

    return {
      answer: `**Open Hackathons from Unstop (${opps.length}):**\n${opps
        .map((o, i) => {
          const dl = o.registration_deadline ? formatDate(String(o.registration_deadline)) : "TBA";
          const prize = o.prize_pool ? ` • Prize: ${String(o.prize_pool)}` : "";
          return `${i + 1}. **${String(o.title)}** (${String(o.organizer)}) — ${String(o.mode)}, Reg. deadline: **${dl}**${prize}`;
        })
        .join("\n")}\n\nOpen **Integrations → Unstop** to track any of these or register directly.`,
      contextPatch: { lastTopic: "unstop" },
      insights,
    };
  }

  // 9. Hackathon / Workspace Overview
  const activeComps = competitions.filter((c) => ["registered", "active", "shortlisted", "finalist"].includes(c.status));
  const pendingCount = tasks.filter((t) => t.status !== "completed").length;
  return {
    answer: [
      `**Workspace Snapshot:**`,
      `- **Active Competitions:** ${activeComps.length} (${competitions.length} total)`,
      `- **Unstop Saved/Registered:** ${unstopEvents.length}`,
      `- **Pending Tasks:** ${pendingCount} (${overdueTasks.length} overdue)`,
      `- **Calendar Events:** ${calendarEvents.length}`,
      activities.length > 0 ? `- **Latest Activity:** ${String(activities[0].summary)}` : "",
      `\nTry asking: *"Assign API docs task to <member> with high priority due tomorrow"*, *"Who has the most pending tasks?"*, or *"Summarize our GitHub activity"*.`,
    ]
      .filter(Boolean)
      .join("\n"),
    insights,
  };
}
