"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Trophy,
  Search,
  ExternalLink,
  Loader2,
  CalendarPlus,
  ArrowRight,
  CheckCircle2,
  Plus,
  Sparkles,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { MotionPage, SkeletonBlock } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { UnstopSyncDialog } from "@/components/unstop/unstop-sync-dialog";
import { daysUntil, formatDate, formatDateTime, formatRelativeDeadline } from "@/shared/lib/utils";
import type { PublicUnstopOpportunity } from "@/backend/lib/unstop";
import { unstopBucket } from "@/shared/lib/unstop-status";

interface UnstopEventRow {
  id: string;
  unstop_id?: number | null;
  unstop_application_id?: string | null;
  title: string;
  organizer: string;
  category: string;
  mode: "online" | "offline" | "hybrid";
  registration_deadline: string | null;
  event_date: string | null;
  submission_deadline: string | null;
  official_url: string | null;
  team_name?: string | null;
  registration_date?: string | null;
  registered_by_email?: string | null;
  form_status?: string | null;
  team_status?: string | null;
  application_status?: string | null;
  status: string;
  shared_with_team?: boolean;
  source_mode: string;
}

const STATUS_BADGE: Record<string, string> = {
  interested: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  registered: "border-indigo-500/35 bg-indigo-500/15 text-indigo-300",
  ongoing: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  completed: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  missed: "border-rose-500/35 bg-rose-500/15 text-rose-300",
};

