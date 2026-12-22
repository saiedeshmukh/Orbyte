"use client";

import * as React from "react";
import {
  CheckCircle2,
  Columns3,
  List,
  Plus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatDate } from "@/shared/lib/utils";
import type { Task, TaskPriority, TaskStatus, TeamMemberWorkload } from "@/types/database";

const STATUS_COLUMNS: Array<{ key: TaskStatus; label: string }> = [
  { key: "todo", label: "To Do" },
  { key: "in_progress", label: "In Progress" },
  { key: "in_review", label: "In Review" },
  { key: "completed", label: "Completed" },
  { key: "blocked", label: "Blocked" },
];

export function ExecutionPanel({
  workspaceId,
  competitionId,
  tasks,
  team,
  onRefresh,
}: {
  workspaceId: string;
  competitionId: string;
  tasks: Task[];
  team: TeamMemberWorkload[];
  onRefresh: () => Promise<void>;
}) {
  const { user } = useWorkspace();
  const [view, setView] = React.useState<"list" | "kanban">("list");
  const [filter, setFilter] = React.useState<string>("all");
  const [showAdd, setShowAdd] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [priority, setPriority] = React.useState<TaskPriority>("high");
  const [assignedTo, setAssignedTo] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [dependsOn, setDependsOn] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [nowMs] = React.useState(() => Date.now());
  const filteredTasks = tasks.filter((t) => {
    if (filter === "my") return t.assigned_to === user?.id;
    if (filter === "pending") return t.status === "todo" || t.status === "blocked";
    if (filter === "in_progress") return t.status === "in_progress" || t.status === "in_review";
    if (filter === "completed") return t.status === "completed";
    if (filter === "overdue") {
      return t.status !== "completed" && Boolean(t.due_date) && new Date(t.due_date!).getTime() < nowMs;
    }
    if (filter === "critical") return t.priority === "critical" || t.priority === "high";
    return true;
  });

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          competition_id: competitionId,
          title: title.trim(),
          priority,
          assigned_to: assignedTo || null,
          due_date: dueDate ? `${dueDate}T18:00:00.000Z` : null,
          depends_on: dependsOn ? [dependsOn] : [],
          status: "todo",
        }),
      });
      if (res.ok) {
        setTitle("");
        setDueDate("");
        setAssignedTo("");
        setDependsOn("");
        setShowAdd(false);
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function updateTaskStatus(task: Task, status: TaskStatus) {
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...task,
        workspace_id: workspaceId,
        status,
      }),
    });
    await onRefresh();
  }

  const memberName = (id: string | null) =>
    team.find((m) => m.user_id === id)?.full_name || "Unassigned";

  return (
    <div className="space-y-4">
      {/* Team Accountability */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--accent-cyan)]" />
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Team Accountability & Workload
            </h3>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {team.length} active member{team.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {team.map((m) => (
            <div
              key={m.user_id}
              className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                  {m.full_name}
                </span>
                <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
                  {m.role}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 pt-1 text-center font-mono text-[11px]">
                <div className="rounded bg-white/5 py-1">
                  <div className="text-[var(--text-primary)]">{m.assigned_count}</div>
                  <div className="text-[9px] text-[var(--text-muted)]">Total</div>
                </div>
                <div className="rounded bg-[var(--accent-emerald)]/10 py-1">
                  <div className="text-[var(--accent-emerald)]">{m.completed_count}</div>
                  <div className="text-[9px] text-[var(--text-muted)]">Done</div>
                </div>
                <div className="rounded bg-[var(--accent-cyan)]/10 py-1">
                  <div className="text-[var(--accent-cyan)]">{m.in_progress_count}</div>
                  <div className="text-[9px] text-[var(--text-muted)]">Active</div>
                </div>
                <div className="rounded bg-[#EF4444]/10 py-1">
                  <div className="text-[#FCA5A5]">{m.overdue_count}</div>
                  <div className="text-[9px] text-[var(--text-muted)]">Late</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tasks List & Kanban */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: "All" },
              { id: "my", label: "My Tasks" },
              { id: "pending", label: "Pending" },
              { id: "in_progress", label: "In Progress" },
              { id: "completed", label: "Completed" },
              { id: "overdue", label: "Overdue" },
              { id: "critical", label: "High/Critical" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === f.id
                    ? "bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30"
                    : "text-[var(--text-secondary)] hover:bg-white/5"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-[var(--border-subtle)] bg-black/30 p-0.5">
              <button
                type="button"
                onClick={() => setView("list")}
                className={`rounded-md p-1.5 ${view === "list" ? "bg-white/10 text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}
                aria-label="List view"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setView("kanban")}
                className={`rounded-md p-1.5 ${view === "kanban" ? "bg-white/10 text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}
                aria-label="Kanban view"
              >
                <Columns3 className="h-3.5 w-3.5" />
              </button>
            </div>
            <Button size="sm" variant="default" onClick={() => setShowAdd((v) => !v)}>
              <Plus className="h-3.5 w-3.5" />
              New Task
            </Button>
          </div>
        </div>

        {showAdd && (
          <form
            onSubmit={handleCreateTask}
            className="rounded-xl border border-[var(--border-subtle)] bg-black/30 p-3 space-y-2.5"
          >
            <Input
              placeholder="Task title (e.g., Implement OAuth callback)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <div className="grid gap-2 sm:grid-cols-4">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2.5 text-xs text-[var(--text-primary)]"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2.5 text-xs text-[var(--text-primary)]"
              >
                <option value="">Assignee (optional)</option>
                {team.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              <select
                value={dependsOn}
                onChange={(e) => setDependsOn(e.target.value)}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2.5 text-xs text-[var(--text-primary)]"
              >
                <option value="">Depends on (optional)</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Creating..." : "Create Task"}
              </Button>
            </div>
          </form>
        )}

        {view === "list" ? (
          <div className="space-y-2">
            {filteredTasks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                No tasks match this filter.
              </p>
            ) : (
              filteredTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateTaskStatus(t, t.status === "completed" ? "todo" : "completed")
                      }
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        t.status === "completed"
                          ? "border-[var(--accent-emerald)] bg-[var(--accent-emerald)]/20 text-[var(--accent-emerald)]"
                          : "border-white/25 hover:border-[var(--accent)]"
                      }`}
                      aria-label="Toggle task"
                    >
                      {t.status === "completed" && <CheckCircle2 className="h-3 w-3" />}
                    </button>
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-medium truncate ${
                          t.status === "completed"
                            ? "line-through text-[var(--text-muted)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {t.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {memberName(t.assigned_to)} · {t.priority.toUpperCase()}
                        {t.due_date ? ` · Due ${formatDate(t.due_date)}` : ""}
                        {t.depends_on && t.depends_on.length > 0 ? ` · ${t.depends_on.length} dep` : ""}
                      </div>
                    </div>
                  </div>
                  <select
                    value={t.status}
                    onChange={(e) => updateTaskStatus(t, e.target.value as TaskStatus)}
                    className="h-7 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2 text-[11px] text-[var(--text-primary)]"
                  >
                    {STATUS_COLUMNS.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-5">
            {STATUS_COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.key);
              return (
                <div
                  key={col.key}
                  className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                    <span>{col.label}</span>
                    <span className="font-mono text-[var(--text-muted)]">{colTasks.length}</span>
                  </div>
                  <div className="space-y-2">
                    {colTasks.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] p-2.5 space-y-1.5"
                      >
                        <div className="text-xs font-medium text-[var(--text-primary)] line-clamp-2">
                          {t.title}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {memberName(t.assigned_to)} · {t.priority}
                        </div>
                        <select
                          value={t.status}
                          onChange={(e) => updateTaskStatus(t, e.target.value as TaskStatus)}
                          className="h-6 w-full rounded border border-[var(--border-subtle)] bg-black/40 px-1.5 text-[10px] text-[var(--text-secondary)]"
                        >
                          {STATUS_COLUMNS.map((c) => (
                            <option key={c.key} value={c.key}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
