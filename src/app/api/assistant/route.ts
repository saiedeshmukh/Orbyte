import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { computeSmartPriorities } from "@/lib/priority-engine";
import { daysUntil, formatDate } from "@/lib/utils";
import type { Competition, Profile, Round, Task, WorkspaceMember } from "@/types/database";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { workspaceId, question, rulebookText } = await request.json();
    if (!workspaceId || !question) {
      return NextResponse.json({ error: "workspaceId and question are required" }, { status: 400 });
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const [competitions, rounds, tasks, rawMembers] = await Promise.all([
      db.collection("competitions").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<Competition[]>,
      db.collection("rounds").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<Round[]>,
      db.collection("tasks").find({ workspace_id: workspaceId }).toArray() as unknown as Promise<Task[]>,
      db.collection("workspace_members").find({ workspace_id: workspaceId, status: "active" }).toArray() as unknown as Promise<WorkspaceMember[]>,
    ]);

    const userIds = rawMembers.map((m) => m.user_id);
    const profiles = (await db
      .collection("users")
      .find({ id: { $in: userIds } }, { projection: { password_hash: 0 } })
      .toArray()) as unknown as Profile[];
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const q = String(question).toLowerCase();

    // 1. Rulebook analysis
    if (rulebookText && String(rulebookText).trim().length > 20) {
      const text = String(rulebookText);
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const deadlineLines = lines.filter((l) =>
        /deadline|submit|submission|date|round|phase|schedule|due/i.test(l)
      );
      const ruleLines = lines.filter((l) =>
        /eligib|team|size|prize|judge|criteria|must|require|deliverable|github|deck|video/i.test(l)
      );

      const answer = [
        "**Rulebook Analysis (from your uploaded/pasted text):**",
        "",
        deadlineLines.length > 0
          ? `**Dates & Milestones Found (${deadlineLines.length}):**\n${deadlineLines.slice(0, 5).map((l) => `- ${l}`).join("\n")}`
          : "- No explicit deadline lines detected in the pasted text.",
        "",
        ruleLines.length > 0
          ? `**Key Requirements & Eligibility (${ruleLines.length}):**\n${ruleLines.slice(0, 6).map((l) => `- ${l}`).join("\n")}`
          : "- No explicit eligibility or deliverable lines detected.",
      ].join("\n");

      return NextResponse.json({ answer });
    }

    // 2. Nearest deadline
    if (q.includes("nearest") || q.includes("closest") || (q.includes("deadline") && !q.includes("week"))) {
      const deadlines: { label: string; date: string; days: number }[] = [];
      for (const c of competitions) {
        if (["completed", "rejected"].includes(c.status)) continue;
        for (const [kind, d] of [
          ["Registration", c.registration_date],
          ["Submission", c.submission_deadline],
        ] as const) {
          const diff = daysUntil(d);
          if (d && diff !== null && diff >= 0) {
            deadlines.push({ label: `${c.name} (${kind})`, date: d, days: diff });
          }
        }
      }
      for (const r of rounds) {
        if (!["upcoming", "in_progress"].includes(r.status) || !r.deadline) continue;
        const diff = daysUntil(r.deadline);
        if (diff !== null && diff >= 0) {
          const comp = competitions.find((c) => c.id === r.competition_id);
          deadlines.push({
            label: `${comp?.name ?? "Competition"} — Round ${r.round_number}: ${r.name}`,
            date: r.deadline,
            days: diff,
          });
        }
      }
      for (const t of tasks) {
        if (t.status === "completed" || !t.due_date) continue;
        const diff = daysUntil(t.due_date);
        if (diff !== null && diff >= 0) {
          deadlines.push({ label: `Task: ${t.title}`, date: t.due_date, days: diff });
        }
      }
      deadlines.sort((a, b) => a.days - b.days);

      if (deadlines.length === 0) {
        return NextResponse.json({
          answer: "No upcoming deadlines are currently recorded in this workspace.",
        });
      }

      const top = deadlines.slice(0, 4);
      return NextResponse.json({
        answer: `**Nearest Deadlines (from your database):**\n${top
          .map((d, i) => `${i + 1}. **${d.label}** — ${formatDate(d.date)} (${d.days === 0 ? "Today" : `in ${d.days}d`})`)
          .join("\n")}`,
      });
    }

    // 3. What should I work on today?
    if (q.includes("today") || q.includes("work on") || q.includes("priorit")) {
      const priorities = computeSmartPriorities({ competitions, rounds, tasks }).slice(0, 5);
      if (priorities.length === 0) {
        return NextResponse.json({
          answer: "You have no urgent priorities today. Add competitions or tasks to generate a ranked action list.",
        });
      }
      return NextResponse.json({
        answer: `**Today's Recommended Priorities:**\n${priorities
          .map((p, i) => `${i + 1}. **[${p.level.toUpperCase()}] ${p.title}**\n   _${p.explanation}_`)
          .join("\n")}`,
      });
    }

    // 4. Pending results
    if (q.includes("result") || q.includes("pending") || q.includes("awaiting")) {
      const pending = competitions.filter((c) => c.status === "results_pending");
      if (pending.length === 0) {
        return NextResponse.json({
          answer: "No competitions are currently marked as **Results Pending**.",
        });
      }
      return NextResponse.json({
        answer: `**Results Pending (${pending.length}):**\n${pending
          .map((c) => `- **${c.name}** — Expected: ${formatDate(c.result_announcement_date)}`)
          .join("\n")}`,
      });
    }

    // 5. Next round
    if (q.includes("round") || q.includes("next")) {
      const activeRounds = rounds
        .filter((r) => ["upcoming", "in_progress"].includes(r.status))
        .sort((a, b) => {
          const da = a.deadline ? new Date(a.deadline).getTime() : Infinity;
          const dbTime = b.deadline ? new Date(b.deadline).getTime() : Infinity;
          return da - dbTime;
        });

      if (activeRounds.length === 0) {
        return NextResponse.json({
          answer: "No upcoming or in-progress rounds are scheduled right now.",
        });
      }

      return NextResponse.json({
        answer: `**Upcoming & Active Rounds (${activeRounds.length}):**\n${activeRounds
          .slice(0, 5)
          .map((r) => {
            const comp = competitions.find((c) => c.id === r.competition_id);
            return `- **${comp?.name ?? "Competition"} — R${r.round_number}: ${r.name}** (${r.status.replace("_", " ")}) • Deadline: ${formatDate(r.deadline)}`;
          })
          .join("\n")}`,
      });
    }

    // 6. Tasks assigned to each member
    if (q.includes("member") || q.includes("assign") || q.includes("team")) {
      const lines = rawMembers.map((m) => {
        const p = profileMap.get(m.user_id);
        const name = p?.full_name || p?.email || "Member";
        const open = tasks.filter((t) => t.assigned_to === m.user_id && t.status !== "completed");
        const overdue = open.filter((t) => {
          const d = daysUntil(t.due_date);
          return d !== null && d < 0;
        });
        return `- **${name}**: ${open.length} open task(s)${overdue.length > 0 ? ` (${overdue.length} overdue)` : ""}`;
      });
      const unassigned = tasks.filter((t) => !t.assigned_to && t.status !== "completed").length;
      if (unassigned > 0) lines.push(`- **Unassigned**: ${unassigned} open task(s)`);

      return NextResponse.json({
        answer: `**Task Breakdown by Member:**\n${lines.join("\n")}`,
      });
    }

    // 7. Summarize upcoming week (default/fallback)
    const weekItems: string[] = [];
    for (const c of competitions) {
      for (const [label, dt] of [
        ["Reg. Deadline", c.registration_date],
        ["Submission", c.submission_deadline],
        ["Results", c.result_announcement_date],
      ] as const) {
        const d = daysUntil(dt);
        if (dt && d !== null && d >= 0 && d <= 7) {
          weekItems.push(`- **${c.name}** (${label}): ${formatDate(dt)}`);
        }
      }
    }
    for (const t of tasks) {
      if (t.status === "completed") continue;
      const d = daysUntil(t.due_date);
      if (t.due_date && d !== null && d >= 0 && d <= 7) {
        weekItems.push(`- **Task: ${t.title}** (${t.priority}): ${formatDate(t.due_date)}`);
      }
    }

    return NextResponse.json({
      answer:
        weekItems.length > 0
          ? `**Upcoming 7-Day Summary:**\n${weekItems.join("\n")}`
          : `Workspace has **${competitions.length}** competition(s) and **${tasks.filter((t) => t.status !== "completed").length}** open task(s), with no deadlines falling in the next 7 days.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Assistant error" },
      { status: 500 }
    );
  }
}