export default function UnstopIntegrationPage() {
  const { activeWorkspace } = useWorkspace();
  const { toast } = useToast();

  const [loading, setLoading] = React.useState(true);

  const [opportunities, setOpportunities] = React.useState<PublicUnstopOpportunity[]>([]);
  const [trackedEvents, setTrackedEvents] = React.useState<UnstopEventRow[]>([]);
  const [diag, setDiag] = React.useState<{
    storedInWorkspace: number;
    hiddenPrivate: number;
    lastApplicationsSyncAt: string | null;
    syncTokenForThisWorkspace: boolean;
    otherWorkspacesWithEvents: { id: string; name: string; count: number }[];
  } | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "completed" | "interested">("all");
  const [showDiscover, setShowDiscover] = React.useState(false);

  // Discovery filters
  const [search, setSearch] = React.useState("");
  const [timeFilter, setTimeFilter] = React.useState<"all" | "upcoming" | "closing_soon">("all");
  const [modeFilter, setModeFilter] = React.useState("all");
  const [catFilter, setCatFilter] = React.useState("all");

  // Optional Manual Fallback & Sync Setup
  const [syncSetupOpen, setSyncSetupOpen] = React.useState(false);
  const [regSearch, setRegSearch] = React.useState("");
  const [regCatFilter, setRegCatFilter] = React.useState("all");
  const [fallbackOpen, setFallbackOpen] = React.useState(false);
  const [mTitle, setMTitle] = React.useState("");
  const [mOrg, setMOrg] = React.useState("Unstop");
  const [mDate, setMDate] = React.useState("");
  const [mUrl, setMUrl] = React.useState("");
  const [mSaving, setMSaving] = React.useState(false);

  const workspaceId = activeWorkspace?.id;
  const loadAll = React.useCallback(
    async (refresh = false) => {
      if (!workspaceId) return;
      try {
        const evRes = await fetch(`/api/unstop/events?workspaceId=${workspaceId}`, {
          cache: "no-store",
        });
        const evData = await evRes.json().catch(() => ({}));
        if (!evRes.ok) {
          // A failed load must never look like "no events".
          setLoadError(evData.error || `Could not load your events (${evRes.status}).`);
        } else {
          setLoadError(null);
          setTrackedEvents(evData.events ?? []);
          setDiag(evData.diagnostics ?? null);
        }
        const discRes = await fetch(
          `/api/unstop/discover?workspaceId=${workspaceId}${refresh ? "&refresh=1" : ""}`,
          { cache: "no-store" }
        ).then((r) => r.json()).catch(() => ({}));
        setOpportunities(discRes.opportunities ?? []);
      } catch {
        setLoadError("Could not reach Orbyte's server. Check it is running, then retry.");
      } finally {
        setLoading(false);
      }
    },
    [workspaceId]
  );

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await loadAll(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAll]);

  const handleSaveAsInterested = async (opp: PublicUnstopOpportunity, status: "interested" | "registered" = "interested") => {
    if (!activeWorkspace?.id) return;
    const evRes = await fetch("/api/unstop/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        unstop_id: opp.unstop_id,
        title: opp.title,
        organizer: opp.organizer,
        logo_url: opp.logo_url,
        category: opp.category,
        mode: opp.mode,
        eligibility: opp.eligibility,
        location: opp.location,
        prize_pool: opp.prize_pool,
        team_size: opp.team_size,
        description: opp.description,
        registration_deadline: opp.registration_deadline,
        event_date: opp.event_date,
        official_url: opp.official_url,
        status,
        registration_date: status === "registered" ? new Date().toISOString().slice(0, 10) : null,
        shared_with_team: false,
        source_mode: "catalog",
      }),
    });
    if (evRes.status === 409) {
      if (status === "registered") {
        const existing = trackedEvents.find(
          (e) => e.official_url === opp.official_url || e.unstop_id === opp.unstop_id
        );
        if (existing && existing.status === "interested") {
          const patchRes = await fetch(`/api/unstop/events/${existing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "registered",
              registration_date: new Date().toISOString().slice(0, 10),
            }),
          });
          if (patchRes.ok) {
            toast({ title: "Marked as Registered", description: opp.title, variant: "success" });
            loadAll(false);
            return;
          }
        }
      }
      toast({ title: "Already tracked", description: opp.title, variant: "info" });
      return;
    }
    if (!evRes.ok) {
      const d = await evRes.json().catch(() => ({}));
      toast({ title: "Could not save event", description: d.error, variant: "error" });
      return;
    }
    toast({
      title: status === "registered" ? "Added to Registered Events" : "Saved as Interested",
      description: opp.title,
      variant: "success",
    });
    loadAll(false);
  };

  const handleManualFallback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !mTitle.trim()) return;
    setMSaving(true);
    try {
      const res = await fetch("/api/unstop/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          title: mTitle.trim(),
          organizer: mOrg.trim() || "Unstop",
          event_date: mDate || null,
          official_url: mUrl.trim() || null,
          status: "registered",
          shared_with_team: false,
          source_mode: "manual",
        }),
      });
      if (res.ok) {
        toast({ title: "Registered event added", variant: "success" });
        setFallbackOpen(false);
        setMTitle("");
        setMDate("");
        setMUrl("");
        loadAll(false);
      }
    } finally {
      setMSaving(false);
    }
  };

  const handleCreateTask = async (ev: UnstopEventRow) => {
    if (!activeWorkspace?.id) return;
    const due = ev.submission_deadline || ev.event_date || ev.registration_deadline;
    const days = due ? daysUntil(due) : null;
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspace_id: activeWorkspace.id,
        title: `Prepare for ${ev.title}`,
        description: `From Unstop application${ev.organizer ? ` (${ev.organizer})` : ""}.`,
        due_date: due,
        priority: days !== null && days <= 7 ? "high" : "medium",
        status: "todo",
      }),
    });
    if (res.ok) {
      toast({ title: "Task created", description: `Prepare for ${ev.title}`, variant: "success" });
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ title: "Could not create task", description: d.error, variant: "error" });
    }
  };

  // A. Registered Events (TOP SECTION)
  const registeredEvents = React.useMemo(
    () =>
      trackedEvents.filter(
        (e) => statusFilter === "all" || unstopBucket(e.status) === statusFilter
      ),
    [trackedEvents, statusFilter]
  );
  const bucketCounts = React.useMemo(
    () => ({
      all: trackedEvents.length,
      active: trackedEvents.filter((e) => unstopBucket(e.status) === "active").length,
      completed: trackedEvents.filter((e) => unstopBucket(e.status) === "completed").length,
      interested: trackedEvents.filter((e) => unstopBucket(e.status) === "interested").length,
    }),
    [trackedEvents]
  );

  // Saved URLs for quick badge in Discover
  const savedUrlSet = React.useMemo(
    () => new Set(trackedEvents.map((e) => e.official_url).filter(Boolean)),
    [trackedEvents]
  );

  // B. Discover Opportunities (BOTTOM SECTION)
  const filteredOpps = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return opportunities.filter((o) => {
      if (modeFilter !== "all" && o.mode !== modeFilter) return false;
      if (catFilter !== "all" && o.category.toLowerCase() !== catFilter.toLowerCase()) return false;
      if (timeFilter === "closing_soon") {
        const d = daysUntil(o.registration_deadline);
        if (d === null || d < 0 || d > 7) return false;
      } else if (timeFilter === "upcoming") {
        if (o.is_closed) return false;
      }
      if (q && !`${o.title} ${o.organizer} ${o.eligibility ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [opportunities, search, modeFilter, catFilter, timeFilter]);

  return (
    <MotionPage className="space-y-7">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-4">
        <div>
          <Link
            href="/integrations"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Integrations
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <Trophy className="h-5 w-5 text-indigo-400" />
            Unstop
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {activeWorkspace?.name || "Workspace"} · {diag ? `${diag.storedInWorkspace} event(s) stored here` : "loading…"}
            {diag?.lastApplicationsSyncAt
              ? ` · applications last synced ${formatDateTime(diag.lastApplicationsSyncAt)}`
              : " · applications never synced here"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setSyncSetupOpen(true)}>
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            Sync My Applications
          </Button>
          <Button variant="outline" size="sm" onClick={() => setFallbackOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Manually
          </Button>
        </div>
      </div>

      {/* A. REGISTERED EVENTS — TOP SECTION */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              Registered Events
              <Badge variant="accent">{registeredEvents.length}</Badge>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Synced from Unstop My Applications or tracked registrations
            </p>
          </div>
          {registeredEvents.length > 0 && (
            <div className="flex items-center gap-2">
              <Input
                placeholder="Filter registered..."
                value={regSearch}
                onChange={(e) => setRegSearch(e.target.value)}
                className="h-8 w-44 text-xs"
              />
              <Select
                value={regCatFilter}
                onChange={(e) => setRegCatFilter(e.target.value)}
                className="h-8 w-36 text-xs"
              >
                <option value="all">All Categories</option>
                {Array.from(new Set(registeredEvents.map((e) => e.category))).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </div>

        {!loading && trackedEvents.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {(["all", "active", "completed", "interested"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`rounded-full border px-2.5 py-1 text-[11px] capitalize cursor-pointer ${
                  statusFilter === f
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                }`}
              >
                {f} ({bucketCounts[f]})
              </button>
            ))}
          </div>
        )}

        {loadError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-secondary)]">
            <span>{loadError} Your events may still be stored — this is a loading error.</span>
            <Button size="sm" variant="outline" onClick={() => loadAll(false)}>Retry</Button>
          </div>
        )}

        {loading ? (
          <SkeletonBlock className="h-32 rounded-xl" />
        ) : registeredEvents.length === 0 ? (
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4">
            <p className="text-sm text-[var(--text-secondary)]">
              {trackedEvents.length > 0
                ? `No ${statusFilter} events — you have ${trackedEvents.length} stored event(s) in ${activeWorkspace?.name || "this workspace"}. Try the All filter above.`
                : `No events stored in ${activeWorkspace?.name || "this workspace"} yet${diag?.lastApplicationsSyncAt ? ` (applications last synced ${formatDateTime(diag.lastApplicationsSyncAt)}, but nothing was saved)` : " — applications have never been synced here"}.`}
            </p>
            {diag && diag.otherWorkspacesWithEvents.length > 0 && (
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Your events are in another workspace:{" "}
                {diag.otherWorkspacesWithEvents.map((w) => `${w.name} (${w.count})`).join(", ")}.
                Switch workspace in the top bar, or sync again while this workspace is
                active — the extension token is tied to one workspace.
              </p>
            )}
            {diag && diag.hiddenPrivate > 0 && (
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                {diag.hiddenPrivate} event(s) here are private to a teammate and hidden
                from you.
              </p>
            )}
            <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[var(--text-muted)]">
              <li>Click Sync My Applications and generate a token for this workspace.</li>
              <li>Paste the token and the Orbyte URL shown there into the Chrome extension.</li>
              <li>On Unstop, open My Activity → My Applications, scroll so all applications load, then click Sync in the extension.</li>
              <li>The extension confirms which workspace received them — check it matches {activeWorkspace?.name || "this workspace"}.</li>
            </ol>
            <Button size="sm" onClick={() => setSyncSetupOpen(true)}>
              <Sparkles className="h-3.5 w-3.5" />
              Sync My Applications
            </Button>
          </div>
        ) : (
          <Card className="overflow-hidden border-indigo-500/35">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Event</th>
                    <th className="px-4 py-2.5 font-medium">Organizer</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Next Deadline</th>
                    <th className="px-4 py-2.5 font-medium">Event Date</th>
                    <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {registeredEvents
                    .filter((ev) => {
                      if (regCatFilter !== "all" && ev.category !== regCatFilter) return false;
                      const q = regSearch.trim().toLowerCase();
                      if (q && !`${ev.title} ${ev.organizer} ${ev.team_name || ""}`.toLowerCase().includes(q)) {
                        return false;
                      }
                      return true;
                    })
                    .map((ev) => {
                    const nextDl = ev.submission_deadline || ev.registration_deadline;
                    return (
                      <tr key={ev.id} className="hover:bg-[var(--bg-elevated)]/50 transition-colors">
                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                          <Link href={`/integrations/unstop/${ev.id}`} className="hover:text-indigo-400">
                            {ev.title}
                          </Link>
                          {(ev.team_name || ev.registration_date || ev.form_status || ev.team_status) && (
                            <div className="mt-0.5 text-[10px] font-normal text-[var(--text-muted)]">
                              {[
                                ev.team_name ? `Team: ${ev.team_name}` : null,
                                ev.form_status ? `Form: ${ev.form_status}` : null,
                                ev.team_status ? `Team Status: ${ev.team_status}` : null,
                                ev.registration_date ? `Reg: ${formatDate(ev.registration_date)}` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">{ev.organizer}</td>
                        <td className="px-4 py-3">
                          <Badge className={STATUS_BADGE[ev.status] ?? STATUS_BADGE.registered}>{ev.status}</Badge>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {nextDl ? (
                            <span>
                              {formatDate(nextDl)}{" "}
                              <span className="text-[10px] text-[var(--accent)]">
                                ({formatRelativeDeadline(nextDl)})
                              </span>
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {ev.event_date ? formatDate(ev.event_date) : "TBA"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {ev.official_url && (
                              <a
                                href={ev.official_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                title="Official Unstop event"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() => handleCreateTask(ev)}
                            >
                              <Plus className="h-3 w-3" /> Task
                            </Button>
                            <Link href={`/integrations/unstop/${ev.id}`}>
                              <Button size="sm" variant="secondary" className="h-7 px-2.5 text-[11px]">
                                Details <ArrowRight className="h-3 w-3" />
                              </Button>
                            </Link>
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

      {/* B. DISCOVER — collapsed by default; your applications come first */}
      <section className="space-y-4 pt-2 border-t border-[var(--border-subtle)]">
        {!showDiscover ? (
          <button
            type="button"
            onClick={() => setShowDiscover(true)}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Discover new Unstop opportunities ({filteredOpps.length}) →
          </button>
        ) : (
        <>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" />
              Discover Opportunities
              <Badge variant="outline">{filteredOpps.length}</Badge>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Public hackathons and challenges from Unstop — never automatically marked as registered
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="relative sm:col-span-5">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <Input
              placeholder="Search opportunities..."
              className="pl-8 h-9 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value as "all" | "upcoming" | "closing_soon")} className="sm:col-span-3 h-9 text-xs">
            <option value="all">All Open</option>
            <option value="upcoming">Upcoming</option>
            <option value="closing_soon">Closing Soon (7d)</option>
          </Select>
          <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="sm:col-span-2 h-9 text-xs">
            <option value="all">All Categories</option>
            <option value="Hackathon">Hackathons</option>
            <option value="Competition">Competitions</option>
            <option value="Workshop">Workshops</option>
          </Select>
          <Select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} className="sm:col-span-2 h-9 text-xs">
            <option value="all">All Modes</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="hybrid">Hybrid</option>
          </Select>
        </div>

        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <SkeletonBlock key={i} className="h-32 rounded-xl" />
            ))}
          </div>
        ) : filteredOpps.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No opportunities match your filters"
            description="Adjust your filters or click Sync Now to refresh live listings."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredOpps.map((opp) => {
              const isSaved = savedUrlSet.has(opp.official_url);
              return (
                <Card key={opp.unstop_id} className="p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <a
                        href={opp.official_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] truncate block"
                      >
                        {opp.title}
                      </a>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {opp.organizer} • {opp.category} • <span className="capitalize">{opp.mode}</span>
                      </p>
                    </div>
                    {opp.remain_days && (
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {opp.remain_days}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)]">
                      Reg. Deadline:{" "}
                      <strong className="text-[var(--text-secondary)]">
                        {opp.registration_deadline ? formatDate(opp.registration_deadline) : "TBA"}
                      </strong>
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {!isSaved ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => handleSaveAsInterested(opp, "interested")}
                          >
                            <CalendarPlus className="h-3 w-3" />
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => handleSaveAsInterested(opp, "registered")}
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                            Mark Registered
                          </Button>
                        </>
                      ) : (
                        <Badge variant="outline">Tracked</Badge>
                      )}
                      <a href={opp.official_url} target="_blank" rel="noreferrer">
                        <Button size="sm" className="h-7 px-2.5 text-[11px]">
                          Register on Unstop <ExternalLink className="h-3 w-3" />
                        </Button>
                      </a>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
        </>
        )}
      </section>

      {activeWorkspace?.id && (
        <UnstopSyncDialog
          open={syncSetupOpen}
          onOpenChange={setSyncSetupOpen}
          workspaceId={activeWorkspace.id}
          workspaceName={activeWorkspace.name}
          onSynced={() => loadAll(false)}
        />
      )}

      {/* Optional Manual Fallback Modal */}
      <Dialog
        open={fallbackOpen}
        onOpenChange={setFallbackOpen}
        title="Add Unstop Event Manually"
        description="Fallback for events not listed in the public Unstop feed."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleManualFallback} className="space-y-3">
          <div>
            <Label htmlFor="mf-title">Event Title *</Label>
            <Input id="mf-title" required value={mTitle} onChange={(e) => setMTitle(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="mf-org">Organizer</Label>
            <Input id="mf-org" value={mOrg} onChange={(e) => setMOrg(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="mf-date">Event Date</Label>
            <Input id="mf-date" type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="mf-url">Official URL</Label>
            <Input id="mf-url" type="url" value={mUrl} onChange={(e) => setMUrl(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFallbackOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={mSaving}>
              {mSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Event
            </Button>
          </div>
        </form>
      </Dialog>
    </MotionPage>
  );
}
