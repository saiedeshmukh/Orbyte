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
import { CalendarDays, ChevronLeft, ChevronRight, Download, Loader2, Plus } from "lucide-react";
import { CALENDAR_CATEGORY_CONFIG } from "@/lib/constants";
import { cn, formatDateTime } from "@/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import type { CalendarCategory, CalendarEvent, Competition } from "@/types/database";

export default function CalendarPage() {
  const { activeWorkspace } = useWorkspace();
  const [events, setEvents] = React.useState<CalendarEvent[]>([]);
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [view, setView] = React.useState<"month" | "week" | "agenda">("month");
  const [currentDate, setCurrentDate] = React.useState(new Date());
  const [categoryFilter, setCategoryFilter] = React.useState("all");

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [eTitle, setETitle] = React.useState("");
  const [eCategory, setECategory] = React.useState<CalendarCategory>("other");
  const [eDate, setEDate] = React.useState(format(new Date(), "yyyy-MM-dd"));
  const [eCompId, setECompId] = React.useState("");
  const [eUrl, setEUrl] = React.useState("");
  const [eDesc, setEDesc] = React.useState("");
  const [saving, setSaving] = React.useState(false);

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

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !eTitle.trim()) return;
    setSaving(true);
    await fetch("/api/calendar", {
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
      }),
    });
    setSaving(false);
    setDialogOpen(false);
    setETitle("");
    setEDesc("");
    setEUrl("");
    fetchEvents();
  };

  // Google Calendar compatible .ics export
  const exportIcs = () => {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ORBYTE//Competition Calendar//EN",
    ];
    for (const ev of events) {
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
  };

  const filteredEvents = React.useMemo(() => {
    if (categoryFilter === "all") return events;
    return events.filter((ev) => ev.category === categoryFilter);
  }, [events, categoryFilter]);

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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">Calendar</h1>
          <p className="text-xs text-[var(--text-muted)]">
            All registration, submission, round, result, and task deadlines in one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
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

      <div className="flex flex-wrap gap-3 text-[11px] text-zinc-400">
        {Object.entries(CALENDAR_CATEGORY_CONFIG).map(([key, cfg]) => (
          <div key={key} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", cfg.dot)} />
            <span>{cfg.label}</span>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#222630] bg-[#111318] p-8 text-center text-xs text-zinc-400">
          Loading calendar...
        </div>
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
                      <div key={ev.id} title={ev.title} className={cn("truncate rounded border px-1.5 py-0.5 text-[10px]", CALENDAR_CATEGORY_CONFIG[ev.category].badge)}>
                        {ev.title}
                      </div>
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
                <div className="flex items-center justify-between border-b border-[#222630] pb-2">
                  <span className="text-xs font-medium text-zinc-400">{format(day, "EEE")}</span>
                  <span className={cn("text-xs font-mono px-1.5 py-0.5 rounded", isToday ? "bg-orange-500 text-zinc-950 font-bold" : "text-zinc-200")}>
                    {format(day, "MMM d")}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {dayEvents.length === 0 ? <p className="text-[11px] text-zinc-600 py-3 text-center">No events</p> : dayEvents.map((ev) => (
                    <div key={ev.id} className={cn("rounded border p-1.5 text-[11px]", CALENDAR_CATEGORY_CONFIG[ev.category].badge)}>
                      {ev.title}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      ) : filteredEvents.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No calendar events" description="Deadlines from competitions, rounds, and tasks automatically sync here." />
      ) : (
        <Card className="divide-y divide-[#1e222b]">
          {filteredEvents.map((ev) => {
            const cfg = CALENDAR_CATEGORY_CONFIG[ev.category];
            return (
              <div key={ev.id} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className={cn("h-2.5 w-2.5 rounded-full shrink-0", cfg.dot)} />
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-100 truncate">{ev.title}</p>
                    <p className="text-[11px] text-zinc-500">{formatDateTime(ev.start_at)}</p>
                  </div>
                </div>
                <Badge className={cfg.badge}>{cfg.label}</Badge>
              </div>
            );
          })}
        </Card>
      )}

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
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Event
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
