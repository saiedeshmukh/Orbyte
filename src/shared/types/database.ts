export type WorkspaceType = "personal" | "team";
export type WorkspaceRole = "admin" | "member";
export type MemberStatus = "active" | "invited" | "inactive";
export type InvitationStatus = "active" | "revoked" | "expired";

export interface TeamInvitation {
  id: string;
  workspace_id: string;
  code: string;
  created_by: string;
  expires_at: string | null;
  status: InvitationStatus;
  used_count: number;
  created_at: string;
}

export type CompetitionStatus =
  | "interested"
  | "registration_pending"
  | "registered"
  | "active"
  | "results_pending"
  | "shortlisted"
  | "finalist"
  | "winner"
  | "runner_up"
  | "rejected"
  | "completed";

export type RoundStatus =
  | "upcoming"
  | "in_progress"
  | "submitted"
  | "under_evaluation"
  | "cleared"
  | "rejected"
  | "completed";

export type TaskPriority = "critical" | "high" | "medium" | "low";
export type TaskStatus = "todo" | "in_progress" | "in_review" | "completed" | "blocked";

export type AchievementOutcome =
  | "participated"
  | "round_cleared"
  | "shortlisted"
  | "finalist"
  | "winner"
  | "runner_up"
  | "rejected"
  | "awaiting_results";

export type CalendarCategory =
  | "registration_deadline"
  | "submission_deadline"
  | "round_date"
  | "result_announcement"
  | "task_deadline"
  | "other";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role_title: string | null;
  bio: string | null;
  account_type?: WorkspaceType;
  personal_workspace_id?: string | null;
  last_active_workspace_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  type: WorkspaceType;
  target_team_size?: number;
  description: string | null;
  invite_code: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface GitHubConnectionPublic {
  id: string;
  user_id: string;
  github_user_id: number;
  github_login: string;
  github_name: string | null;
  github_avatar_url: string | null;
  github_profile_url: string;
  scope: string;
  status: "connected" | "revoked";
  connected_at: string;
  updated_at: string;
}

export interface CompetitionRepository {
  id: string;
  workspace_id: string;
  competition_id: string;
  linked_by_user_id: string;
  repo_full_name: string;
  repo_name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  is_private: boolean;
  stargazers_count: number;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  status: MemberStatus;
  joined_at: string;
  profile?: Profile;
}

