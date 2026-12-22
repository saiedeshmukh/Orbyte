import type {
  ActivityLog,
  Competition,
  CompetitionRepository,
  DailyBriefing,
  HackathonBlocker,
  HackathonMilestone,
  HackathonSubmissionState,
  ProjectStage,
  ReadinessBreakdown,
  Round,
  SubmissionChecklistItem,
  Task,
  TeamMemberWorkload,
} from "@/types/database";
import type { GitHubRepoDetail } from "@/backend/lib/github";
import type { GitHubActivitySummary } from "@/backend/lib/readiness-engine";

export interface CommandCenterPayload {
  competitions: Competition[];
  competition: Competition | null;
  rounds: Round[];
  milestones: HackathonMilestone[];
  stages: ProjectStage[];
  tasks: Task[];
  team_workload: TeamMemberWorkload[];
  checklist: SubmissionChecklistItem[];
  blockers: HackathonBlocker[];
  submission_state: HackathonSubmissionState | null;
  github: {
    connected?: boolean;
    linked_repos: CompetitionRepository[];
    details: GitHubRepoDetail[];
    summary: GitHubActivitySummary;
  };
  readiness: ReadinessBreakdown | null;
  briefing: DailyBriefing | null;
  activity: ActivityLog[];
}
