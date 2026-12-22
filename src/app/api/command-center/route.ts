import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { decryptToken, fetchGitHubRepoDetail, type GitHubRepoDetail } from "@/backend/lib/github";
import {
  computeHackathonReadiness,
  DEFAULT_PROJECT_STAGES,
  generateDailyBriefing,
  type GitHubActivitySummary,
} from "@/backend/lib/readiness-engine";
import type {
  Competition,
  CompetitionRepository,
  HackathonBlocker,
  HackathonMilestone,
  HackathonSubmissionState,
  ProjectStage,
  SubmissionChecklistItem,
  Task,
  TeamMemberWorkload,
} from "@/types/database";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    const requestedCompetitionId = searchParams.get("competitionId");

    if (!workspaceId) {
      return NextResponse.json({ error: "workspaceId required" }, { status: 400 });
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const competitions = (await db
      .collection("competitions")
      .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
      .sort({ submission_deadline: 1, updated_at: -1 })
      .toArray()) as unknown as Competition[];

    if (competitions.length === 0) {
      return noStoreJson({
        competitions: [],
        competition: null,
        rounds: [],
        milestones: [],
        stages: [],
        tasks: [],
        team_workload: [],
        checklist: [],
        blockers: [],
        submission_state: null,
        github: { linked_repos: [], details: [], summary: { linkedRepoCount: 0, recentCommitCount: 0, openPullRequests: 0, openIssues: 0, lastCommitAt: null } },
        readiness: null,
        briefing: null,
        activity: [],
      });
    }

    const selected =
      competitions.find((c) => c.id === requestedCompetitionId) ??
      competitions.find((c) => ["active", "registered", "shortlisted", "finalist"].includes(c.status)) ??
      competitions[0];

    const competitionId = selected.id;
    const now = new Date();
    const nowIso = now.toISOString();

    const [
      rounds,
      rawMilestones,
      rawStages,
      tasks,
      checklist,
      blockers,
      submissionStateDoc,
      linkedRepos,
      membersRaw,
      activityLogs,
      ghConnection,
    ] = await Promise.all([
      db
        .collection("rounds")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .sort({ round_number: 1 })
        .toArray(),
      db
        .collection("hackathon_milestones")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .sort({ due_date: 1, created_at: 1 })
        .toArray(),
      db
        .collection("project_stages")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .sort({ order: 1 })
        .toArray(),
      db
        .collection("tasks")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .sort({ due_date: 1, created_at: -1 })
        .toArray(),
      db
        .collection("submission_checklist")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .sort({ created_at: 1 })
        .toArray(),
      db
        .collection("hackathon_blockers")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .sort({ created_at: -1 })
        .toArray(),
      db
        .collection("hackathon_submissions")
        .findOne({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } }),
      db
        .collection("competition_repositories")
        .find({ workspace_id: workspaceId, competition_id: competitionId }, { projection: { _id: 0 } })
        .toArray(),
      db
        .collection("workspace_members")
        .find({ workspace_id: workspaceId, status: "active" }, { projection: { _id: 0 } })
        .toArray(),
      db
        .collection("activity_logs")
        .find({ workspace_id: workspaceId }, { projection: { _id: 0 } })
        .sort({ created_at: -1 })
        .limit(40)
        .toArray(),
      db
        .collection("github_connections")
        .findOne({ user_id: user.id, status: "connected" }, { projection: { _id: 0 } }),
    ]);

    // Auto-initialize default 7 project stages if none exist for this competition
    let stages = rawStages as unknown as ProjectStage[];
    if (stages.length === 0) {
      stages = DEFAULT_PROJECT_STAGES.map((s) => ({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        competition_id: competitionId,
        order: s.order,
        name: s.name,
        status: "not_started",
        progress: 0,
        assigned_members: [],
        dependencies: s.dependencies,
        completed_at: null,
        updated_at: nowIso,
      }));
      await db.collection("project_stages").insertMany(stages.map((s) => ({ ...s })));
    }

    // Auto-compute overdue status on milestones without mutating completed ones
    const milestones = (rawMilestones as unknown as HackathonMilestone[]).map((m) => {
      if (m.status !== "completed" && m.due_date && new Date(m.due_date).getTime() < now.getTime()) {
        return { ...m, status: "overdue" as const };
      }
      return m;
    });

    // Fetch profiles for team workload
    const userIds = membersRaw.map((m) => String(m.user_id));
    const profiles = await db
      .collection("profiles")
      .find({ id: { $in: userIds } }, { projection: { _id: 0 } })
      .toArray();
    const profileById = new Map(profiles.map((p) => [String(p.id), p]));

    const typedTasks = tasks as unknown as Task[];
    const teamWorkload: TeamMemberWorkload[] = membersRaw.map((m) => {
      const uid = String(m.user_id);
      const prof = profileById.get(uid);
      const memberTasks = typedTasks.filter((t) => t.assigned_to === uid);
      const memberActivity = activityLogs.find((a) => a.user_id === uid);
      return {
        user_id: uid,
        full_name: String(prof?.full_name || prof?.email || "Member"),
        email: String(prof?.email || ""),
        avatar_url: prof?.avatar_url ? String(prof.avatar_url) : null,
        role: (m.role || "member") as TeamMemberWorkload["role"],
        role_title: prof?.role_title ? String(prof.role_title) : null,
        assigned_count: memberTasks.length,
        completed_count: memberTasks.filter((t) => t.status === "completed").length,
        in_progress_count: memberTasks.filter((t) => t.status === "in_progress" || t.status === "in_review").length,
        pending_count: memberTasks.filter((t) => t.status === "todo" || t.status === "blocked").length,
        overdue_count: memberTasks.filter(
          (t) =>
            t.status !== "completed" &&
            t.due_date &&
            new Date(t.due_date).getTime() < now.getTime()
        ).length,
        last_activity_at: memberActivity?.created_at ? String(memberActivity.created_at) : null,
        last_activity_summary: memberActivity?.summary ? String(memberActivity.summary) : null,
      };
    });

    // Fetch live GitHub details for linked repos (up to 3) if user has an active GitHub token
    const typedLinkedRepos = linkedRepos as unknown as CompetitionRepository[];
    const repoDetails: GitHubRepoDetail[] = [];
    if (ghConnection?.access_token_encrypted && typedLinkedRepos.length > 0) {
      try {
        const token = decryptToken(String(ghConnection.access_token_encrypted));
        const fetched = await Promise.all(
          typedLinkedRepos.slice(0, 3).map((r) => fetchGitHubRepoDetail(token, r.repo_full_name))
        );
        for (const res of fetched) {
          if (res.ok && res.detail) repoDetails.push(res.detail);
        }
      } catch {
        // Gracefully ignore GitHub fetch failures
      }
    }

    const allCommits = repoDetails.flatMap((d) => d.commits);
    const allOpenPRs = repoDetails.flatMap((d) => d.pullRequests.filter((p) => p.state === "open"));
    const allOpenIssues = repoDetails.flatMap((d) => d.issues.filter((i) => i.state === "open"));
    const sortedCommits = [...allCommits].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    const githubSummary: GitHubActivitySummary = {
      linkedRepoCount: typedLinkedRepos.length,
      recentCommitCount: allCommits.length,
      openPullRequests: allOpenPRs.length,
      openIssues: allOpenIssues.length,
      lastCommitAt: sortedCommits[0]?.date ?? null,
    };

    const typedChecklist = checklist as unknown as SubmissionChecklistItem[];
    const typedBlockers = blockers as unknown as HackathonBlocker[];
    const submissionState = (submissionStateDoc as unknown as HackathonSubmissionState | null) ?? null;

    const readiness = computeHackathonReadiness({
      competition: selected,
      milestones,
      tasks: typedTasks,
      stages,
      checklist: typedChecklist,
      blockers: typedBlockers,
      submissionState,
      github: githubSummary,
      now,
    });

    const briefing = generateDailyBriefing({
      competition: selected,
      readiness,
      milestones,
      tasks: typedTasks,
      blockers: typedBlockers,
      now,
    });

    // Deduplicated deadline alert notification if final deadline <= 24h and readiness < 80
    if (
      readiness.time_remaining_hours !== null &&
      readiness.time_remaining_hours >= 0 &&
      readiness.time_remaining_hours <= 24 &&
      readiness.overall_score < 80
    ) {
      const idempotencyKey = `cc-deadline-24h-${competitionId}-${nowIso.slice(0, 10)}`;
      const existingLog = await db.collection("notification_logs").findOne({ idempotency_key: idempotencyKey });
      if (!existingLog) {
        await db.collection("notification_logs").insertOne({
          id: crypto.randomUUID(),
          workspace_id: workspaceId,
          event_type: "command_center_deadline_warning",
          idempotency_key: idempotencyKey,
          channel: "in_app",
          recipient: user.id,
          status: "sent",
          error_message: null,
          sent_at: nowIso,
        });
        await db.collection("notifications").insertOne({
          id: crypto.randomUUID(),
          workspace_id: workspaceId,
          user_id: user.id,
          competition_id: competitionId,
          round_id: null,
          task_id: null,
          type: "deadline_warning",
          title: `Urgent Deadline — ${selected.name}`,
          message: `Submission deadline is in ${readiness.time_remaining_hours}h with ${readiness.overall_score}% readiness.`,
          is_read: false,
          created_at: nowIso,
        });
      }
    }

    return noStoreJson({
      competitions,
      competition: selected,
      rounds,
      milestones,
      stages,
      tasks: typedTasks,
      team_workload: teamWorkload,
      checklist: typedChecklist,
      blockers: typedBlockers,
      submission_state: submissionState,
      github: {
        connected: Boolean(ghConnection),
        linked_repos: typedLinkedRepos,
        details: repoDetails,
        summary: githubSummary,
      },
      readiness,
      briefing,
      activity: activityLogs.slice(0, 15),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Command Center" },
      { status: 500 }
    );
  }
}