export interface Competition {
  id: string;
  workspace_id: string;
  name: string;
  organizer: string;
  platform: string | null;
  registration_url: string | null;
  official_url: string | null;
  description: string | null;
  category: string;
  registration_date: string | null;
  submission_deadline: string | null;
  result_announcement_date: string | null;
  current_round_number: number | null;
  status: CompetitionStatus;
  project_name: string | null;
  github_url: string | null;
  deployment_url: string | null;
  submission_url: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Round {
  id: string;
  competition_id: string;
  workspace_id: string;
  round_number: number;
  name: string;
  description: string | null;
  requirements: string | null;
  start_date: string | null;
  deadline: string | null;
  result_date: string | null;
  submission_url: string | null;
  status: RoundStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  workspace_id: string;
  competition_id: string | null;
  round_id: string | null;
  milestone_id?: string | null;
  depends_on?: string[];
  title: string;
  description: string | null;
  assigned_to: string | null;
  priority: TaskPriority;
  start_date?: string | null;
  due_date: string | null;
  status: TaskStatus;
  completed_by?: string | null;
  created_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  workspace_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  profile?: Profile;
}

export interface NotificationItem {
  id: string;
  workspace_id: string;
  user_id: string | null;
  competition_id: string | null;
  round_id: string | null;
  task_id: string | null;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationLog {
  id: string;
  workspace_id: string;
  event_type: string;
  idempotency_key: string;
  channel: "in_app";
  recipient: string;
  status: "sent" | "failed" | "skipped";
  error_message: string | null;
  sent_at: string;
}

export interface Achievement {
  id: string;
  workspace_id: string;
  user_id: string;
  competition_id: string | null;
  competition_name: string;
  organizer: string | null;
  category: string | null;
  outcome: AchievementOutcome;
  rounds_cleared: number;
  announcement_date: string | null;
  prize_won: string | null;
  certificate_url: string | null;
  project_url: string | null;
  notes: string | null;
  year: number;
  created_at: string;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  workspace_id: string;
  user_id: string | null;
  entity_type: string;
  entity_id: string | null;
  action: string;
  summary: string;
  created_at: string;
  profile?: Profile;
}

export interface CalendarEvent {
  id: string;
  workspace_id: string;
  competition_id: string | null;
  round_id: string | null;
  milestone_id?: string | null;
  task_id: string | null;
  title: string;
  description: string | null;
  category: CalendarCategory;
  start_at: string;
  end_at: string | null;
  all_day: boolean;
  location_or_url: string | null;
  source?: string | null;
  source_url?: string | null;
  shared_with_team?: boolean;
  reminder_days?: number[];
  status?: "active" | "cancelled";
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type MilestoneKind =
  | "registration_deadline"
  | "team_formation"
  | "idea_submission"
  | "round_deadline"
  | "prototype_submission"
  | "final_submission"
  | "presentation_demo"
  | "result_announcement"
  | "custom";

export type MilestoneStatus = "upcoming" | "in_progress" | "completed" | "overdue";

export interface HackathonMilestone {
  id: string;
  workspace_id: string;
  competition_id: string;
  name: string;
  description: string | null;
  kind: MilestoneKind;
  start_date: string | null;
  due_date: string | null;
  status: MilestoneStatus;
  assigned_to: string | null;
  source?: "manual" | "unstop" | "system";
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type ProjectStageStatus = "not_started" | "in_progress" | "completed";

export interface ProjectStage {
  id: string;
  workspace_id: string;
  competition_id: string;
  order: number;
  name: string;
  status: ProjectStageStatus;
  progress: number;
  assigned_members: string[];
  dependencies: string[];
  completed_at: string | null;
  updated_at: string;
}

export type ChecklistCategory =
  | "code"
  | "documentation"
  | "demo"
  | "deployment"
  | "form"
  | "custom";

export interface SubmissionChecklistItem {
  id: string;
  workspace_id: string;
  competition_id: string;
  title: string;
  category: ChecklistCategory;
  is_completed: boolean;
  assigned_to: string | null;
  due_date: string | null;
  resource_url: string | null;
  completed_by: string | null;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type BlockerSeverity = "low" | "medium" | "high" | "critical";
export type BlockerStatus = "open" | "in_progress" | "resolved";

export interface HackathonBlocker {
  id: string;
  workspace_id: string;
  competition_id: string;
  title: string;
  description: string | null;
  category: string;
  severity: BlockerSeverity;
  status: BlockerStatus;
  reported_by: string | null;
  assigned_to: string | null;
  related_task_id: string | null;
  related_milestone_id: string | null;
  created_at: string;
  resolved_at: string | null;
  updated_at: string;
}

export type SubmissionState = "in_progress" | "submission_ready" | "submitted";

export interface HackathonSubmissionState {
  competition_id: string;
  workspace_id: string;
  state: SubmissionState;
  confirmed_by: string | null;
  confirmed_at: string | null;
  submission_url: string | null;
  notes: string | null;
  updated_at: string;
}

export interface ReadinessFactor {
  key: string;
  label: string;
  weight: number;
  score: number | null; // 0-100, null when unknown/not configured
  status: "good" | "warning" | "critical" | "unknown";
  detail: string;
}

export interface ReadinessBreakdown {
  overall_score: number;
  known_weight_pct: number;
  status_label: "On Track" | "Needs Attention" | "At Risk" | "Early Setup";
  explanation: string;
  factors: ReadinessFactor[];
  completed_requirements: string[];
  remaining_requirements: string[];
  major_blockers: string[];
  time_remaining_hours: number | null;
}

export interface TeamMemberWorkload {
  user_id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role: WorkspaceRole;
  role_title: string | null;
  assigned_count: number;
  completed_count: number;
  in_progress_count: number;
  pending_count: number;
  overdue_count: number;
  last_activity_at: string | null;
  last_activity_summary: string | null;
}

export interface DailyBriefing {
  generated_at: string;
  headline: string;
  summary: string;
  priorities: string[];
  deadlines_next_72h: string[];
  critical_blockers: string[];
  recommended_next_action: string;
}
