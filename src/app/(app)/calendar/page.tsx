"use client";

import * as React from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Plus,
  Sparkles,
  Clock,
  AlertTriangle,
  ExternalLink,
  Trash2,
  Users,
  Lock,
} from "lucide-react";
import { CALENDAR_CATEGORY_CONFIG } from "@/shared/lib/constants";
import { cn, daysUntil, formatDateTime, formatRelativeDeadline } from "@/shared/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { MotionPage, AnimatedNumber, SkeletonBlock } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { UnstopImportDialog } from "@/components/calendar/unstop-import-dialog";
import type { CalendarCategory, CalendarEvent, Competition } from "@/types/database";

export default function CalendarPage() {
  const { activeWorkspace } = useWorkspace();
  const { toast } = useToast();
  const [events, setEvents] = React.useState<CalendarEvent[]>([]);
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [view, setView] = React.useState<"month" | "week" | "agenda">("month");
  const [currentDate, setCurrentDate] = React.useState(new Date());
  const [categoryFilter, setCategoryFilter] = React.useState("all");

  // Add Event modal
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [eTitle, setETitle] = React.useState("");
  const [eCategory, setECategory] = React.useState<CalendarCategory>("other");
  const [eDate, setEDate] = React.useState(format(new Date(), "yyyy-MM-dd"));
  const [eCompId, setECompId] = React.useState("");
  const [eUrl, setEUrl] = React.useState("");
  const [eDesc, setEDesc] = React.useState("");
  const [eShared, setEShared] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  // Unstop / Gmail import modal
  const [unstopOpen, setUnstopOpen] = React.useState(false);

  // Edit / Detail modal
  const [selectedEvent, setSelectedEvent] = React.useState<CalendarEvent | null>(null);
  const [editTitle, setEditTitle] = React.useState("");
  const [editCategory, setEditCategory] = React.useState<CalendarCategory>("other");
  const [editDate, setEditDate] = React.useState("");
  const [editUrl, setEditUrl] = React.useState("");
  const [editDesc, setEditDesc] = React.useState("");
  const [editShared, setEditShared] = React.useState(true);
  const [editStatus, setEditStatus] = React.useState<"active" | "cancelled">("active");
  const [updating, setUpdating] = React.useState(false);

  const fetchEvents = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    setEvents([]);
    const [eRes, cRes] = await Promise.all([
      fetch(`/api/calendar?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) => r.json()),
    ]);
    setEvents(eRes.events ?? []);
    setCompetitions(cRes.competitions ?? []);
    setLoading(false);
  }, [activeWorkspace?.id]);

  React.useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("gmail") === "connected") {
      toast({ title: "Gmail connected", description: "You can now scan for Unstop registrations.", variant: "success" });
      setUnstopOpen(true);
      params.delete("gmail");
      window.history.replaceState({}, "", window.location.pathname);
    } else if (params.get("gmail_error")) {
      toast({
        title: "Gmail authorization failed",
        description: params.get("gmail_error") || "Please retry.",
        variant: "error",
      });
      params.delete("gmail_error");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [toast]);

  const openEventDetail = (ev: CalendarEvent) => {
    setSelectedEvent(ev);
    setEditTitle(ev.title);
    setEditCategory(ev.category);
    setEditDate(ev.start_at ? ev.start_at.slice(0, 10) : format(new Date(), "yyyy-MM-dd"));
    setEditUrl(ev.location_or_url || "");
    setEditDesc(ev.description || "");
    setEditShared(ev.shared_with_team !== false);
    setEditStatus(ev.status === "cancelled" ? "cancelled" : "active");
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !eTitle.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspace_id: activeWorkspace.id,
          competition_id: eCompId || null,
          title: eTitle.trim(),
          category: eCategory,
          start_at: new Date(`${eDate}T12:00:00Z`).toISOString(),
          all_day: true,
          location_or_url: eUrl.trim() || null,
          description: eDesc.trim() || null,
          shared_with_team: activeWorkspace.type === "team" ? eShared : true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Could not add event", description: data.error, variant: "error" });
        return;
      }
      setDialogOpen(false);
      toast({ title: "Event added to calendar", description: eTitle.trim(), variant: "success" });
      setETitle("");
      setEDesc("");
      setEUrl("");
      fetchEvents();
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent) return;
    setUpdating(true);
    try {
      const res = await fetch("/api/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedEvent.id,
          title: editTitle.trim(),
          category: editCategory,
          start_at: new Date(`${editDate}T12:00:00Z`).toISOString(),
          location_or_url: editUrl.trim() || null,
          description: editDesc.trim() || null,
          shared_with_team: editShared,
          status: editStatus,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast({ title: "Update failed", description: d.error, variant: "error" });
        return;
      }
      toast({ title: "Calendar event updated", variant: "success" });
      setSelectedEvent(null);
      fetchEvents();
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return;
    const res = await fetch(`/api/calendar?id=${selectedEvent.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Event removed from calendar", variant: "info" });
      setSelectedEvent(null);
      fetchEvents();
    } else {
      const d = await res.json().catch(() => ({}));
      toast({ title: "Delete failed", description: d.error, variant: "error" });
    }
  };

  const exportIcs = () => {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ORBYTE//Competition Calendar//EN",
    ];
    for (const ev of events) {
      if (ev.status === "cancelled") continue;
      const dt = format(new Date(ev.start_at), "yyyyMMdd");
      lines.push(
        "BEGIN:VEVENT",
        `UID:${ev.id}@orbyte`,
        `DTSTART;VALUE=DATE:${dt}`,
        `SUMMARY:${ev.title.replace(/,/g, "\\,")}`,
        `DESCRIPTION:${(ev.description || ev.location_or_url || "").replace(/\n/g, " ")}`,
        "END:VEVENT"
      );
    }
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "orbyte-calendar.ics";
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Calendar exported", description: "Downloaded orbyte-calendar.ics", variant: "success" });
  };

  const filteredEvents = React.useMemo(() => {
    if (categoryFilter === "all") return events;
    return events.filter((ev) => ev.category === categoryFilter);
  }, [events, categoryFilter]);

  const calendarInsights = React.useMemo(() => {
    const active = events.filter((e) => e.status !== "cancelled");
    const overdue = active.filter((e) => {
      const d = daysUntil(e.start_at);
      return d !== null && d < 0;
    }).length;
    const upcoming7 = active.filter((e) => {
      const d = daysUntil(e.start_at);
      return d !== null && d >= 0 && d <= 7;
    });
    const unstopCount = active.filter((e) => e.source === "unstop").length;
    return { overdue, upcoming7, unstopCount };
  }, [events]);

  const monthDays = React.useMemo(() => {
    const start = startOfWeek(startOfMonth(currentDate));
    const end = endOfWeek(endOfMonth(currentDate));
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [currentDate]);

  const weekDays = React.useMemo(() => {
    const start = startOfWeek(currentDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [currentDate]);

  return (
    <MotionPage className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Calendar</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Track Unstop registrations, submission deadlines, round dates, and smart reminders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            className="border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)]"
            onClick={() => setUnstopOpen(true)}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Import from Unstop
          </Button>
          <Button variant="outline" size="sm" onClick={exportIcs} disabled={events.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export .ICS
          </Button>
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Event
          </Button>
        </div>
      </div>

      {/* Countdown & Smart Reminder Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-amber-500 to-rose-500" />
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Due Next 7 Days</p>
              <p className="text-xl font-bold text-[var(--text-primary)]">
                <AnimatedNumber value={calendarInsights.upcoming7.length} />
              </p>
            </div>
            <Clock className="h-4 w-4 text-[var(--accent)]" />
          </CardContent>
        </Card>
        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-rose-500 to-red-500" />
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Overdue Events</p>
              <p className="text-xl font-bold text-rose-400">
                <AnimatedNumber value={calendarInsights.overdue} />
              </p>
            </div>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </CardContent>
        </Card>
        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-violet-500 to-indigo-500" />
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-[var(--text-muted)]">Unstop Imports</p>
              <p className="text-xl font-bold text-[var(--text-primary)]">
                <AnimatedNumber value={calendarInsights.unstopCount} />
              </p>
            </div>
            <Sparkles className="h-4 w-4 text-violet-400" />
          </CardContent>
        </Card>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setCurrentDate((d) => (view === "week" ? addDays(d, -7) : subMonths(d, 1)))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-semibold text-[var(--text-primary)]">
            {format(currentDate, "MMMM yyyy")}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setCurrentDate((d) => (view === "week" ? addDays(d, 7) : addMonths(d, 1)))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setCurrentDate(new Date())}>
            Today
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-40 h-8 text-xs">
            <option value="all">All categories</option>
            {Object.entries(CALENDAR_CATEGORY_CONFIG).map(([key, cfg]) => (
              <option key={key} value={key}>{cfg.label}</option>
            ))}
          </Select>

          <div className="flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
            {(["month", "week", "agenda"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs capitalize cursor-pointer",
                  view === v ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs" : "text-[var(--text-muted)]"
                )}
              >
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Legend */}
      <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-muted)]">
        {Object.entries(CALENDAR_CATEGORY_CONFIG).map(([key, cfg]) => (
          <div key={key} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", cfg.dot)} />
            <span>{cfg.label}</span>
          </div>
        ))}
      </div>

      {loading ? (
        <SkeletonBlock className="h-96 w-full rounded-xl" />
      ) : view === "month" ? (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-center text-[11px] font-medium text-[var(--text-muted)] py-2">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-subtle)]">
            {monthDays.map((day) => {
              const dayEvents = filteredEvents.filter((ev) => isSameDay(new Date(ev.start_at), day));
              const isToday = isSameDay(day, new Date());
              const inMonth = isSameMonth(day, currentDate);
              return (
                <div key={day.toISOString()} className={cn("min-h-[104px] p-2 space-y-1", !inMonth && "opacity-40")}>
                  <span className={cn("inline-block text-[11px] font-mono px-1.5 py-0.5 rounded", isToday ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-bold" : "text-[var(--text-muted)]")}>
                    {format(day, "d")}
                  </span>
                  <div className="space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => openEventDetail(ev)}
                        title={ev.title}
                        className={cn(
                          "w-full text-left truncate rounded border px-1.5 py-0.5 text-[10px] cursor-pointer hover:opacity-90",
                          CALENDAR_CATEGORY_CONFIG[ev.category].badge,
                          ev.status === "cancelled" && "line-through opacity-50"
                        )}
                      >
                        {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 3 && <p className="text-[10px] text-[var(--text-muted)]">+{dayEvents.length - 3} more</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : view === "week" ? (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
          {weekDays.map((day) => {
            const dayEvents = filteredEvents.filter((ev) => isSameDay(new Date(ev.start_at), day));
            const isToday = isSameDay(day, new Date());
            return (
              <Card key={day.toISOString()} className="p-3 space-y-2">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-xs font-medium text-[var(--text-muted)]">{format(day, "EEE")}</span>
                  <span className={cn("text-xs font-mono px-1.5 py-0.5 rounded", isToday ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-bold" : "text-[var(--text-primary)]")}>
                    {format(day, "MMM d")}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {dayEvents.length === 0 ? <p className="text-[11px] text-[var(--text-muted)] py-3 text-center">No events</p> : dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => openEventDetail(ev)}
                      className={cn(
                        "w-full text-left rounded border p-1.5 text-[11px] cursor-pointer",
                        CALENDAR_CATEGORY_CONFIG[ev.category].badge,
                        ev.status === "cancelled" && "line-through opacity-50"
                      )}
                    >
                      {ev.title}
                    </button>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No calendar events"
          description="Import an Unstop event URL, connect Gmail, or add a deadline manually."
          action={
            <Button size="sm" onClick={() => setUnstopOpen(true)}>
              <Sparkles className="h-3.5 w-3.5" />
              Import Unstop Event
            </Button>
          }
        />
      ) : (
        <Card className="divide-y divide-[var(--border-subtle)]">
          {filteredEvents.map((ev) => {
            const cfg = CALENDAR_CATEGORY_CONFIG[ev.category];
            return (
              <div
                key={ev.id}
                onClick={() => openEventDetail(ev)}
                className="flex items-center justify-between gap-4 px-4 py-3 text-xs hover:bg-[var(--bg-elevated)]/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", cfg.dot)} />
                  <div className="min-w-0">
                    <p className={cn("font-medium text-[var(--text-primary)] truncate", ev.status === "cancelled" && "line-through opacity-60")}>
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {formatDateTime(ev.start_at)} • {formatRelativeDeadline(ev.start_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {ev.shared_with_team === false ? (
                    <Lock className="h-3 w-3 text-[var(--text-muted)]" />
                  ) : activeWorkspace?.type === "team" ? (
                    <Users className="h-3 w-3 text-[var(--accent)]" />
                  ) : null}
                  <Badge className={cfg.badge}>{cfg.label}</Badge>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Add Manual Event Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen} title="Add Event">
        <form onSubmit={handleAddEvent} className="space-y-4">
          <div>
            <Label htmlFor="ev-title">Event Title *</Label>
            <Input id="ev-title" required value={eTitle} onChange={(e) => setETitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label htmlFor="ev-cat">Category</Label>
              <Select id="ev-cat" value={eCategory} onChange={(e) => setECategory(e.target.value as CalendarCategory)}>
                {Object.entries(CALENDAR_CATEGORY_CONFIG).map(([key, cfg]) => (
                  <option key={key} value={key}>{cfg.label}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="ev-date">Date</Label>
              <Input id="ev-date" type="date" required value={eDate} onChange={(e) => setEDate(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="ev-comp">Competition (optional)</Label>
              <Select id="ev-comp" value={eCompId} onChange={(e) => setECompId(e.target.value)}>
                <option value="">None</option>
                {competitions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <Label htmlFor="ev-url">Link / Location</Label>
            <Input id="ev-url" value={eUrl} onChange={(e) => setEUrl(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="ev-desc">Description</Label>
            <Textarea id="ev-desc" value={eDesc} onChange={(e) => setEDesc(e.target.value)} />
          </div>
          {activeWorkspace?.type === "team" && (
            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={eShared}
                onChange={(e) => setEShared(e.target.checked)}
                className="rounded border-[var(--border-strong)]"
              />
              Share with team workspace
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Event
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit / Delete Event Dialog */}
      <Dialog
        open={Boolean(selectedEvent)}
        onOpenChange={(open) => !open && setSelectedEvent(null)}
        title="Manage Calendar Event"
      >
        {selectedEvent && (
          <form onSubmit={handleUpdateEvent} className="space-y-4">
            <div>
              <Label htmlFor="ed-title">Title</Label>
              <Input id="ed-title" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="ed-cat">Category</Label>
                <Select id="ed-cat" value={editCategory} onChange={(e) => setEditCategory(e.target.value as CalendarCategory)}>
                  {Object.entries(CALENDAR_CATEGORY_CONFIG).map(([key, cfg]) => (
                    <option key={key} value={key}>{cfg.label}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="ed-date">Date</Label>
                <Input id="ed-date" type="date" required value={editDate} onChange={(e) => setEditDate(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="ed-status">Status</Label>
                <Select id="ed-status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as "active" | "cancelled")}>
                  <option value="active">Active</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="ed-url">Event URL</Label>
              <div className="flex gap-2">
                <Input id="ed-url" value={editUrl} onChange={(e) => setEditUrl(e.target.value)} />
                {editUrl && (
                  <a href={editUrl} target="_blank" rel="noreferrer">
                    <Button type="button" variant="outline" size="icon">
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </a>
                )}
              </div>
            </div>
            <div>
              <Label htmlFor="ed-desc">Description</Label>
              <Textarea id="ed-desc" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
            </div>
            {activeWorkspace?.type === "team" && (
              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editShared}
                  onChange={(e) => setEditShared(e.target.checked)}
                  className="rounded border-[var(--border-strong)]"
                />
                Share with team workspace
              </label>
            )}
            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="destructive" size="sm" onClick={handleDeleteEvent}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete Event
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setSelectedEvent(null)}>Cancel</Button>
                <Button type="submit" disabled={updating}>
                  {updating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Changes
                </Button>
              </div>
            </div>
          </form>
        )}
      </Dialog>

      {/* Unstop & Gmail Import Dialog */}
      <UnstopImportDialog
        open={unstopOpen}
        onOpenChange={setUnstopOpen}
        workspaceId={activeWorkspace?.id ?? ""}
        workspaceType={activeWorkspace?.type ?? "personal"}
        onImported={fetchEvents}
      />
    </MotionPage>
  );
}
