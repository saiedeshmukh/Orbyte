"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckSquare,
  LayoutGrid,
  List,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Users,
  Edit3,
} from "lucide-react";
import { TASK_PRIORITY_CONFIG, TASK_STATUS_CONFIG } from "@/lib/constants";
import { cn, daysUntil, formatDate, formatDateTime, formatRelativeDeadline, getInitials } from "@/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import type { Competition, Round, Task, TaskComment, TaskPriority, TaskStatus } from "@/types/database";

const STATUS_COLUMNS: TaskStatus[] = ["todo", "in_progress", "in_review", "completed", "blocked"];

export default function TasksPage() {
  const { activeWorkspace, user, members } = useWorkspace();
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [rounds, setRounds] = React.useState<Round[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [view, setView] = React.useState<"kanban" | "list" | "members">("kanban");
  const [compFilter, setCompFilter] = React.useState("all");
  const [memberFilter, setMemberFilter] = React.useState("all");
  const [onlyMyTasks, setOnlyMyTasks] = React.useState(false);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<Task | null>(null);
  const [tTitle, setTTitle] = React.useState("");
  const [tDesc, setTDesc] = React.useState("");
  const [tCompId, setTCompId] = React.useState("");
  const [tRoundId, setTRoundId] = React.useState("");
  const [tAssignedTo, setTAssignedTo] = React.useState("");
  const [tPriority, setTPriority] = React.useState<TaskPriority>("medium");
  const [tStatus, setTStatus] = React.useState<TaskStatus>("todo");
  const [tDueDate, setTDueDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const [detailTask, setDetailTask] = React.useState<Task | null>(null);
  const [comments, setComments] = React.useState<TaskComment[]>([]);
  const [newComment, setNewComment] = React.useState("");
  const [commentLoading, setCommentLoading] = React.useState(false);

  const fetchData = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    setTasks([]);
    const [tRes, cRes, rRes] = await Promise.all([
      fetch(`/api/tasks?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/rounds?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
    ]);
    setTasks(tRes.tasks ?? []);
    setCompetitions(cRes.competitions ?? []);
    setRounds(rRes.rounds ?? []);
    setLoading(false);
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
    setTDueDate(t.due_date ? t.due_date.slice(0, 10) : "");
    setFormOpen(true);
  };

  const notifyEvent = async (eventType: string, title: string, message: string, taskId?: string) => {
    if (!activeWorkspace?.id) return;
    try {
      await fetch("/api/notifications/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          eventType,
          title,
          message,
          taskId,
        }),
      });
    } catch {
      // Non-blocking
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !tTitle.trim()) return;
    setSaving(true);

    const payload = {
      ...(editingTask?.id ? { id: editingTask.id } : {}),
      workspace_id: activeWorkspace.id,
      competition_id: tCompId || null,
      round_id: tRoundId || null,
      title: tTitle.trim(),
      description: tDesc.trim() || null,
      assigned_to: tAssignedTo || null,
      priority: tPriority,
      status: tStatus,
      due_date: tDueDate ? new Date(`${tDueDate}T23:59:00Z`).toISOString() : null,
    };

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      const savedId = data.task?.id;

      if (savedId && payload.assigned_to && payload.assigned_to !== editingTask?.assigned_to) {
        const assignee = members.find((m) => m.user_id === payload.assigned_to);
        const assigneeName = assignee?.profile?.full_name || assignee?.profile?.email || "a teammate";
        await notifyEvent(
          "task_assigned",
          "Task Assigned",
          `"${payload.title}" assigned to ${assigneeName}.`,
          savedId
        );
      }

      setFormOpen(false);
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
    fetchData();
  };

  const handleDeleteTask = async (t: Task) => {
    await fetch(`/api/tasks?id=${t.id}`, { method: "DELETE" });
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

  const filteredTasks = React.useMemo(() => {
    return tasks.filter((t) => {
      if (compFilter !== "all" && t.competition_id !== compFilter) return false;
      if (onlyMyTasks && user?.id && t.assigned_to !== user.id) return false;
      if (memberFilter !== "all" && t.assigned_to !== memberFilter) return false;
      return true;
    });
  }, [tasks, compFilter, memberFilter, onlyMyTasks, user?.id]);

  const overdueCount = React.useMemo(() => {
    return filteredTasks.filter((t) => {
      if (t.status === "completed" || !t.due_date) return false;
      const d = daysUntil(t.due_date);
      return d !== null && d < 0;
    }).length;
  }, [filteredTasks]);

  const compMap = React.useMemo(() => new Map(competitions.map((c) => [c.id, c])), [competitions]);
  const memberMap = React.useMemo(() => new Map(members.map((m) => [m.user_id, m.profile])), [members]);
  const availableRounds = React.useMemo(
    () => rounds.filter((r) => !tCompId || r.competition_id === tCompId),
    [rounds, tCompId]
  );

  const renderTaskCard = (t: Task) => {
    const pCfg = TASK_PRIORITY_CONFIG[t.priority];
    const comp = t.competition_id ? compMap.get(t.competition_id) : null;
    const assignee = t.assigned_to ? memberMap.get(t.assigned_to) : null;
    const d = daysUntil(t.due_date);
    const isOverdue = t.status !== "completed" && d !== null && d < 0;

    return (
      <div
        key={t.id}
        className={cn(
          "rounded-lg border bg-[var(--bg-elevated)]/60 p-3 space-y-2.5 transition-colors",
          isOverdue
            ? "border-red-500/40"
            : "border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => openComments(t)}
            className="text-left text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] cursor-pointer"
          >
            {t.title}
          </button>
          <Badge className={pCfg.color}>{pCfg.label}</Badge>
        </div>

        {comp && <p className="text-[11px] text-[var(--text-muted)] truncate">{comp.name}</p>}

        <div className="flex items-center justify-between text-[11px]">
          {assignee ? (
            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[9px] font-semibold">
                {getInitials(assignee.full_name, assignee.email)}
              </span>
              <span className="truncate max-w-[90px]">{assignee.full_name || assignee.email}</span>
            </span>
          ) : (
            <span className="text-[var(--text-muted)]">Unassigned</span>
          )}
          <span className={cn(isOverdue ? "text-red-400 font-medium" : "text-[var(--text-muted)]")}>
            {t.due_date ? formatRelativeDeadline(t.due_date) : "No due"}
          </span>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
          <Select
            value={t.status}
            onChange={(e) => handleStatusChange(t, e.target.value as TaskStatus)}
            className="h-7 text-[11px] w-28 px-2"
          >
            {STATUS_COLUMNS.map((st) => (
              <option key={st} value={st}>
                {TASK_STATUS_CONFIG[st].label}
              </option>
            ))}
          </Select>

          <div className="flex items-center gap-1">
            <button type="button" onClick={() => openComments(t)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
              <MessageSquare className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => openEditTask(t)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => handleDeleteTask(t)} className="p-1 text-[var(--text-muted)] hover:text-red-400 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">Tasks</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Organize competition deliverables with Kanban, List, and Member-wise views.
          </p>
        </div>
        <Button onClick={openNewTask}>
          <Plus className="h-4 w-4" />
          New Task
        </Button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyMyTasks((v) => !v)}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors",
              onlyMyTasks
                ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            )}
          >
            My Tasks
          </button>
          {overdueCount > 0 && (
            <Badge className="bg-red-500/10 text-red-400 border-red-500/30">
              <AlertCircle className="h-3 w-3" />
              {overdueCount} overdue
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={compFilter} onChange={(e) => setCompFilter(e.target.value)} className="w-40 h-8 text-xs">
            <option value="all">All competitions</option>
            {competitions.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>

          <Select value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} className="w-36 h-8 text-xs">
            <option value="all">All members</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.profile?.full_name || m.profile?.email}
              </option>
            ))}
          </Select>

          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
            <button
              type="button"
              onClick={() => setView("kanban")}
              className={cn("flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer", view === "kanban" ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs" : "text-[var(--text-muted)]")}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={cn("flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer", view === "list" ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs" : "text-[var(--text-muted)]")}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setView("members")}
              className={cn("flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer", view === "members" ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs" : "text-[var(--text-muted)]")}
            >
              <Users className="h-3.5 w-3.5" />
              Members
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#222630] bg-[#111318] p-8 text-center text-xs text-zinc-400">
          Loading tasks...
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks found"
          description="Create tasks linked to your competitions and track progress across statuses."
          action={
            <Button onClick={openNewTask}>
              <Plus className="h-4 w-4" />
              Create Task
            </Button>
          }
        />
      ) : view === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
          {STATUS_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div key={col} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{TASK_STATUS_CONFIG[col].label}</span>
                  <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5">{colTasks.map(renderTaskCard)}</div>
              </div>
            );
          })}
        </div>
      ) : view === "list" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Task</th>
                  <th className="px-4 py-3 font-medium">Competition</th>
                  <th className="px-4 py-3 font-medium">Assignee</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredTasks.map((t) => {
                  const assignee = t.assigned_to ? memberMap.get(t.assigned_to) : null;
                  const comp = t.competition_id ? compMap.get(t.competition_id) : null;
                  return (
                    <tr key={t.id} className="hover:bg-[var(--bg-elevated)]/60">
                      <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                        <button type="button" onClick={() => openComments(t)} className="hover:text-[var(--accent)] cursor-pointer text-left">
                          {t.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{comp?.name || "General"}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{assignee?.full_name || assignee?.email || "Unassigned"}</td>
                      <td className="px-4 py-3"><Badge className={TASK_PRIORITY_CONFIG[t.priority].color}>{TASK_PRIORITY_CONFIG[t.priority].label}</Badge></td>
                      <td className="px-4 py-3">
                        <Select value={t.status} onChange={(e) => handleStatusChange(t, e.target.value as TaskStatus)} className="h-7 text-[11px] w-28">
                          {STATUS_COLUMNS.map((st) => (
                            <option key={st} value={st}>{TASK_STATUS_CONFIG[st].label}</option>
                          ))}
                        </Select>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{formatDate(t.due_date, "—")}</td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => openEditTask(t)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"><Edit3 className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => handleDeleteTask(t)} className="p-1 text-[var(--text-muted)] hover:text-red-400 cursor-pointer ml-1"><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {members.map((m) => {
            const mTasks = filteredTasks.filter((t) => t.assigned_to === m.user_id);
            return (
              <Card key={m.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-500/20 text-xs font-semibold text-orange-300">
                      {getInitials(m.profile?.full_name, m.profile?.email)}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-zinc-100">{m.profile?.full_name || m.profile?.email}</p>
                      <p className="text-[10px] text-zinc-500">{mTasks.length} tasks</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {mTasks.length === 0 ? <p className="text-xs text-zinc-500 py-4 text-center">No tasks</p> : mTasks.map(renderTaskCard)}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen} title={editingTask ? "Edit Task" : "New Task"}>
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <Label htmlFor="t-title">Task Title *</Label>
            <Input id="t-title" required value={tTitle} onChange={(e) => setTTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="t-comp">Competition</Label>
              <Select id="t-comp" value={tCompId} onChange={(e) => { setTCompId(e.target.value); setTRoundId(""); }}>
                <option value="">General</option>
                {competitions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="t-round">Round</Label>
              <Select id="t-round" value={tRoundId} onChange={(e) => setTRoundId(e.target.value)} disabled={!tCompId}>
                <option value="">None</option>
                {availableRounds.map((r) => <option key={r.id} value={r.id}>R{r.round_number}: {r.name}</option>)}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="t-assign">Assignee</Label>
              <Select id="t-assign" value={tAssignedTo} onChange={(e) => setTAssignedTo(e.target.value)}>
                <option value="">Unassigned</option>
                {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.profile?.full_name || m.profile?.email}</option>)}
              </Select>
            </div>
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
                {STATUS_COLUMNS.map((st) => <option key={st} value={st}>{TASK_STATUS_CONFIG[st].label}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="t-due">Due Date</Label>
              <Input id="t-due" type="date" value={tDueDate} onChange={(e) => setTDueDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="t-desc">Description</Label>
            <Textarea id="t-desc" value={tDesc} onChange={(e) => setTDesc(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingTask ? "Save Task" : "Create Task"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={Boolean(detailTask)} onOpenChange={(open) => !open && setDetailTask(null)} title={detailTask?.title ?? "Task Comments"}>
        <div className="space-y-4">
          <div className="max-h-64 overflow-y-auto space-y-2.5 pr-1">
            {commentLoading ? (
              <p className="text-xs text-zinc-500">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">No comments yet.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="rounded-lg border border-[#222630] bg-[#0d0f13] p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="font-semibold text-zinc-200">{c.profile?.full_name || c.profile?.email || "Member"}</span>
                    <span>{formatDateTime(c.created_at)}</span>
                  </div>
                  <p className="mt-1 text-zinc-300 whitespace-pre-wrap">{c.content}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleAddComment} className="flex gap-2">
            <Input placeholder="Write a comment..." value={newComment} onChange={(e) => setNewComment(e.target.value)} />
            <Button type="submit" size="sm"><Send className="h-3.5 w-3.5" /></Button>
          </form>
        </div>
      </Dialog>
    </div>
  );
}
