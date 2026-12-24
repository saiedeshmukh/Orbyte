"use client";

import * as React from "react";
import {
  Sparkles,
  Loader2,
  Plus,
  Trash2,
  AlertTriangle,
  Bell,
} from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/shared/lib/utils";

const REMINDER_OPTIONS = [
  { day: 7, label: "7d before" },
  { day: 3, label: "3d before" },
  { day: 1, label: "1d before" },
  { day: 0, label: "Deadline day" },
];

export function UnstopImportDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceType,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceType: "personal" | "team";
  onImported: () => void;
}) {
  const { toast } = useToast();

  // URL Extraction & Manual Edit state
  const [urlInput, setUrlInput] = React.useState("");
  const [extracting, setExtracting] = React.useState(false);
  const [extractWarning, setExtractWarning] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState("");
  const [organizer, setOrganizer] = React.useState("Unstop");
  const [description, setDescription] = React.useState("");
  const [eventDate, setEventDate] = React.useState("");
  const [regDeadline, setRegDeadline] = React.useState("");
  const [subDeadline, setSubDeadline] = React.useState("");
  const [rounds, setRounds] = React.useState<{ name: string; date: string }[]>([]);
  const [sharedWithTeam, setSharedWithTeam] = React.useState(false);
  const [reminderDays, setReminderDays] = React.useState<number[]>([7, 3, 1, 0]);
  const [saving, setSaving] = React.useState(false);

  const handleExtractUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setExtracting(true);
    setExtractWarning(null);
    try {
      const res = await fetch("/api/unstop/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Invalid Unstop URL", description: data.error, variant: "error" });
        return;
      }
      const ex = data.extracted;
      setTitle(ex.title || "");
      setOrganizer(ex.organizer || "Unstop");
      setDescription(ex.description || "");
      setEventDate(ex.event_date || "");
      setRegDeadline(ex.registration_deadline || "");
      setSubDeadline(ex.submission_deadline || "");
      setRounds(ex.round_dates || []);
      setExtractWarning(data.warning || null);
    } finally {
      setExtracting(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ title: "Event title is required", variant: "error" });
      return;
    }
    if (!eventDate && !regDeadline && !subDeadline && rounds.length === 0) {
      toast({
        title: "Add at least one date",
        description: "Set an event date, registration deadline, submission deadline, or round date.",
        variant: "error",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/unstop/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          title: title.trim(),
          organizer: organizer.trim() || "Unstop",
          description: description.trim() || null,
          source_url: urlInput.trim() || null,
          event_date: eventDate || null,
          registration_deadline: regDeadline || null,
          submission_deadline: subDeadline || null,
          round_dates: rounds.filter((r) => r.name.trim() && r.date),
          shared_with_team: workspaceType === "team" ? sharedWithTeam : false,
          reminder_days: reminderDays,
          source: "unstop",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Import failed", description: data.error, variant: "error" });
        return;
      }
      toast({
        title: "Unstop event added to Calendar",
        description: `${data.createdEvents} calendar ${data.createdEvents === 1 ? "entry" : "entries"} saved${data.skippedDuplicates ? ` (${data.skippedDuplicates} duplicates skipped)` : ""}.`,
        variant: "success",
      });
      onOpenChange(false);
      onImported();
    } finally {
      setSaving(false);
    }
  };

  const toggleReminderDay = (day: number) => {
    setReminderDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Import Unstop Event"
      description="Extract public event details from an Unstop URL or enter event dates manually."
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="space-y-4">
            <form onSubmit={handleExtractUrl} className="flex gap-2">
              <Input
                type="url"
                placeholder="https://unstop.com/hackathons/..."
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={extracting || !urlInput.trim()}>
                {extracting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                )}
                Extract Event
              </Button>
            </form>

            {extractWarning && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
                <span>{extractWarning}</span>
              </div>
            )}

            <form onSubmit={handleImportSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="unstop-title">Event Name *</Label>
                  <Input
                    id="unstop-title"
                    required
                    placeholder="e.g., Smart India Hackathon"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="unstop-org">Organizer</Label>
                  <Input
                    id="unstop-org"
                    value={organizer}
                    onChange={(e) => setOrganizer(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label htmlFor="unstop-reg">Registration Deadline</Label>
                  <Input
                    id="unstop-reg"
                    type="date"
                    value={regDeadline}
                    onChange={(e) => setRegDeadline(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="unstop-ev">Event Date</Label>
                  <Input
                    id="unstop-ev"
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="unstop-sub">Submission Deadline</Label>
                  <Input
                    id="unstop-sub"
                    type="date"
                    value={subDeadline}
                    onChange={(e) => setSubDeadline(e.target.value)}
                  />
                </div>
              </div>

              {/* Rounds */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="mb-0">Event Rounds (Optional)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() =>
                      setRounds((prev) => [
                        ...prev,
                        { name: `Round ${prev.length + 1}`, date: "" },
                      ])
                    }
                  >
                    <Plus className="h-3 w-3" />
                    Add Round
                  </Button>
                </div>
                {rounds.map((r, idx) => (
                  <div key={idx} className="flex gap-2 items-center">
                    <Input
                      placeholder="Round name"
                      value={r.name}
                      onChange={(e) =>
                        setRounds((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                        )
                      }
                    />
                    <Input
                      type="date"
                      className="w-40"
                      value={r.date}
                      onChange={(e) =>
                        setRounds((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, date: e.target.value } : item))
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setRounds((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <Label htmlFor="unstop-desc">Notes / Description</Label>
                <Textarea
                  id="unstop-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {/* Smart Reminders */}
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5">
                  <Bell className="h-3 w-3 text-[var(--accent)]" />
                  Smart Reminders
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {REMINDER_OPTIONS.map((opt) => {
                    const active = reminderDays.includes(opt.day);
                    return (
                      <button
                        key={opt.day}
                        type="button"
                        onClick={() => toggleReminderDay(opt.day)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                          active
                            ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {workspaceType === "team" && (
                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sharedWithTeam}
                    onChange={(e) => setSharedWithTeam(e.target.checked)}
                    className="rounded border-[var(--border-strong)]"
                  />
                  Share this Unstop registration with my team workspace (otherwise kept private to you)
                </label>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Import to Calendar
                </Button>
              </div>
            </form>
        </div>
      </div>
    </Dialog>
  );
}
