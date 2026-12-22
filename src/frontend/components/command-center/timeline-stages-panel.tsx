"use client";

import * as React from "react";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/shared/lib/utils";
import type {
  HackathonMilestone,
  MilestoneKind,
  ProjectStage,
  ProjectStageStatus,
  TeamMemberWorkload,
} from "@/types/database";

const MILESTONE_KINDS: Array<{ value: MilestoneKind; label: string }> = [
  { value: "registration_deadline", label: "Registration Deadline" },
  { value: "team_formation", label: "Team Formation" },
  { value: "idea_submission", label: "Idea Submission" },
  { value: "round_deadline", label: "Round Deadline" },
  { value: "prototype_submission", label: "Prototype Submission" },
  { value: "final_submission", label: "Final Submission" },
  { value: "presentation_demo", label: "Presentation / Demo" },
  { value: "result_announcement", label: "Result Announcement" },
  { value: "custom", label: "Custom Milestone" },
];

export function TimelineStagesPanel({
  workspaceId,
  competitionId,
  milestones,
  stages,
  team,
  onRefresh,
}: {
  workspaceId: string;
  competitionId: string;
  milestones: HackathonMilestone[];
  stages: ProjectStage[];
  team: TeamMemberWorkload[];
  onRefresh: () => Promise<void>;
}) {
  const [showAdd, setShowAdd] = React.useState(false);
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState<MilestoneKind>("round_deadline");
  const [dueDate, setDueDate] = React.useState("");
  const [assignedTo, setAssignedTo] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  async function handleCreateMilestone(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/command-center/milestones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: workspaceId,
          competition_id: competitionId,
          name: name.trim(),
          kind,
          due_date: dueDate ? `${dueDate}T18:00:00.000Z` : null,
          assigned_to: assignedTo || null,
        }),
      });
      if (res.ok) {
        setName("");
        setDueDate("");
        setAssignedTo("");
        setShowAdd(false);
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleMilestone(m: HackathonMilestone) {
    const nextStatus = m.status === "completed" ? "upcoming" : "completed";
    await fetch("/api/command-center/milestones", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: m.id,
        workspace_id: workspaceId,
        competition_id: competitionId,
        name: m.name,
        kind: m.kind,
        due_date: m.due_date,
        assigned_to: m.assigned_to,
        status: nextStatus,
      }),
    });
    await onRefresh();
  }

  async function deleteMilestone(id: string) {
    await fetch(`/api/command-center/milestones?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await onRefresh();
  }

  async function updateStage(stage: ProjectStage, status: ProjectStageStatus, progress?: number) {
    await fetch("/api/command-center/stages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: stage.id,
        workspace_id: workspaceId,
        competition_id: competitionId,
        status,
        progress: progress ?? stage.progress,
      }),
    });
    await onRefresh();
  }

  const memberName = (id: string | null) =>
    team.find((m) => m.user_id === id)?.full_name || "Unassigned";

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Timeline & Milestones */}
      <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Timeline & Deadlines
            </h3>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setShowAdd((v) => !v)}>
            <Plus className="h-3.5 w-3.5" />
            Add Milestone
          </Button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleCreateMilestone}
            className="rounded-xl border border-[var(--border-subtle)] bg-black/30 p-3 space-y-2.5"
          >
            <Input
              placeholder="Milestone name (e.g., Prototype Submission)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <div className="grid gap-2 sm:grid-cols-3">
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as MilestoneKind)}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2.5 text-xs text-[var(--text-primary)]"
              >
                {MILESTONE_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2.5 text-xs text-[var(--text-primary)]"
              >
                <option value="">Owner (optional)</option>
                {team.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowAdd(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving..." : "Save & Sync Calendar"}
              </Button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {milestones.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
              No milestones added yet. Add registration, prototype, or final submission milestones to sync with your ORBYTE Calendar.
            </p>
          ) : (
            milestones.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-black/25 px-3 py-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleMilestone(m)}
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                      m.status === "completed"
                        ? "border-[var(--accent-emerald)] bg-[var(--accent-emerald)]/20 text-[var(--accent-emerald)]"
                        : "border-white/25 hover:border-[var(--accent)]"
                    }`}
                    aria-label="Toggle milestone"
                  >
                    {m.status === "completed" && <CheckCircle2 className="h-3 w-3" />}
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-medium ${
                          m.status === "completed"
                            ? "line-through text-[var(--text-muted)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {m.name}
                      </span>
                      {m.status === "overdue" && (
                        <span className="rounded-full bg-[#EF4444]/15 px-2 py-0.5 text-[10px] font-medium text-[#FCA5A5]">
                          Overdue
                        </span>
                      )}
                      {m.source === "unstop" && (
                        <span className="rounded-full bg-[var(--accent-cyan)]/15 px-2 py-0.5 text-[10px] font-mono text-[var(--accent-cyan)]">
                          Unstop Synced
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {m.due_date ? formatDate(m.due_date) : "Date TBA"}
                      </span>
                      <span>· {memberName(m.assigned_to)}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteMilestone(m.id)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-white/5 hover:text-[#FCA5A5]"
                  aria-label="Delete milestone"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 7 Project Development Stages */}
      <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[var(--accent-violet)]" />
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Project Development Stages
            </h3>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {stages.filter((s) => s.status === "completed").length}/{stages.length} done
          </span>
        </div>

        <div className="space-y-2.5">
          {stages.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    0{s.order}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    {s.name}
                  </span>
                  {s.dependencies.length > 0 && (
                    <span className="text-[10px] text-[var(--text-muted)]">
                      (after {s.dependencies.join(", ")})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={s.status}
                    onChange={(e) => updateStage(s, e.target.value as ProjectStageStatus)}
                    className="h-7 rounded-lg border border-[var(--border-subtle)] bg-[#0A0D10] px-2 text-[11px] text-[var(--text-primary)]"
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  <span className="w-9 text-right font-mono text-[11px] text-[var(--text-secondary)]">
                    {s.progress}%
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={s.progress}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    const nextStatus: ProjectStageStatus =
                      val === 100 ? "completed" : val > 0 ? "in_progress" : "not_started";
                    updateStage(s, nextStatus, val);
                  }}
                  className="h-1.5 w-full accent-[#21D4C5] cursor-pointer"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
