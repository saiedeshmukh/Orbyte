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
  Sparkles,
} from "lucide-react";
import { COMPETITION_STATUS_CONFIG } from "@/shared/lib/constants";
import { formatDate, formatRelativeDeadline } from "@/shared/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { CompetitionFormDialog } from "@/components/competitions/competition-form-dialog";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { MotionPage, SkeletonBlock } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import type { Competition } from "@/types/database";
import type { PublicUnstopOpportunity } from "@/backend/lib/unstop";

function CompetitionsContent() {
  const { activeWorkspace } = useWorkspace();
  const { toast } = useToast();
  const searchParams = useSearchParams();

  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [opportunities, setOpportunities] = React.useState<PublicUnstopOpportunity[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [oppSearch, setOppSearch] = React.useState("");
  const [oppMode, setOppMode] = React.useState("all");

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
    try {
      const [cRes, dRes] = await Promise.all([
        fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) =>
          r.json()
        ),
        fetch(`/api/unstop/discover?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
          .then((r) => r.json())
          .catch(() => ({ opportunities: [] })),
      ]);
      setCompetitions(cRes.competitions ?? []);
      setOpportunities(dRes.opportunities ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id]);

  React.useEffect(() => {
    fetchCompetitions();
  }, [fetchCompetitions]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const name = deleteTarget.name;
    const res = await fetch(`/api/competitions/${deleteTarget.id}`, { method: "DELETE" });
    if (res.ok) {
      setDeleteTarget(null);
      toast({ title: "Competition deleted", description: `"${name}" was removed.`, variant: "info" });
      fetchCompetitions();
    } else {
      toast({ title: "Failed to delete competition", variant: "error" });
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

  const filteredOpps = React.useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    return opportunities
      .filter((o) => {
        if (oppMode !== "all" && o.mode !== oppMode) return false;
        if (q && !`${o.title} ${o.organizer} ${o.category}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .slice(0, 16);
  }, [opportunities, oppSearch, oppMode]);

  return (
    <MotionPage className="space-y-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Competitions
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Registered competitions first, followed by live public opportunities.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditingItem(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Competition
        </Button>
      </div>

      {/* FIRST: REGISTERED EVENTS */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
            <Trophy className="h-3.5 w-3.5 text-[var(--accent)]" />
            Registered Events ({filtered.length})
          </h2>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <Input
                placeholder="Filter registered..."
                className="pl-8 h-8 text-xs sm:w-52"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="sm:w-40 h-8 text-xs"
            >
              <option value="all">All statuses</option>
              {Object.entries(COMPETITION_STATUS_CONFIG).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {loading ? (
          <SkeletonBlock className="h-32 w-full" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No registered competitions yet"
            description="Add a competition you've entered to track deadlines, rounds, and repositories."
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingItem(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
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
                    <th className="px-4 py-2.5 font-medium">Competition</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Submission</th>
                    <th className="px-4 py-2.5 font-medium">Round</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filtered.map((c) => {
                    const cfg = COMPETITION_STATUS_CONFIG[c.status];
                    return (
                      <tr key={c.id} className="hover:bg-[var(--bg-elevated)]/60 transition-colors">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/competitions/${c.id}`}
                              className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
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
                            {c.project_name ? ` • ${c.project_name}` : ""}
                          </p>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge className={cfg.color}>{cfg.label}</Badge>
                        </td>
                        <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                          <span>{formatDate(c.submission_deadline)}</span>
                          {c.submission_deadline && (
                            <span className="block text-[10px] text-[var(--accent)]">
                              {formatRelativeDeadline(c.submission_deadline)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                          R{c.current_round_number ?? 1}
                        </td>
                        <td className="px-4 py-2.5 text-right">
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
      </section>

      {/* SECOND: DISCOVER OPPORTUNITIES */}
      <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            Discover Opportunities ({filteredOpps.length})
          </h2>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <Input
                placeholder="Search Unstop feed..."
                className="pl-8 h-8 text-xs sm:w-52"
                value={oppSearch}
                onChange={(e) => setOppSearch(e.target.value)}
              />
            </div>
            <Select
              value={oppMode}
              onChange={(e) => setOppMode(e.target.value)}
              className="sm:w-32 h-8 text-xs"
            >
              <option value="all">All modes</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="hybrid">Hybrid</option>
            </Select>
          </div>
        </div>

        {filteredOpps.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No opportunities match your filter"
            description="Open Integrations → Unstop to sync live hackathons."
            action={
              <Link href="/integrations/unstop">
                <Button size="sm" variant="outline">
                  Open Unstop
                </Button>
              </Link>
            }
          />
        ) : (
          <Card className="divide-y divide-[var(--border-subtle)]">
            {filteredOpps.map((opp) => (
              <div
                key={opp.unstop_id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-[var(--bg-elevated)]/40 transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">{opp.title}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {opp.organizer} • {opp.category} • <span className="capitalize">{opp.mode}</span>
                    {opp.registration_deadline ? ` • Reg: ${formatDate(opp.registration_deadline)}` : ""}
                  </p>
                </div>
                <a href={opp.official_url} target="_blank" rel="noreferrer" className="shrink-0">
                  <Button size="sm" variant="outline" className="h-7 text-[11px]">
                    Register on Unstop <ExternalLink className="h-3 w-3" />
                  </Button>
                </a>
              </div>
            ))}
          </Card>
        )}
      </section>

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
    </MotionPage>
  );
}

export default function CompetitionsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-muted)]">
          Loading competitions...
        </div>
      }
    >
      <CompetitionsContent />
    </React.Suspense>
  );
}
