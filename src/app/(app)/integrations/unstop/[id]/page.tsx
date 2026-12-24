"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  Trophy,
  MapPin,
  Gift,
  Users,
  CalendarPlus,
  Trash2,
  Loader2,
  Save,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label, Select, Textarea } from "@/components/ui/input";
import { MotionPage, SkeletonBlock } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { formatDate, formatRelativeDeadline } from "@/shared/lib/utils";

interface UnstopDetail {
  id: string;
  title: string;
  organizer: string;
  category: string;
  mode: "online" | "offline" | "hybrid";
  eligibility: string | null;
  location: string | null;
  prize_pool: string | null;
  description: string | null;
  registration_deadline: string | null;
  event_date: string | null;
  submission_deadline: string | null;
  official_url: string | null;
  status: "interested" | "registered" | "ongoing" | "completed" | "missed";
  team_name?: string | null;
  registration_date?: string | null;
  registered_by_email?: string | null;
  form_status?: string | null;
  team_status?: string | null;
  application_status?: string | null;
  unstop_application_id?: string | null;
  notes: string | null;
  source_mode: string;
}

export default function UnstopEventDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { activeWorkspace } = useWorkspace();
  const { toast } = useToast();

  const [loading, setLoading] = React.useState(true);
  const [event, setEvent] = React.useState<UnstopDetail | null>(null);
  const [status, setStatus] = React.useState<UnstopDetail["status"]>("interested");
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!params?.id) return;
    setLoading(true);
    fetch(`/api/unstop/events/${params.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.event) {
          setEvent(d.event);
          setStatus(d.event.status);
          setNotes(d.event.notes || "");
        }
      })
      .finally(() => setLoading(false));
  }, [params?.id]);

  const handleSave = async () => {
    if (!event) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/unstop/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, notes }),
      });
      if (res.ok) {
        const d = await res.json();
        setEvent(d.event);
        toast({ title: "Event updated", variant: "success" });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!event) return;
    const res = await fetch(`/api/unstop/events/${event.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Unstop event removed", variant: "info" });
      router.push("/integrations/unstop");
    }
  };

  const handleSyncToCalendar = async () => {
    if (!event || !activeWorkspace?.id) return;
    const res = await fetch("/api/unstop/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        title: event.title,
        organizer: event.organizer,
        description: event.description,
        source_url: event.official_url,
        registration_deadline: event.registration_deadline,
        event_date: event.event_date,
        submission_deadline: event.submission_deadline,
        create_competition: false,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      toast({
        title: "Synced to Calendar",
        description: `${d.createdEvents} added, ${d.skippedDuplicates} duplicates skipped.`,
        variant: "success",
      });
    }
  };

  if (loading) {
    return (
      <MotionPage className="space-y-4">
        <SkeletonBlock className="h-24 rounded-xl" />
        <SkeletonBlock className="h-64 rounded-xl" />
      </MotionPage>
    );
  }

  if (!event) {
    return (
      <MotionPage className="space-y-4">
        <Link href="/integrations/unstop" className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Unstop Events
        </Link>
        <Card><CardContent className="p-8 text-center text-xs text-[var(--text-muted)]">Event not found.</CardContent></Card>
      </MotionPage>
    );
  }

  return (
    <MotionPage className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <Link
            href="/integrations/unstop"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Unstop Integration
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <Trophy className="h-5 w-5 text-indigo-400" />
            {event.title}
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {event.organizer} • {event.category} • <span className="capitalize">{event.mode}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleSyncToCalendar}>
            <CalendarPlus className="h-3.5 w-3.5" />
            Sync to Calendar
          </Button>
          {event.official_url && (
            <a href={event.official_url} target="_blank" rel="noreferrer">
              <Button size="sm">
                Official Unstop Page
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Event Details & Dates</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                <span className="text-[var(--text-muted)] block">Registration Deadline</span>
                <p className="mt-1 font-semibold text-[var(--text-primary)]">
                  {event.registration_deadline ? formatDate(event.registration_deadline) : "TBA"}
                </p>
                {event.registration_deadline && (
                  <span className="text-[10px] text-[var(--accent)]">
                    {formatRelativeDeadline(event.registration_deadline)}
                  </span>
                )}
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                <span className="text-[var(--text-muted)] block">Event Date</span>
                <p className="mt-1 font-semibold text-[var(--text-primary)]">
                  {event.event_date ? formatDate(event.event_date) : "TBA"}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                <span className="text-[var(--text-muted)] block">Submission Deadline</span>
                <p className="mt-1 font-semibold text-[var(--text-primary)]">
                  {event.submission_deadline ? formatDate(event.submission_deadline) : "TBA"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {event.eligibility && (
                <Badge variant="outline">
                  <Users className="h-3 w-3 mr-1" /> {event.eligibility}
                </Badge>
              )}
              {event.location && (
                <Badge variant="outline">
                  <MapPin className="h-3 w-3 mr-1" /> {event.location}
                </Badge>
              )}
              {event.prize_pool && (
                <Badge variant="accent">
                  <Gift className="h-3 w-3 mr-1" /> {event.prize_pool}
                </Badge>
              )}
            </div>

            {(event.team_name || event.registration_date || event.registered_by_email || event.form_status || event.team_status || event.application_status) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                  <span className="text-[var(--text-muted)] block">Team & Email</span>
                  <p className="mt-1 font-semibold text-[var(--text-primary)]">{event.team_name || "Solo / Not set"}</p>
                  {event.registered_by_email && (
                    <span className="text-[10px] text-[var(--text-muted)]">{event.registered_by_email}</span>
                  )}
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                  <span className="text-[var(--text-muted)] block">Form & Team Status</span>
                  <p className="mt-1 font-semibold text-[var(--text-primary)]">
                    {event.form_status || "Registered"}{event.team_status ? ` · ${event.team_status}` : ""}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                  <span className="text-[var(--text-muted)] block">Registration Date</span>
                  <p className="mt-1 font-semibold text-[var(--text-primary)]">
                    {event.registration_date ? formatDate(event.registration_date) : "Recorded"}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <p className="font-semibold text-[var(--text-primary)]">Description</p>
              <p className="text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                {event.description || "No description provided."}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Tracking & Personal Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="detail-status">Participation Status</Label>
              <Select
                id="detail-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as UnstopDetail["status"])}
              >
                <option value="interested">Interested</option>
                <option value="registered">Registered</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="missed">Missed</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="detail-notes">Personal Notes</Label>
              <Textarea
                id="detail-notes"
                rows={5}
                placeholder="Add team ideas, eligibility notes, or submission checklist..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between pt-2">
              <Button variant="destructive" size="sm" onClick={handleDelete}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
              <Button size="sm" onClick={handleSave} disabled={saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Changes
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </MotionPage>
  );
}
