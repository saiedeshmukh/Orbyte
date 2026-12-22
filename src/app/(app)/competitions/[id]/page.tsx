"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  ExternalLink,
  GitBranch,
  Globe,
  Layers,
  Loader2,
  Plus,
  Rocket,
  Trash2,
  Trophy,
  FileText,
} from "lucide-react";
import {
  COMPETITION_STATUS_CONFIG,
  ROUND_STATUS_CONFIG,
  TASK_PRIORITY_CONFIG,
  TASK_STATUS_CONFIG,
} from "@/shared/lib/constants";
import { cn, formatDate, formatRelativeDeadline } from "@/shared/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { CompetitionFormDialog } from "@/components/competitions/competition-form-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import type { Competition, Round, RoundStatus, Task } from "@/types/database";

export default function CompetitionDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { activeWorkspace } = useWorkspace();

  const [competition, setCompetition] = React.useState<Competition | null>(null);
  const [rounds, setRounds] = React.useState<Round[]>([]);
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [editOpen, setEditOpen] = React.useState(false);
  const [roundDialogOpen, setRoundDialogOpen] = React.useState(false);
  const [editingRound, setEditingRound] = React.useState<Round | null>(null);

  const [rNumber, setRNumber] = React.useState("1");
  const [rName, setRName] = React.useState("");
  const [rDesc, setRDesc] = React.useState("");
  const [rReq, setRReq] = React.useState("");
  const [rStart, setRStart] = React.useState("");
  const [rDeadline, setRDeadline] = React.useState("");
  const [rResultDate, setRResultDate] = React.useState("");
  const [rStatus, setRStatus] = React.useState<RoundStatus>("upcoming");
  const [rSubUrl, setRSubUrl] = React.useState("");
  const [rNotes, setRNotes] = React.useState("");
  const [rSaving, setRSaving] = React.useState(false);
  const [rError, setRError] = React.useState<string | null>(null);

  const fetchDetail = React.useCallback(async () => {
    if (!params?.id) return;
    const res = await fetch(`/api/competitions/${params.id}`);
    if (res.ok) {
      const data = await res.json();
      setCompetition(data.competition ?? null);
      setRounds(data.rounds ?? []);
      setTasks(data.tasks ?? []);
    } else {
      setCompetition(null);
    }
    setLoading(false);
  }, [params?.id]);

  React.useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const openNewRound = (suggestedNumber?: number) => {
    const nextNum =
      suggestedNumber ??
      (rounds.length > 0 ? Math.max(...rounds.map((r) => r.round_number)) + 1 : 1);
    setEditingRound(null);
    setRNumber(String(nextNum));
    setRName(`Round ${nextNum}`);
    setRDesc("");
    setRReq("");
    setRStart("");
    setRDeadline("");
    setRResultDate("");
    setRStatus("upcoming");
    setRSubUrl("");
    setRNotes("");
    setRError(null);
    setRoundDialogOpen(true);
  };

  const openEditRound = (r: Round) => {
    setEditingRound(r);
    setRNumber(String(r.round_number));
    setRName(r.name);
    setRDesc(r.description ?? "");
    setRReq(r.requirements ?? "");
    setRStart(r.start_date ? r.start_date.slice(0, 10) : "");
    setRDeadline(r.deadline ? r.deadline.slice(0, 10) : "");
    setRResultDate(r.result_date ? r.result_date.slice(0, 10) : "");
    setRStatus(r.status);
    setRSubUrl(r.submission_url ?? "");
    setRNotes(r.notes ?? "");
    setRError(null);
    setRoundDialogOpen(true);
  };

  const handleSaveRound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !competition?.id) return;
    setRSaving(true);
    setRError(null);

    try {
      const res = await fetch("/api/rounds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingRound?.id ? { id: editingRound.id } : {}),
          competition_id: competition.id,
          workspace_id: activeWorkspace.id,
          round_number: Number(rNumber) || 1,
          name: rName.trim(),
          description: rDesc.trim() || null,
          requirements: rReq.trim() || null,
          start_date: rStart ? new Date(`${rStart}T09:00:00Z`).toISOString() : null,
          deadline: rDeadline ? new Date(`${rDeadline}T23:59:00Z`).toISOString() : null,
          result_date: rResultDate ? new Date(`${rResultDate}T18:00:00Z`).toISOString() : null,
          status: rStatus,
          submission_url: rSubUrl.trim() || null,
          notes: rNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save round");
      setRoundDialogOpen(false);
      fetchDetail();
    } catch (err) {
      setRError(err instanceof Error ? err.message : "Failed to save round");
    } finally {
      setRSaving(false);
    }
  };

  const handleClearRound = async (r: Round) => {
    if (!competition?.id) return;
    await fetch("/api/rounds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...r, status: "cleared" }),
    });
    const nextNum = r.round_number + 1;
    await fetch(`/api/competitions/${competition.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_round_number: nextNum, status: "shortlisted" }),
    });
    await fetchDetail();
    openNewRound(nextNum);
  };

  const handleDeleteRound = async (r: Round) => {
    await fetch(`/api/rounds?id=${r.id}`, { method: "DELETE" });
    fetchDetail();
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-zinc-400 py-12 justify-center">
        <Loader2 className="h-4 w-4 animate-spin text-orange-400" />
        Loading competition details...
      </div>
    );
  }

  if (!competition) {
    return (
      <EmptyState
        icon={Trophy}
        title="Competition not found"
        description="This competition may have been deleted or belongs to another workspace."
        action={
          <Button variant="outline" onClick={() => router.push("/competitions")}>
            Back to My Competitions
          </Button>
        }
      />
    );
  }

  const sCfg = COMPETITION_STATUS_CONFIG[competition.status];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/competitions"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to My Competitions
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-zinc-100">{competition.name}</h1>
            <Badge className={sCfg.color}>{sCfg.label}</Badge>
            <Badge variant="outline">{competition.category}</Badge>
          </div>
          <p className="text-xs text-zinc-400">
            {competition.organizer || "Organizer TBA"}
            {competition.platform ? ` • ${competition.platform}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button size="sm" onClick={() => openNewRound()}>
            <Plus className="h-3.5 w-3.5" />
            Add Round
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Details & Links</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {competition.description && (
              <p className="text-zinc-300 leading-relaxed whitespace-pre-wrap">
                {competition.description}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-[#222630] bg-[#0d0f13] p-3">
                <span className="text-[11px] text-zinc-500">Registration Date</span>
                <p className="mt-1 font-medium text-zinc-200">
                  {formatDate(competition.registration_date)}
                </p>
              </div>
              <div className="rounded-lg border border-[#222630] bg-[#0d0f13] p-3">
                <span className="text-[11px] text-zinc-500">Submission Deadline</span>
                <p className="mt-1 font-medium text-orange-300">
                  {formatDate(competition.submission_deadline)}
                </p>
              </div>
              <div className="rounded-lg border border-[#222630] bg-[#0d0f13] p-3">
                <span className="text-[11px] text-zinc-500">Result Date</span>
                <p className="mt-1 font-medium text-zinc-200">
                  {formatDate(competition.result_announcement_date)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {competition.official_url && (
                <a
                  href={competition.official_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262b36] bg-[#151820] px-3 py-1.5 text-xs text-zinc-200 hover:border-orange-500/40"
                >
                  <Globe className="h-3.5 w-3.5 text-zinc-400" />
                  Website
                  <ExternalLink className="h-3 w-3 text-zinc-500" />
                </a>
              )}
              {competition.registration_url && (
                <a
                  href={competition.registration_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262b36] bg-[#151820] px-3 py-1.5 text-xs text-zinc-200 hover:border-orange-500/40"
                >
                  <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                  Registration
                  <ExternalLink className="h-3 w-3 text-zinc-500" />
                </a>
              )}
              {competition.github_url && (
                <a
                  href={competition.github_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262b36] bg-[#151820] px-3 py-1.5 text-xs text-zinc-200 hover:border-orange-500/40"
                >
                  <GitBranch className="h-3.5 w-3.5 text-zinc-400" />
                  GitHub
                  <ExternalLink className="h-3 w-3 text-zinc-500" />
                </a>
              )}
              {competition.deployment_url && (
                <a
                  href={competition.deployment_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262b36] bg-[#151820] px-3 py-1.5 text-xs text-zinc-200 hover:border-orange-500/40"
                >
                  <Rocket className="h-3.5 w-3.5 text-zinc-400" />
                  Deployment
                  <ExternalLink className="h-3 w-3 text-zinc-500" />
                </a>
              )}
              {competition.submission_url && (
                <a
                  href={competition.submission_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#262b36] bg-[#151820] px-3 py-1.5 text-xs text-zinc-200 hover:border-orange-500/40"
                >
                  <FileText className="h-3.5 w-3.5 text-zinc-400" />
                  Submission
                  <ExternalLink className="h-3 w-3 text-zinc-500" />
                </a>
              )}
            </div>

            {competition.notes && (
              <div className="rounded-lg border border-[#222630] bg-[#0d0f13] p-3">
                <p className="text-[11px] font-semibold text-zinc-400 mb-1">Notes</p>
                <p className="text-zinc-300 whitespace-pre-wrap">{competition.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Linked Tasks</CardTitle>
              <CardDescription>{tasks.length} task(s)</CardDescription>
            </div>
            <Link href="/tasks" className="text-xs text-orange-400 hover:text-orange-300">
              Manage
            </Link>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No linked tasks yet.</p>
            ) : (
              <div className="space-y-2">
                {tasks.map((t) => (
                  <div key={t.id} className="rounded-lg border border-[#222630] bg-[#0d0f13] p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-200 truncate">{t.title}</span>
                      <Badge className={TASK_STATUS_CONFIG[t.status].color}>
                        {TASK_STATUS_CONFIG[t.status].label}
                      </Badge>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-zinc-500">
                      <span className={cn("capitalize px-1.5 rounded border", TASK_PRIORITY_CONFIG[t.priority].color)}>
                        {t.priority}
                      </span>
                      <span>{formatRelativeDeadline(t.due_date)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Round-wise Timeline */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-orange-400" />
              Round-wise Timeline
            </CardTitle>
            <CardDescription>
              Dates can remain unannounced (TBA) until officially released.
            </CardDescription>
          </div>
          <Button size="sm" variant="secondary" onClick={() => openNewRound()}>
            <Plus className="h-3.5 w-3.5" />
            Add Round
          </Button>
        </CardHeader>
        <CardContent>
          {rounds.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No rounds yet"
              description="Add Round 1 to track deadlines, requirements, and submission links."
              action={
                <Button size="sm" onClick={() => openNewRound(1)}>
                  <Plus className="h-3.5 w-3.5" />
                  Create Round 1
                </Button>
              }
            />
          ) : (
            <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-[#262b36]">
              {rounds.map((r) => {
                const cfg = ROUND_STATUS_CONFIG[r.status];
                const isDone = ["cleared", "rejected", "completed"].includes(r.status);
                return (
                  <div key={r.id} className="relative">
                    <span
                      className={cn(
                        "absolute -left-[22px] top-4 h-3 w-3 rounded-full border-2 border-[#090a0c]",
                        r.status === "cleared"
                          ? "bg-emerald-400"
                          : r.status === "rejected"
                          ? "bg-red-400"
                          : r.status === "in_progress"
                          ? "bg-orange-400"
                          : "bg-zinc-600"
                      )}
                    />
                    <div className="rounded-xl border border-[#222630] bg-[#0d0f13] p-4 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-orange-400 font-semibold">
                            R{r.round_number}
                          </span>
                          <h3 className="text-sm font-semibold text-zinc-100">{r.name}</h3>
                          <Badge className={cfg.color}>{cfg.label}</Badge>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!isDone && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 text-[11px]"
                              onClick={() => handleClearRound(r)}
                            >
                              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                              Cleared & Next
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditRound(r)}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-[#1a1e26] hover:text-zinc-100 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRound(r)}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-red-950/50 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {r.description && <p className="text-xs text-zinc-300">{r.description}</p>}
                      {r.requirements && (
                        <p className="text-xs text-zinc-400">
                          <span className="text-zinc-500">Requirements: </span>
                          {r.requirements}
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-zinc-400">
                        <div>Start: <span className="text-zinc-200">{formatDate(r.start_date)}</span></div>
                        <div>Deadline: <span className="text-orange-300">{formatDate(r.deadline)}</span></div>
                        <div>Results: <span className="text-zinc-200">{formatDate(r.result_date)}</span></div>
                      </div>
                      {r.submission_url && (
                        <a
                          href={r.submission_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-orange-400 hover:text-orange-300"
                        >
                          Submission Link <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <CompetitionFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        initialData={competition}
        onSaved={fetchDetail}
      />

      <Dialog
        open={roundDialogOpen}
        onOpenChange={setRoundDialogOpen}
        title={editingRound ? `Edit Round ${editingRound.round_number}` : "Add Round"}
        description="Leave dates blank if unannounced."
      >
        <form onSubmit={handleSaveRound} className="space-y-4">
          {rError && (
            <div className="rounded-lg border border-red-800/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {rError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="r-num">Round #</Label>
              <Input id="r-num" type="number" min={1} required value={rNumber} onChange={(e) => setRNumber(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="r-name">Round Name *</Label>
              <Input id="r-name" required value={rName} onChange={(e) => setRName(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="r-status">Status</Label>
              <Select id="r-status" value={rStatus} onChange={(e) => setRStatus(e.target.value as RoundStatus)}>
                {Object.entries(ROUND_STATUS_CONFIG).map(([key, cfg]) => (
                  <option key={key} value={key}>{cfg.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="r-start">Start Date</Label>
              <Input id="r-start" type="date" value={rStart} onChange={(e) => setRStart(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="r-dead">Deadline</Label>
              <Input id="r-dead" type="date" value={rDeadline} onChange={(e) => setRDeadline(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="r-res">Result Date</Label>
              <Input id="r-res" type="date" value={rResultDate} onChange={(e) => setRResultDate(e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="r-req">Requirements</Label>
            <Input id="r-req" placeholder="Pitch deck, GitHub repo, demo video" value={rReq} onChange={(e) => setRReq(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="r-sub">Submission URL</Label>
            <Input id="r-sub" type="url" placeholder="https://..." value={rSubUrl} onChange={(e) => setRSubUrl(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="r-desc">Description</Label>
            <Textarea id="r-desc" value={rDesc} onChange={(e) => setRDesc(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="r-notes">Notes</Label>
            <Textarea id="r-notes" value={rNotes} onChange={(e) => setRNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setRoundDialogOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={rSaving}>
              {rSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingRound ? "Save Round" : "Add Round"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
