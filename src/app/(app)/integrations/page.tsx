"use client";

import * as React from "react";
import Link from "next/link";
import {
  Trophy,
  GitBranch,
  ArrowRight,
  CalendarClock,
  Bookmark,
  FolderGit2,
  Star,
  CheckCircle2,
  CircleDashed,
  Blocks,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MotionPage, MotionGrid, MotionItem, AnimatedNumber, SkeletonBlock } from "@/components/ui/motion";
import { daysUntil } from "@/shared/lib/utils";

export default function IntegrationsHubPage() {
  const { activeWorkspace } = useWorkspace();
  const [loading, setLoading] = React.useState(true);

  // Unstop summary
  const [unstopProfileUrl, setUnstopProfileUrl] = React.useState<string | null>(null);
  const [unstopEventsCount, setUnstopEventsCount] = React.useState(0);
  const [unstopUpcomingCount, setUnstopUpcomingCount] = React.useState(0);

  // GitHub summary
  const [ghConnected, setGhConnected] = React.useState(false);
  const [ghLogin, setGhLogin] = React.useState<string | null>(null);
  const [ghReposCount, setGhReposCount] = React.useState(0);
  const [ghPinnedCount, setGhPinnedCount] = React.useState(0);

  React.useEffect(() => {
    if (!activeWorkspace?.id) return;
    setLoading(true);
    Promise.all([
      fetch(`/api/unstop/profile?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => ({})),
      fetch(`/api/unstop/events?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => ({})),
      fetch(`/api/github/status?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => ({})),
      fetch(`/api/github/import?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => ({})),
    ])
      .then(([uProf, uEvents, gStatus, gImported]) => {
        setUnstopProfileUrl(uProf.profile?.profile_url ?? null);
        const evList: { registration_deadline?: string | null; event_date?: string | null; status?: string }[] =
          uEvents.events ?? [];
        setUnstopEventsCount(evList.length);
        setUnstopUpcomingCount(
          evList.filter((e) => {
            if (e.status === "completed" || e.status === "missed") return false;
            const d = daysUntil(e.registration_deadline || e.event_date || null);
            return d !== null && d >= 0;
          }).length
        );

        setGhConnected(Boolean(gStatus.connected));
        setGhLogin(gStatus.connection?.github_login ?? null);
        const repoList: { is_pinned?: boolean }[] = gImported.repositories ?? [];
        setGhReposCount(repoList.length);
        setGhPinnedCount(repoList.filter((r) => r.is_pinned).length);
      })
      .finally(() => setLoading(false));
  }, [activeWorkspace?.id]);

  return (
    <MotionPage className="space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          <Blocks className="h-3.5 w-3.5" />
          Connected Ecosystem
        </span>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          Integrations
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Manage your event discovery and developer portfolio through two independent integrations.
        </p>
      </div>

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2">
          <SkeletonBlock className="h-72 rounded-2xl" />
          <SkeletonBlock className="h-72 rounded-2xl" />
        </div>
      ) : (
        <MotionGrid className="grid gap-5 md:grid-cols-2">
          {/* Unstop Integration Card */}
          <MotionItem>
            <Card className="relative overflow-hidden h-full flex flex-col justify-between hover:-translate-y-0.5">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#39ff9c] via-[#21d4c5] to-[#50ddf5]" />
              <CardHeader className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-500/35 bg-indigo-500/15 text-indigo-400">
                      <Trophy className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle className="text-base">Unstop</CardTitle>
                      <CardDescription>Events, Hackathons & Challenges</CardDescription>
                    </div>
                  </div>
                  <Badge variant={unstopProfileUrl ? "accent" : "outline"}>
                    {unstopProfileUrl ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-indigo-400" />
                        Profile Linked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <CircleDashed className="h-3 w-3" />
                        Manual Import
                      </span>
                    )}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Discover, save, and track Unstop hackathons, registration deadlines, eligibility, prizes, and participation status.
                </p>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                    <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <Bookmark className="h-3.5 w-3.5 text-indigo-400" />
                      Saved Events
                    </span>
                    <p className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
                      <AnimatedNumber value={unstopEventsCount} />
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                    <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <CalendarClock className="h-3.5 w-3.5 text-cyan-400" />
                      Upcoming Deadlines
                    </span>
                    <p className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
                      <AnimatedNumber value={unstopUpcomingCount} />
                    </p>
                  </div>
                </div>

                <Link href="/integrations/unstop" className="block">
                  <Button className="w-full" variant="secondary">
                    Manage Integration
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </MotionItem>

          {/* GitHub Integration Card */}
          <MotionItem>
            <Card className="relative overflow-hidden h-full flex flex-col justify-between hover:-translate-y-0.5">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#50ddf5] via-[#21d4c5] to-[#9670ff]" />
              <CardHeader className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-400">
                      <GitBranch className="h-5 w-5" />
                    </div>
                    <div>
                      <CardTitle className="text-base">GitHub</CardTitle>
                      <CardDescription>Developer Profile & Projects</CardDescription>
                    </div>
                  </div>
                  <Badge variant={ghConnected ? "accent" : "outline"}>
                    {ghConnected ? `@${ghLogin}` : "Not Connected"}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Connect your GitHub account via OAuth to showcase public repositories, track commits, pin featured builds, and link hackathon projects.
                </p>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                    <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <FolderGit2 className="h-3.5 w-3.5 text-emerald-400" />
                      Imported Repos
                    </span>
                    <p className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
                      <AnimatedNumber value={ghReposCount} />
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                    <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <Star className="h-3.5 w-3.5 text-amber-400" />
                      Featured Projects
                    </span>
                    <p className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]">
                      <AnimatedNumber value={ghPinnedCount} />
                    </p>
                  </div>
                </div>

                <Link href="/integrations/github" className="block">
                  <Button className="w-full">
                    Manage Integration
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </MotionItem>
        </MotionGrid>
      )}
    </MotionPage>
  );
}
