"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckSquare,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Users,
  Edit3,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { TASK_PRIORITY_CONFIG, TASK_STATUS_CONFIG } from "@/shared/lib/constants";
import {
  cn,
  daysUntil,
  formatDate,
  formatDateTime,
  formatRelativeDeadline,
  getInitials,
} from "@/shared/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { MotionPage, SkeletonBlock } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import type {
  Competition,
  Round,
  Task,
  TaskComment,
  TaskPriority,
  TaskStatus,
  WorkspaceMember,
} from "@/types/database";

type TaskTab = "all" | "my" | "team" | "pending" | "completed";

const SIMPLE_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "completed", label: "Completed" },
];

export default function TasksPage() {
  const { activeWorkspace, user, members } = useWorkspace();
  const { toast } = useToast();
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [rounds, setRounds] = React.useState<Round[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [tab, setTab] = React.useState<TaskTab>("all");
  const [compFilter, setCompFilter] = React.useState("all");
  const [selectedMember, setSelectedMember] = React.useState<WorkspaceMember | null>(null);

  // Create / Edit Task Modal
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<Task | null>(null);
  const [tTitle, setTTitle] = React.useState("");
  const [tDesc, setTDesc] = React.useState("");
  const [tCompId, setTCompId] = React.useState("");
  const [tRoundId, setTRoundId] = React.useState("");
  const [tAssignedTo, setTAssignedTo] = React.useState("");
  const [tPriority, setTPriority] = React.useState<TaskPriority>("medium");
  const [tStatus, setTStatus] = React.useState<TaskStatus>("todo");
  const [tStartDate, setTStartDate] = React.useState("");
  const [tDueDate, setTDueDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // Comments Modal
  const [detailTask, setDetailTask] = React.useState<Task | null>(null);
  const [comments, setComments] = React.useState<TaskComment[]>([]);
  const [newComment, setNewComment] = React.useState("");
  const [commentLoading, setCommentLoading] = React.useState(false);

  const fetchData = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    try {
      const [tRes, cRes, rRes] = await Promise.all([
        fetch(`/api/tasks?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/rounds?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      setTasks(tRes.tasks ?? []);
      setCompetitions(cRes.competitions ?? []);
      setRounds(rRes.rounds ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openNewTask = () => {
    setEditingTask(null);
    setTTitle("");
    setTDesc("");
    setTCompId("");
    setTRoundId("");
    setTAssignedTo(user?.id ?? "");
    setTPriority("medium");
    setTStatus("todo");
    setTStartDate("");
    setTDueDate("");
    setFormOpen(true);
  };

  const openEditTask = (t: Task) => {
    setEditingTask(t);
    setTTitle(t.title);
    setTDesc(t.description ?? "");
    setTCompId(t.competition_id ?? "");
    setTRoundId(t.round_id ?? "");
    setTAssignedTo(t.assigned_to ?? "");
    setTPriority(t.priority);
    setTStatus(t.status);
    setTStartDate(t.start_date ? t.start_date.slice(0, 10) : "");
    setTDueDate(t.due_date ? t.due_date.slice(0, 10) : "");
    setFormOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !tTitle.trim()) return;
    setSaving(true);
    try {
      await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingTask?.id,
          workspace_id: activeWorkspace.id,
          competition_id: tCompId || null,
          round_id: tRoundId || null,
          title: tTitle.trim(),
          description: tDesc.trim() || null,
          assigned_to: tAssignedTo || null,
          priority: tPriority,
          status: tStatus,
          start_date: tStartDate ? new Date(`${tStartDate}T12:00:00Z`).toISOString() : null,
          due_date: tDueDate ? new Date(`${tDueDate}T12:00:00Z`).toISOString() : null,
        }),
      });
      setFormOpen(false);
      toast({
        title: editingTask ? "Task updated" : "Task created",
        description: tTitle.trim(),
        variant: "success",
      });
      fetchData();
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (t: Task, newStatus: TaskStatus) => {
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...t, status: newStatus }),
    });
    if (newStatus === "completed") {
      toast({ title: "Task completed!", description: t.title, variant: "success" });
    }
    fetchData();
  };

  const handleDeleteTask = async (t: Task) => {
    await fetch(`/api/tasks?id=${t.id}`, { method: "DELETE" });
    toast({ title: "Task deleted", variant: "info" });
    fetchData();
  };

  const openComments = async (t: Task) => {
    setDetailTask(t);
    setCommentLoading(true);
    const res = await fetch(`/api/tasks/${t.id}/comments`);
    const data = await res.json();
    setComments(data.comments ?? []);
    setCommentLoading(false);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTask || !newComment.trim()) return;
    const res = await fetch(`/api/tasks/${detailTask.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: newComment.trim() }),
    });
    const data = await res.json();
    if (data.comment) {
      setComments((prev) => [...prev, data.comment]);
      setNewComment("");
    }
  };

  const compMap = React.useMemo(() => new Map(competitions.map((c) => [c.id, c])), [competitions]);
  const memberMap = React.useMemo(() => new Map(members.map((m) => [m.user_id, m.profile])), [members]);
  const availableRounds = React.useMemo(
    () => rounds.filter((r) => !tCompId || r.competition_id === tCompId),
    [rounds, tCompId]
  );

  const scopedTasks = React.useMemo(() => {
    return tasks.filter((t) => {
      if (compFilter !== "all" && t.competition_id !== compFilter) return false;
      if (tab === "my" && user?.id && t.assigned_to !== user.id) return false;
      if (tab === "pending" && t.status === "completed") return false;
      if (tab === "completed" && t.status !== "completed") return false;
      return true;
    });
  }, [tasks, compFilter, tab, user?.id]);

  const overdueCount = React.useMemo(
    () =>
      tasks.filter((t) => {
        if (t.status === "completed" || !t.due_date) return false;
        const d = daysUntil(t.due_date);
        return d !== null && d < 0;
      }).length,
    [tasks]
  );

  const memberStats = React.useMemo(() => {
    return members.map((m) => {
      const mTasks = tasks.filter((t) => t.assigned_to === m.user_id);
      const completed = mTasks.filter((t) => t.status === "completed").length;
      const inProgress = mTasks.filter((t) => t.status === "in_progress").length;
      const remaining = mTasks.length - completed;
      const pct = mTasks.length > 0 ? Math.round((completed / mTasks.length) * 100) : 0;
      return {
        member: m,
        assigned: mTasks.length,
        completed,
        inProgress,
        remaining,
        pct,
        tasks: mTasks,
      };
    });
  }, [members, tasks]);

  return (
    <MotionPage className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Tasks</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Track team assignments, deadlines, and member progress.
            {activeWorkspace?.target_team_size ? ` • Team size: ${members.length}/${activeWorkspace.target_team_size}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {overdueCount > 0 && (
            <Badge className="border-rose-500/40 bg-rose-500/10 text-rose-400">
              <AlertCircle className="h-3 w-3 mr-1" />
              {overdueCount} overdue
            </Badge>
          )}
          <Button onClick={openNewTask}>
            <Plus className="h-4 w-4" />
            New Task
          </Button>
        </div>
      </div>

      {/* 5 Tabs + Project Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "All Tasks" },
              { id: "my", label: "My Tasks" },
              { id: "team", label: "Team Progress" },
              { id: "pending", label: "Pending Tasks" },
              { id: "completed", label: "Completed Tasks" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                tab === t.id
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab !== "team" && competitions.length > 0 && (
          <Select
            value={compFilter}
            onChange={(e) => setCompFilter(e.target.value)}
            className="sm:w-52 h-8 text-xs"
          >
            <option value="all">All Projects</option>
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </div>

      {loading ? (
        <SkeletonBlock className="h-64 rounded-xl" />
      ) : tab === "team" ? (
        /* 3. Team Progress — Member-wise Tracking */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Member</th>
                  <th className="px-4 py-3 font-medium">Assigned</th>
                  <th className="px-4 py-3 font-medium">Completed</th>
                  <th className="px-4 py-3 font-medium">In Progress</th>
                  <th className="px-4 py-3 font-medium">Remaining</th>
                  <th className="px-4 py-3 font-medium">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {memberStats.map((row) => {
                  const name = row.member.profile?.full_name || row.member.profile?.email || "Member";
                  return (
                    <tr
                      key={row.member.user_id}
                      onClick={() => setSelectedMember(row.member)}
                      className="hover:bg-[var(--bg-elevated)]/60 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[10px] font-semibold text-[var(--accent)]">
                            {getInitials(row.member.profile?.full_name, row.member.profile?.email)}
                          </div>
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">{name}</p>
                            <p className="text-[10px] text-[var(--text-muted)] capitalize">{row.member.role}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">{row.assigned}</td>
                      <td className="px-4 py-3 font-mono text-emerald-400">{row.completed}</td>
                      <td className="px-4 py-3 font-mono text-amber-400">{row.inProgress}</td>
                      <td className="px-4 py-3 font-mono">{row.remaining}</td>
                      <td className="px-4 py-3 min-w-36">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400"
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] w-9 text-right">{row.pct}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : scopedTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks in this view"
          description="Create a task and assign it to a team member to track progress."
          action={
            <Button size="sm" onClick={openNewTask}>
              <Plus className="h-4 w-4" />
              New Task
            </Button>
          }
        />
      ) : (
        /* Clean Task Table / List */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Task</th>
                  <th className="px-4 py-3 font-medium">Assignee</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Due Date</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {scopedTasks.map((t) => {
                  const pCfg = TASK_PRIORITY_CONFIG[t.priority];
                  const assignee = t.assigned_to ? memberMap.get(t.assigned_to) : null;
                  const completer = t.completed_by ? memberMap.get(t.completed_by) : null;
                  const comp = t.competition_id ? compMap.get(t.competition_id) : null;
                  const d = daysUntil(t.due_date);
                  const isOverdue = t.status !== "completed" && d !== null && d < 0;

                  return (
                    <tr key={t.id} className="hover:bg-[var(--bg-elevated)]/50 transition-colors">
                      <td className="px-4 py-3 max-w-xs">
                        <button
                          type="button"
                          onClick={() => openComments(t)}
                          className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] text-left cursor-pointer"
                        >
                          {t.title}
                        </button>
                        {comp && (
                          <p className="text-[11px] text-[var(--text-muted)] truncate">{comp.name}</p>
                        )}
                        {t.status === "completed" && t.completed_at && (
                          <p className="text-[10px] text-emerald-400 flex items-center gap-1 mt-0.5">
                            <CheckCircle2 className="h-3 w-3" />
                            Completed {formatDate(t.completed_at)}
                            {completer ? ` by ${completer.full_name || completer.email}` : ""}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {assignee ? (
                          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[9px] font-semibold">
                              {getInitials(assignee.full_name, assignee.email)}
                            </span>
                            <span className="truncate max-w-[120px]">
                              {assignee.full_name || assignee.email}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={pCfg.color}>{pCfg.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        {t.due_date ? (
                          <span className={cn(isOverdue ? "text-rose-400 font-medium" : "text-[var(--text-secondary)]")}>
                            {formatDate(t.due_date)}
                            <span className="block text-[10px] text-[var(--text-muted)]">
                              {formatRelativeDeadline(t.due_date)}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={SIMPLE_STATUSES.some((s) => s.value === t.status) ? t.status : "in_progress"}
                          onChange={(e) => handleStatusChange(t, e.target.value as TaskStatus)}
                          className="h-7 w-28 text-[11px] px-2"
                        >
                          {SIMPLE_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openComments(t)}
                            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="Comments"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditTask(t)}
                            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(t)}
                            className="p-1.5 text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Member Tasks Modal */}
      <Dialog
        open={Boolean(selectedMember)}
        onOpenChange={(open) => !open && setSelectedMember(null)}
        title={
          selectedMember
            ? `${selectedMember.profile?.full_name || selectedMember.profile?.email || "Member"}'s Tasks`
            : "Member Tasks"
        }
        maxWidth="max-w-lg"
      >
        {selectedMember && (
          <div className="space-y-2.5">
            {tasks.filter((t) => t.assigned_to === selectedMember.user_id).length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                No tasks assigned to this member yet.
              </p>
            ) : (
              tasks
                .filter((t) => t.assigned_to === selectedMember.user_id)
                .map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-primary)] truncate">{t.title}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {t.due_date ? `Due ${formatDate(t.due_date)}` : "No due date"}
                      </p>
                    </div>
                    <Badge variant={t.status === "completed" ? "accent" : "outline"}>
                      {TASK_STATUS_CONFIG[t.status]?.label || t.status}
                    </Badge>
                  </div>
                ))
            )}
          </div>
        )}
      </Dialog>

      {/* Create / Edit Task Modal */}
      <Dialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editingTask ? "Edit Task" : "New Task"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveTask} className="space-y-3.5">
          <div>
            <Label htmlFor="t-title">Task Title *</Label>
            <Input id="t-title" required value={tTitle} onChange={(e) => setTTitle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="t-desc">Description</Label>
            <Textarea id="t-desc" value={tDesc} onChange={(e) => setTDesc(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="t-assignee">Assigned Team Member</Label>
              <Select id="t-assignee" value={tAssignedTo} onChange={(e) => setTAssignedTo(e.target.value)}>
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.profile?.full_name || m.profile?.email || m.user_id}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="t-comp">Project / Competition</Label>
              <Select
                id="t-comp"
                value={tCompId}
                onChange={(e) => {
                  setTCompId(e.target.value);
                  setTRoundId("");
                }}
              >
                <option value="">None</option>
                {competitions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="t-prio">Priority</Label>
              <Select id="t-prio" value={tPriority} onChange={(e) => setTPriority(e.target.value as TaskPriority)}>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="t-status">Status</Label>
              <Select id="t-status" value={tStatus} onChange={(e) => setTStatus(e.target.value as TaskStatus)}>
                {SIMPLE_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="t-start">Start Date</Label>
              <Input id="t-start" type="date" value={tStartDate} onChange={(e) => setTStartDate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="t-due">Due Date</Label>
              <Input id="t-due" type="date" value={tDueDate} onChange={(e) => setTDueDate(e.target.value)} />
            </div>
          </div>
          {availableRounds.length > 0 && (
            <div>
              <Label htmlFor="t-round">Round (Optional)</Label>
              <Select id="t-round" value={tRoundId} onChange={(e) => setTRoundId(e.target.value)}>
                <option value="">None</option>
                {availableRounds.map((r) => (
                  <option key={r.id} value={r.id}>
                    R{r.round_number}: {r.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingTask ? "Update Task" : "Create Task"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Task Comments Modal */}
      <Dialog
        open={Boolean(detailTask)}
        onOpenChange={(open) => !open && setDetailTask(null)}
        title={detailTask?.title ?? "Task Details"}
      >
        <div className="space-y-4">
          {detailTask?.description && (
            <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-elevated)]/60 rounded-lg p-3">
              {detailTask.description}
            </p>
          )}
          <div className="max-h-64 overflow-y-auto space-y-2.5 pr-1">
            {commentLoading ? (
              <p className="text-xs text-[var(--text-muted)]">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4 text-center">No comments yet.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {c.profile?.full_name || c.profile?.email || "Member"}
                    </span>
                    <span>{formatDateTime(c.created_at)}</span>
                  </div>
                  <p className="mt-1 text-[var(--text-secondary)] whitespace-pre-wrap">{c.content}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleAddComment} className="flex gap-2">
            <Input
              placeholder="Write a comment..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            <Button type="submit" size="sm">
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      </Dialog>
    </MotionPage>
  );
}
