"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Search,
  Trash2,
  Edit3,
  ExternalLink,
  Trophy,
  ArrowRight,
} from "lucide-react";
import { COMPETITION_STATUS_CONFIG } from "@/lib/constants";
import { formatDate, formatRelativeDeadline } from "@/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { CompetitionFormDialog } from "@/components/competitions/competition-form-dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import type { Competition } from "@/types/database";

function CompetitionsContent() {
  const { activeWorkspace } = useWorkspace();
  const searchParams = useSearchParams();

  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<Competition | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Competition | null>(null);

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      setEditingItem(null);
      setFormOpen(true);
    }
  }, [searchParams]);

  const fetchCompetitions = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    setCompetitions([]);
    const res = await fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" });
    const data = await res.json();
    setCompetitions(data.competitions ?? []);
    setLoading(false);
  }, [activeWorkspace?.id]);

  React.useEffect(() => {
    fetchCompetitions();
  }, [fetchCompetitions]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/competitions/${deleteTarget.id}`, { method: "DELETE" });
    if (res.ok) {
      setDeleteTarget(null);
      fetchCompetitions();
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return competitions.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.organizer} ${c.platform ?? ""} ${c.project_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [competitions, search, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Competitions
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Track competitions, deadlines, project links, and round-by-round progress.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingItem(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add Competition
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <Input
            placeholder="Search by name, organizer, platform, or project..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-48"
        >
          <option value="all">All statuses</option>
          {Object.entries(COMPETITION_STATUS_CONFIG).map(([key, cfg]) => (
            <option key={key} value={key}>
              {cfg.label}
            </option>
          ))}
        </Select>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          Loading competitions...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No competitions found"
          description="Add your first competition in under a minute to start tracking deadlines and rounds."
          action={
            <Button
              onClick={() => {
                setEditingItem(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Competition
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Competition</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Reg. Date</th>
                  <th className="px-4 py-3 font-medium">Submission</th>
                  <th className="px-4 py-3 font-medium">Round</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((c) => {
                  const cfg = COMPETITION_STATUS_CONFIG[c.status];
                  return (
                    <tr key={c.id} className="hover:bg-[var(--bg-elevated)]/60 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/competitions/${c.id}`}
                            className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            {c.name}
                          </Link>
                          {c.official_url && (
                            <a
                              href={c.official_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {c.organizer || "Organizer TBA"}
                          {c.platform ? ` • ${c.platform}` : ""}
                          {c.project_name ? ` • ${c.project_name}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className={cfg.color}>{cfg.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        {formatDate(c.registration_date)}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">
                        <div>{formatDate(c.submission_deadline)}</div>
                        {c.submission_deadline && (
                          <div className="text-[10px] text-[var(--accent)]">
                            {formatRelativeDeadline(c.submission_deadline)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                        R{c.current_round_number ?? 1}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/competitions/${c.id}`}
                            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--accent)]"
                            title="Open workspace"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(c);
                              setFormOpen(true);
                            }}
                            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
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

      <CompetitionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        initialData={editingItem}
        onSaved={fetchCompetitions}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Competition"
        description={`Are you sure you want to delete "${deleteTarget?.name}"? This also removes its rounds and calendar events.`}
        maxWidth="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete}>
            Delete
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function CompetitionsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="rounded-xl border border-[#222630] bg-[#111318] p-8 text-center text-xs text-zinc-400">
          Loading competitions...
        </div>
      }
    >
      <CompetitionsContent />
    </React.Suspense>
  );
}
