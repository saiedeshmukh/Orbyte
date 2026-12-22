"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Trophy,
  Search,
  ExternalLink,
  RefreshCw,
  Loader2,
  CalendarPlus,
  ArrowRight,
  Mail,
  CheckCircle2,
  Plus,
  Info,
  Sparkles,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { MotionPage, SkeletonBlock } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { cn, daysUntil, formatDate, formatDateTime, formatRelativeDeadline } from "@/shared/lib/utils";
import type { PublicUnstopOpportunity } from "@/backend/lib/unstop";
import type { DetectedUnstopEmail } from "@/backend/lib/gmail";

interface UnstopEventRow {
  id: string;
  unstop_id?: number | null;
  title: string;
  organizer: string;
  category: string;
  mode: "online" | "offline" | "hybrid";
  registration_deadline: string | null;
  event_date: string | null;
  submission_deadline: string | null;
  official_url: string | null;
  status: "interested" | "registered" | "ongoing" | "completed" | "missed";
  shared_with_team?: boolean;
  source_mode: string;
}

const STATUS_BADGE: Record<UnstopEventRow["status"], string> = {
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
  const [syncing, setSyncing] = React.useState(false);
  const [lastSyncAt, setLastSyncAt] = React.useState<string | null>(null);

  const [opportunities, setOpportunities] = React.useState<PublicUnstopOpportunity[]>([]);
  const [trackedEvents, setTrackedEvents] = React.useState<UnstopEventRow[]>([]);

  // Gmail detection state
  const [gmailConfigured, setGmailConfigured] = React.useState(false);
  const [gmailConnected, setGmailConnected] = React.useState(false);
  const [gmailEmail, setGmailEmail] = React.useState<string | null>(null);
  const [pendingConfirmations, setPendingConfirmations] = React.useState<DetectedUnstopEmail[]>([]);

  // Discovery filters
  const [search, setSearch] = React.useState("");
  const [timeFilter, setTimeFilter] = React.useState<"all" | "upcoming" | "closing_soon">("all");
  const [modeFilter, setModeFilter] = React.useState("all");
  const [catFilter, setCatFilter] = React.useState("all");

  // Optional Manual Fallback
  const [fallbackOpen, setFallbackOpen] = React.useState(false);
  const [mTitle, setMTitle] = React.useState("");
  const [mOrg, setMOrg] = React.useState("Unstop");
  const [mDate, setMDate] = React.useState("");
  const [mUrl, setMUrl] = React.useState("");
  const [mSaving, setMSaving] = React.useState(false);

  const loadAll = React.useCallback(
    async (refresh = false) => {
      if (!activeWorkspace?.id) return;
      if (!refresh) setLoading(true);
      try {
        const [discRes, evRes, gmRes] = await Promise.all([
          fetch(`/api/unstop/discover?workspaceId=${activeWorkspace.id}${refresh ? "&refresh=1" : ""}`, {
            cache: "no-store",
          }).then((r) => r.json()),
          fetch(`/api/unstop/events?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) =>
            r.json()
          ),
          fetch("/api/gmail/status", { cache: "no-store" }).then((r) => r.json()),
        ]);

        setOpportunities(discRes.opportunities ?? []);
        setLastSyncAt(discRes.lastSyncAt ?? null);
        setTrackedEvents(evRes.events ?? []);
        setGmailConfigured(Boolean(gmRes.configured));
        setGmailConnected(Boolean(gmRes.connected));
        setGmailEmail(gmRes.connection?.email ?? null);
      } finally {
        setLoading(false);
      }
    },
    [activeWorkspace?.id]
  );

  const runFullSync = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/unstop/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: activeWorkspace.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Sync failed", description: data.error, variant: "error" });
        return;
      }
      setPendingConfirmations(data.pendingConfirmations ?? []);
      toast({
        title: "Unstop synchronized",
        description: `${data.catalogCount} opportunities • ${data.autoRegisteredCount} registrations detected.`,
        variant: "success",
      });
      await loadAll(false);
    } finally {
      setSyncing(false);
    }
  }, [activeWorkspace?.id, loadAll, toast]);

  React.useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const handleSaveAsInterested = async (opp: PublicUnstopOpportunity) => {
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
        status: "interested",
        shared_with_team: false,
        source_mode: "catalog",
      }),
    });
    if (evRes.status === 409) {
      toast({ title: "Already saved", description: opp.title, variant: "info" });
      return;
    }
    if (!evRes.ok) {
      const d = await evRes.json().catch(() => ({}));
      toast({ title: "Could not save event", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Saved as Interested", description: opp.title, variant: "success" });
    loadAll(false);
  };

  const handleConfirmPendingEmail = async (item: DetectedUnstopEmail) => {
    if (!activeWorkspace?.id) return;
    const today = new Date().toISOString().slice(0, 10);
    await fetch("/api/unstop/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        title: item.eventName,
        organizer: "Unstop",
        official_url: item.unstopUrl,
        event_date: item.detectedDate || today,
        status: "registered",
        shared_with_team: false,
        notes: `Confirmed from Gmail: "${item.subject}"`,
        source_mode: "gmail_auto",
      }),
    });
    await fetch("/api/unstop/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        title: item.eventName,
        organizer: "Unstop",
        source_url: item.unstopUrl,
        event_date: item.detectedDate || today,
        shared_with_team: false,
        create_competition: false,
      }),
    });
    setPendingConfirmations((prev) => prev.filter((p) => p.messageId !== item.messageId));
    toast({ title: "Registration confirmed", description: item.eventName, variant: "success" });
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

  // A. Registered Events (TOP SECTION)
  const registeredEvents = React.useMemo(
    () =>
      trackedEvents.filter((e) =>
        ["registered", "ongoing", "completed"].includes(e.status)
      ),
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
            {lastSyncAt ? `Last synced ${formatDateTime(lastSyncAt)}` : "Syncing live opportunities..."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!gmailConnected && gmailConfigured && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                window.location.href = "/api/gmail/connect?next=/integrations/unstop";
              }}
            >
              <Mail className="h-3.5 w-3.5 text-violet-400" />
              Connect Gmail Detection
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setFallbackOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Manually
          </Button>
          <Button size="sm" onClick={runFullSync} disabled={syncing}>
            <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
            {syncing ? "Syncing..." : "Sync Now"}
          </Button>
        </div>
      </div>

      {/* Gmail Detection Info / Ambiguous Confirmations */}
      {gmailConnected ? (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
          <span className="flex items-center gap-2 text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Gmail registration detection active ({gmailEmail || "Read-only"})
          </span>
        </div>
      ) : !gmailConfigured ? (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
          <Info className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
          <span>
            Automatic Gmail registration detection requires Google OAuth credentials. You can still mark events as Registered or discover opportunities below.
          </span>
        </div>
      ) : null}

      {pendingConfirmations.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-amber-300">
              Confirm Detected Registrations ({pendingConfirmations.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendingConfirmations.map((item) => (
              <div
                key={item.messageId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">{item.eventName}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{item.subject}</p>
                </div>
                <Button size="sm" onClick={() => handleConfirmPendingEmail(item)}>
                  Confirm Registration
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* A. REGISTERED EVENTS — TOP SECTION */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              Registered Events
              <Badge variant="accent">{registeredEvents.length}</Badge>
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Hackathons and competitions you have registered for
            </p>
          </div>
        </div>

        {loading ? (
          <SkeletonBlock className="h-32 rounded-xl" />
        ) : registeredEvents.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No registered Unstop events yet"
            description="Connect Gmail to auto-detect registrations, or register for an opportunity below and mark it Registered."
          />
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
                  {registeredEvents.map((ev) => {
                    const nextDl = ev.submission_deadline || ev.registration_deadline;
                    return (
                      <tr key={ev.id} className="hover:bg-[var(--bg-elevated)]/50 transition-colors">
                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                          <Link href={`/integrations/unstop/${ev.id}`} className="hover:text-indigo-400">
                            {ev.title}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">{ev.organizer}</td>
                        <td className="px-4 py-3">
                          <Badge className={STATUS_BADGE[ev.status]}>{ev.status}</Badge>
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
                            <Link href={`/integrations/unstop/${ev.id}`}>
                              <Button size="sm" variant="secondary" className="h-7 px-2.5 text-[11px]">
                                View Details <ArrowRight className="h-3 w-3" />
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

      {/* B. DISCOVER OPPORTUNITIES — BOTTOM SECTION */}
      <section className="space-y-4 pt-2 border-t border-[var(--border-subtle)]">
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
                    <div className="flex items-center gap-2">
                      {!isSaved ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => handleSaveAsInterested(opp)}
                        >
                          <CalendarPlus className="h-3 w-3" />
                          Save
                        </Button>
                      ) : (
                        <Badge variant="outline">Saved</Badge>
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
      </section>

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
