"use client";

import * as React from "react";
import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
  User,
  Users,
  KeyRound,
  Ban,
  GitBranch,
  ShieldCheck,
  RefreshCw,
  Unlink,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ACHIEVEMENT_OUTCOME_CONFIG, COMPETITION_CATEGORIES } from "@/lib/constants";
import { formatDate, getInitials } from "@/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import type {
  Achievement,
  AchievementOutcome,
  Competition,
  GitHubConnectionPublic,
  TeamInvitation,
} from "@/types/database";
import type { GitHubRepoSummary } from "@/lib/github";

export default function ProfilePage() {
  const { user, profile, workspaces, activeWorkspace, members, myRole, refreshWorkspace } =
    useWorkspace();
  const [cleaningUp, setCleaningUp] = React.useState(false);

  // Profile state
  const [fullName, setFullName] = React.useState(profile?.full_name ?? "");
  const [roleTitle, setRoleTitle] = React.useState(profile?.role_title ?? "");
  const [bio, setBio] = React.useState(profile?.bio ?? "");
  const [profileSaving, setProfileSaving] = React.useState(false);
  const [profileMsg, setProfileMsg] = React.useState<string | null>(null);

  // Workspace name
  const [wsName, setWsName] = React.useState(activeWorkspace?.name ?? "");
  const [wsSaving, setWsSaving] = React.useState(false);
  const [wsMsg, setWsMsg] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // Team Invitations & Join
  const [invitations, setInvitations] = React.useState<TeamInvitation[]>([]);
  const [expiryHours, setExpiryHours] = React.useState<string>("168");
  const [genLoading, setGenLoading] = React.useState(false);
  const [joinCode, setJoinCode] = React.useState("");
  const [joinLoading, setJoinLoading] = React.useState(false);
  const [joinMsg, setJoinMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  // GitHub Integration
  const [ghConfigured, setGhConfigured] = React.useState(false);
  const [ghConnected, setGhConnected] = React.useState(false);
  const [ghConnection, setGhConnection] = React.useState<GitHubConnectionPublic | null>(null);
  const [includePrivate, setIncludePrivate] = React.useState(false);
  const [ghRepos, setGhRepos] = React.useState<GitHubRepoSummary[]>([]);
  const [ghLoadingRepos, setGhLoadingRepos] = React.useState(false);
  const [ghError, setGhError] = React.useState<string | null>(null);
  const [linkTargetComp, setLinkTargetComp] = React.useState<Record<string, string>>({});
  const [linkStatus, setLinkStatus] = React.useState<string | null>(null);

  // Achievements & History
  const [achievements, setAchievements] = React.useState<Achievement[]>([]);
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [compId, setCompId] = React.useState("");
  const [compName, setCompName] = React.useState("");
  const [organizer, setOrganizer] = React.useState("");
  const [category, setCategory] = React.useState("AI / ML");
  const [outcome, setOutcome] = React.useState<AchievementOutcome>("participated");
  const [roundsCleared, setRoundsCleared] = React.useState("1");
  const [prizeWon, setPrizeWon] = React.useState("");
  const [certUrl, setCertUrl] = React.useState("");
  const [projUrl, setProjUrl] = React.useState("");
  const [year, setYear] = React.useState(String(new Date().getFullYear()));
  const [savingAch, setSavingAch] = React.useState(false);

  React.useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setRoleTitle(profile.role_title ?? "");
      setBio(profile.bio ?? "");
    }
    if (activeWorkspace) {
      setWsName(activeWorkspace.name ?? "");
    }
  }, [profile, activeWorkspace]);

  const fetchHistory = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    setAchievements([]);
    setCompetitions([]);
    const [aRes, cRes] = await Promise.all([
      fetch(`/api/achievements?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) =>
        r.json()
      ),
      fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" }).then((r) =>
        r.json()
      ),
    ]);
    setAchievements(aRes.achievements ?? []);
    setCompetitions(cRes.competitions ?? []);
  }, [activeWorkspace?.id]);

  const isAdmin = myRole === "admin";

  const fetchInvitations = React.useCallback(async () => {
    if (!activeWorkspace?.id || activeWorkspace.type !== "team" || !isAdmin) {
      setInvitations([]);
      return;
    }
    const res = await fetch(`/api/workspaces/invitations?workspaceId=${activeWorkspace.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      setInvitations(data.invitations ?? []);
    }
  }, [activeWorkspace?.id, activeWorkspace?.type, isAdmin]);

  const fetchGitHubStatus = React.useCallback(async () => {
    const res = await fetch("/api/github/status", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setGhConfigured(Boolean(data.configured));
      setGhConnected(Boolean(data.connected));
      setGhConnection(data.connection ?? null);
    }
  }, []);

  const fetchGitHubRepos = React.useCallback(async () => {
    setGhLoadingRepos(true);
    setGhError(null);
    try {
      const res = await fetch("/api/github/repos", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setGhError(data.error || "Could not fetch repositories");
        setGhRepos([]);
        if (res.status === 401) fetchGitHubStatus();
        return;
      }
      setGhRepos(data.repos ?? []);
    } finally {
      setGhLoadingRepos(false);
    }
  }, [fetchGitHubStatus]);

  React.useEffect(() => {
    fetchHistory();
    fetchInvitations();
    fetchGitHubStatus();
  }, [fetchHistory, fetchInvitations, fetchGitHubStatus]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg(null);
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName.trim(),
        role_title: roleTitle.trim(),
        bio: bio.trim(),
      }),
    });
    setProfileSaving(false);
    setProfileMsg(res.ok ? "Profile saved." : "Failed to save profile.");
    if (res.ok) refreshWorkspace();
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !isAdmin) return;
    setWsSaving(true);
    setWsMsg(null);
    const res = await fetch("/api/workspaces/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        name: wsName.trim(),
      }),
    });
    setWsSaving(false);
    setWsMsg(res.ok ? "Saved." : "Failed to save.");
    if (res.ok) refreshWorkspace();
  };

  const handleDisconnectGitHub = async () => {
    await fetch("/api/github/disconnect", { method: "POST" });
    setGhConnected(false);
    setGhConnection(null);
    setGhRepos([]);
    setLinkStatus(null);
  };

  const handleLinkRepo = async (repo: GitHubRepoSummary) => {
    if (!activeWorkspace?.id) return;
    const targetCompId = linkTargetComp[repo.full_name] || competitions[0]?.id;
    if (!targetCompId) {
      setLinkStatus("Create a competition first before linking a repository.");
      return;
    }
    const res = await fetch("/api/github/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        competitionId: targetCompId,
        repo,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLinkStatus(data.error || "Failed to link repository");
      return;
    }
    const compNameLinked = competitions.find((c) => c.id === targetCompId)?.name ?? "competition";
    setLinkStatus(`Linked "${repo.full_name}" to "${compNameLinked}".`);
  };

  const handleAddAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !compName.trim()) return;
    setSavingAch(true);
    const res = await fetch("/api/achievements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspace_id: activeWorkspace.id,
        competition_id: compId || null,
        competition_name: compName.trim(),
        organizer: organizer.trim() || null,
        category,
        outcome,
        rounds_cleared: Number(roundsCleared) || 0,
        prize_won: prizeWon.trim() || null,
        certificate_url: certUrl.trim() || null,
        project_url: projUrl.trim() || null,
        year: Number(year) || new Date().getFullYear(),
      }),
    });
    setSavingAch(false);
    if (res.ok) {
      setDialogOpen(false);
      setCompName("");
      setOrganizer("");
      setPrizeWon("");
      setCertUrl("");
      setProjUrl("");
      fetchHistory();
    }
  };

  const handleDeleteAch = async (id: string) => {
    await fetch(`/api/achievements?id=${id}`, { method: "DELETE" });
    fetchHistory();
  };

  const stats = React.useMemo(() => {
    const completedComps = competitions.filter((c) =>
      ["completed", "winner", "runner_up", "finalist", "rejected"].includes(c.status)
    ).length;
    const roundsClearedTotal = achievements.reduce((acc, a) => acc + (a.rounds_cleared || 0), 0);
    const winsAndFinalists = achievements.filter((a) =>
      ["winner", "runner_up", "finalist"].includes(a.outcome)
    ).length;

    const byYear = new Map<number, number>();
    for (const a of achievements) {
      byYear.set(a.year, (byYear.get(a.year) ?? 0) + 1);
    }
    const yearData = Array.from(byYear.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([yr, count]) => ({ year: String(yr), count }));

    return {
      totalHistory: achievements.length,
      completedComps,
      roundsClearedTotal,
      winsAndFinalists,
      yearData,
    };
  }, [achievements, competitions]);

  const exportCsv = () => {
    const headers = [
      "Competition",
      "Organizer",
      "Category",
      "Outcome",
      "Rounds Cleared",
      "Year",
      "Prize",
      "Certificate URL",
      "Project URL",
    ];
    const rows = achievements.map((a) => [
      a.competition_name,
      a.organizer ?? "",
      a.category ?? "",
      a.outcome,
      String(a.rounds_cleared ?? 0),
      String(a.year),
      a.prize_won ?? "",
      a.certificate_url ?? "",
      a.project_url ?? "",
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `orbyte-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Profile / Settings
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Personal details, GitHub OAuth integration, workspace settings, and competition history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {workspaces.length > 1 && (
            <Button
              variant="outline"
              size="sm"
              disabled={cleaningUp}
              onClick={async () => {
                setCleaningUp(true);
                await fetch("/api/workspaces/cleanup", { method: "POST", cache: "no-store" });
                await refreshWorkspace();
                setCleaningUp(false);
              }}
            >
              {cleaningUp && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Clean Empty Duplicates
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={achievements.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export History
          </Button>
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Achievement
          </Button>
        </div>
      </div>

      {/* Achievement Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card><CardContent className="p-4"><span className="text-[11px] text-[var(--text-muted)]">Participation History</span><p className="mt-1.5 text-2xl font-semibold text-[var(--text-primary)] tabular-nums">{stats.totalHistory}</p></CardContent></Card>
        <Card><CardContent className="p-4"><span className="text-[11px] text-[var(--text-muted)]">Completed Competitions</span><p className="mt-1.5 text-2xl font-semibold text-[var(--text-primary)] tabular-nums">{stats.completedComps}</p></CardContent></Card>
        <Card><CardContent className="p-4"><span className="text-[11px] text-[var(--text-muted)]">Rounds Cleared</span><p className="mt-1.5 text-2xl font-semibold text-emerald-500 tabular-nums">{stats.roundsClearedTotal}</p></CardContent></Card>
        <Card><CardContent className="p-4"><span className="text-[11px] text-[var(--text-muted)]">Wins & Finalists</span><p className="mt-1.5 text-2xl font-semibold text-[var(--accent)] tabular-nums">{stats.winsAndFinalists}</p></CardContent></Card>
      </div>

      {/* GitHub Integration Card */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-[var(--accent)]" />
              GitHub Integration
            </CardTitle>
            <CardDescription>
              Optional OAuth connection to discover project repositories and track commits, issues, and PRs.
            </CardDescription>
          </div>
          <Badge variant={ghConnected ? "accent" : "outline"}>
            {ghConnected ? `Connected as @${ghConnection?.github_login}` : "Not Connected"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          {!ghConnected ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 space-y-2 text-xs">
                <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                  Permissions & Privacy Disclosure
                </p>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  ORBYTE requests the minimum necessary permissions to identify your hackathon repositories and display recent commits, issues, and pull requests:
                </p>
                <ul className="list-disc list-inside space-y-1 text-[var(--text-muted)]">
                  <li><code className="text-[var(--text-primary)]">read:user</code> — Read your GitHub username and profile avatar.</li>
                  <li><code className="text-[var(--text-primary)]">public_repo</code> — Read public repositories and their commit/PR activity.</li>
                </ul>
                <label className="flex items-center gap-2 pt-1.5 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePrivate}
                    onChange={(e) => setIncludePrivate(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  Also authorize private repositories (<code className="text-[var(--text-muted)]">repo</code> scope)
                </label>
              </div>

              {!ghConfigured && (
                <p className="text-xs text-[var(--text-muted)]">
                  Note: Set <code className="text-[var(--accent)]">GITHUB_CLIENT_ID</code> and{" "}
                  <code className="text-[var(--accent)]">GITHUB_CLIENT_SECRET</code> in{" "}
                  <code>.env.local</code> to enable OAuth redirects. ORBYTE works normally without GitHub connected.
                </p>
              )}

              <Button
                size="sm"
                disabled={!ghConfigured}
                onClick={() => {
                  window.location.href = `/api/github/connect?includePrivate=${includePrivate ? "1" : "0"}`;
                }}
              >
                <GitBranch className="h-3.5 w-3.5" />
                Connect GitHub
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
                <div className="flex items-center gap-3">
                  {ghConnection?.github_avatar_url && (
                    <img
                      src={ghConnection.github_avatar_url}
                      alt={ghConnection.github_login}
                      className="h-9 w-9 rounded-full border border-[var(--border-subtle)]"
                    />
                  )}
                  <div>
                    <a
                      href={ghConnection?.github_profile_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] inline-flex items-center gap-1"
                    >
                      {ghConnection?.github_name || ghConnection?.github_login}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      @{ghConnection?.github_login} • Scope: {ghConnection?.scope}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={fetchGitHubRepos} disabled={ghLoadingRepos}>
                    {ghLoadingRepos ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Discover Repos
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      window.location.href = `/api/github/connect?includePrivate=${includePrivate ? "1" : "0"}`;
                    }}
                  >
                    Reconnect
                  </Button>
                  <Button variant="destructive" size="sm" onClick={handleDisconnectGitHub}>
                    <Unlink className="h-3.5 w-3.5" />
                    Disconnect
                  </Button>
                </div>
              </div>

              {ghError && <p className="text-xs text-red-400">{ghError}</p>}
              {linkStatus && <p className="text-xs text-[var(--accent)]">{linkStatus}</p>}

              {ghRepos.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    Authorized Repositories ({ghRepos.length}) — Link to a competition
                  </p>
                  <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)]">
                    {ghRepos.map((repo) => (
                      <div
                        key={repo.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <a
                            href={repo.html_url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            {repo.full_name}
                          </a>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {repo.description || "No description"} {repo.language ? `• ${repo.language}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Select
                            className="h-7 text-[11px] w-40"
                            value={linkTargetComp[repo.full_name] ?? competitions[0]?.id ?? ""}
                            onChange={(e) =>
                              setLinkTargetComp((prev) => ({
                                ...prev,
                                [repo.full_name]: e.target.value,
                              }))
                            }
                          >
                            {competitions.length === 0 ? (
                              <option value="">No competitions</option>
                            ) : (
                              competitions.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))
                            )}
                          </Select>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-7 text-[11px]"
                            disabled={competitions.length === 0}
                            onClick={() => handleLinkRepo(repo)}
                          >
                            Link
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Profile + Workspace Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-4 w-4 text-[var(--accent)]" />
              Profile Information
            </CardTitle>
            <CardDescription>{user?.email}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="p-name">Full Name</Label>
                  <Input id="p-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="p-role">Role</Label>
                  <Input id="p-role" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} />
                </div>
              </div>
              <div>
                <Label htmlFor="p-bio">Bio</Label>
                <Textarea id="p-bio" value={bio} onChange={(e) => setBio(e.target.value)} />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[var(--text-muted)]">{profileMsg}</span>
                <Button type="submit" size="sm" disabled={profileSaving}>
                  {profileSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--accent)]" />
              Workspace Settings ({activeWorkspace?.name})
            </CardTitle>
            <CardDescription>
              {activeWorkspace?.type === "team"
                ? `Team workspace • ${members.length} member(s)`
                : "Personal workspace"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSaveWorkspace} className="space-y-3">
              <div>
                <Label htmlFor="w-name">Workspace Name</Label>
                <Input id="w-name" disabled={!isAdmin} value={wsName} onChange={(e) => setWsName(e.target.value)} />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[var(--text-muted)]">{wsMsg}</span>
                {isAdmin && (
                  <Button type="submit" size="sm" disabled={wsSaving}>
                    {wsSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save
                  </Button>
                )}
              </div>
            </form>

            {activeWorkspace?.type === "team" && members.length > 0 && (
              <div className="border-t border-[var(--border-subtle)] pt-3">
                <p className="text-[11px] font-semibold text-[var(--text-muted)] mb-2 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Team Members
                </p>
                <div className="flex flex-wrap gap-2">
                  {members.map((m) => (
                    <Badge key={m.id} variant="outline">
                      {getInitials(m.profile?.full_name, m.profile?.email)} • {m.profile?.full_name || m.profile?.email} ({m.role})
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Team Invitations & Join Team */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {activeWorkspace?.type === "team" && isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--accent)]" />
                Team Invitations
              </CardTitle>
              <CardDescription>
                Generate, copy, or revoke invitation codes for {activeWorkspace.name}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[140px]">
                  <Label htmlFor="inv-exp">Expiry</Label>
                  <Select id="inv-exp" value={expiryHours} onChange={(e) => setExpiryHours(e.target.value)}>
                    <option value="24">24 hours</option>
                    <option value="168">7 days</option>
                    <option value="720">30 days</option>
                    <option value="0">Never expires</option>
                  </Select>
                </div>
                <Button
                  size="sm"
                  disabled={genLoading}
                  onClick={async () => {
                    setGenLoading(true);
                    await fetch("/api/workspaces/invitations", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        workspaceId: activeWorkspace.id,
                        expiryHours: Number(expiryHours) === 0 ? null : Number(expiryHours),
                      }),
                    });
                    await fetchInvitations();
                    setGenLoading(false);
                  }}
                >
                  {genLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  Generate Code
                </Button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {invitations.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-3 text-center">No invitation codes yet.</p>
                ) : (
                  invitations.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-[var(--text-primary)] truncate">{inv.code}</p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {inv.expires_at ? `Expires ${formatDate(inv.expires_at)}` : "No expiry"} • Used {inv.used_count}x
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge
                          className={
                            inv.status === "active"
                              ? "border-emerald-700/40 bg-emerald-500/10 text-emerald-500"
                              : "border-red-500/30 bg-red-500/10 text-red-400"
                          }
                        >
                          {inv.status}
                        </Badge>
                        {inv.status === "active" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(inv.code);
                                setCopiedId(inv.id);
                                setTimeout(() => setCopiedId(null), 2000);
                              }}
                              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
                              title="Copy code"
                            >
                              {copiedId === inv.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/workspaces/invitations?id=${inv.id}`, { method: "DELETE" });
                                fetchInvitations();
                              }}
                              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                              title="Revoke invitation"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--accent)]" />
              Join a Team Workspace
            </CardTitle>
            <CardDescription>
              Have an invitation code from a Team Admin? Enter it below to join their team.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setJoinMsg(null);
                setJoinLoading(true);
                const res = await fetch("/api/workspaces/join", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ inviteCode: joinCode }),
                });
                const data = await res.json();
                setJoinLoading(false);
                if (!res.ok) {
                  setJoinMsg({ ok: false, text: data.error || "Invalid invitation code" });
                  return;
                }
                setJoinCode("");
                setJoinMsg({ ok: true, text: `Joined "${data.workspace?.name}"!` });
                await refreshWorkspace();
              }}
              className="space-y-3"
            >
              <div>
                <Label htmlFor="join-inv">Invitation Code</Label>
                <Input
                  id="join-inv"
                  required
                  placeholder="Paste team invitation code..."
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                />
              </div>
              {joinMsg && (
                <p className={`text-xs ${joinMsg.ok ? "text-emerald-500" : "text-red-400"}`}>{joinMsg.text}</p>
              )}
              <Button type="submit" size="sm" disabled={joinLoading || !joinCode.trim()}>
                {joinLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Join Team
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Year-wise Chart */}
      {stats.yearData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Year-wise Participation</CardTitle>
            <CardDescription>Competitions recorded per year</CardDescription>
          </CardHeader>
          <CardContent className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.yearData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="year" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)", borderRadius: "8px", fontSize: "12px" }} />
                <Bar dataKey="count" fill="var(--accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Achievements & History Table */}
      {achievements.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No achievements recorded yet"
          description="Log competition outcomes, rounds cleared, certificates, and project links."
          action={<Button onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4" /> Add Achievement</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Competition</th>
                  <th className="px-4 py-3 font-medium">Outcome</th>
                  <th className="px-4 py-3 font-medium">Rounds</th>
                  <th className="px-4 py-3 font-medium">Year</th>
                  <th className="px-4 py-3 font-medium">Links</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {achievements.map((a) => {
                  const cfg = ACHIEVEMENT_OUTCOME_CONFIG[a.outcome];
                  return (
                    <tr key={a.id} className="hover:bg-[var(--bg-elevated)]/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--text-primary)]">{a.competition_name}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{a.organizer || "—"} • {a.prize_won || a.category}</p>
                      </td>
                      <td className="px-4 py-3"><Badge className={cfg.color}>{cfg.label}</Badge></td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{a.rounds_cleared ?? 0}</td>
                      <td className="px-4 py-3 text-[var(--text-secondary)]">{a.announcement_date ? formatDate(a.announcement_date) : a.year}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {a.certificate_url && <a href={a.certificate_url} target="_blank" rel="noreferrer" className="text-[var(--accent)] hover:underline inline-flex items-center gap-1">Cert <ExternalLink className="h-3 w-3" /></a>}
                          {a.project_url && <a href={a.project_url} target="_blank" rel="noreferrer" className="text-[var(--text-secondary)] hover:underline inline-flex items-center gap-1">Project <ExternalLink className="h-3 w-3" /></a>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" onClick={() => handleDeleteAch(a.id)} className="p-1 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen} title="Add Achievement">
        <form onSubmit={handleAddAchievement} className="space-y-4">
          <div>
            <Label htmlFor="a-comp">Link Competition (optional)</Label>
            <Select
              id="a-comp"
              value={compId}
              onChange={(e) => {
                setCompId(e.target.value);
                const found = competitions.find((c) => c.id === e.target.value);
                if (found) {
                  setCompName(found.name);
                  setOrganizer(found.organizer);
                  setCategory(found.category);
                }
              }}
            >
              <option value="">-- Enter manually --</option>
              {competitions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><Label htmlFor="a-name">Competition Name *</Label><Input id="a-name" required value={compName} onChange={(e) => setCompName(e.target.value)} /></div>
            <div><Label htmlFor="a-org">Organizer</Label><Input id="a-org" value={organizer} onChange={(e) => setOrganizer(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="a-out">Outcome</Label>
              <Select id="a-out" value={outcome} onChange={(e) => setOutcome(e.target.value as AchievementOutcome)}>
                {Object.entries(ACHIEVEMENT_OUTCOME_CONFIG).map(([key, cfg]) => <option key={key} value={key}>{cfg.label}</option>)}
              </Select>
            </div>
            <div>
              <Label htmlFor="a-cat">Category</Label>
              <Select id="a-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {COMPETITION_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            <div><Label htmlFor="a-rnd">Rounds Cleared</Label><Input id="a-rnd" type="number" min={0} value={roundsCleared} onChange={(e) => setRoundsCleared(e.target.value)} /></div>
            <div><Label htmlFor="a-yr">Year</Label><Input id="a-yr" type="number" value={year} onChange={(e) => setYear(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div><Label htmlFor="a-prize">Prize</Label><Input id="a-prize" value={prizeWon} onChange={(e) => setPrizeWon(e.target.value)} /></div>
            <div><Label htmlFor="a-cert">Certificate URL</Label><Input id="a-cert" type="url" value={certUrl} onChange={(e) => setCertUrl(e.target.value)} /></div>
            <div><Label htmlFor="a-proj">Project URL</Label><Input id="a-proj" type="url" value={projUrl} onChange={(e) => setProjUrl(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={savingAch}>{savingAch && <Loader2 className="h-4 w-4 animate-spin" />} Save</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
