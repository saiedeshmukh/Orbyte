"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  GitBranch,
  ShieldCheck,
  RefreshCw,
  Unlink,
  ExternalLink,
  Search,
  Check,
  Copy,
  Star,
  Lock,
  Globe,
  Trash2,
  FolderGit2,
  Users,
  Activity,
  Loader2,
  Download,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { RepoDashboardDialog } from "@/components/github/repo-dashboard-dialog";
import { formatDateTime } from "@/shared/lib/utils";
import type { Competition, GitHubConnectionPublic } from "@/types/database";
import type { GitHubRepoSummary } from "@/backend/lib/github";

interface ImportedRepo {
  id: string;
  workspace_id: string;
  imported_by_user_id: string;
  repo_full_name: string;
  repo_name: string;
  owner_login?: string;
  description: string | null;
  html_url: string;
  language: string | null;
  is_private: boolean;
  shared_with_team: boolean;
  is_pinned?: boolean;
  stargazers_count: number;
  forks_count?: number;
  default_branch?: string;
  pushed_at: string | null;
  updated_at: string;
}

interface TeamConnectionRow {
  user_id: string;
  role: string;
  full_name: string;
  connected: boolean;
  github_login: string | null;
  github_avatar_url: string | null;
  github_profile_url: string | null;
}

export function GitHubWorkspacePanel({
  workspaceId,
  workspaceType,
  userId,
  myRole,
  competitions,
}: {
  workspaceId: string;
  workspaceType: "personal" | "team";
  userId: string;
  myRole: "admin" | "member" | null;
  competitions: Competition[];
}) {
  const { toast } = useToast();

  const [configured, setConfigured] = React.useState(true);
  const [workspaceEnabled, setWorkspaceEnabled] = React.useState(true);
  const [canManageWorkspace, setCanManageWorkspace] = React.useState(false);
  const [enablingWorkspace, setEnablingWorkspace] = React.useState(false);
  const [connected, setConnected] = React.useState(false);
  const [connecting, setConnecting] = React.useState(false);
  const [disconnectedOnce, setDisconnectedOnce] = React.useState(false);
  const [oauthError, setOauthError] = React.useState<string | null>(null);
  const [statusLoading, setStatusLoading] = React.useState(true);
  const [connection, setConnection] = React.useState<
    (GitHubConnectionPublic & { last_sync_at?: string | null; last_sync_error?: string | null }) | null
  >(null);
  const [includePrivate, setIncludePrivate] = React.useState(false);

  const [repos, setRepos] = React.useState<GitHubRepoSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = React.useState(false);
  const [repoError, setRepoError] = React.useState<string | null>(null);

  const [imported, setImported] = React.useState<ImportedRepo[]>([]);
  const [selectedFullNames, setSelectedFullNames] = React.useState<string[]>([]);
  const [importing, setImporting] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);

  // Explorer filters
  const [search, setSearch] = React.useState("");
  const [visFilter, setVisFilter] = React.useState<"all" | "public" | "private">("all");
  const [sortBy, setSortBy] = React.useState<"updated" | "name" | "stars">("updated");

  // Team & webhook info
  const [teamConnections, setTeamConnections] = React.useState<TeamConnectionRow[]>([]);
  const [webhookConfigured, setWebhookConfigured] = React.useState(false);
  const [copiedWebhook, setCopiedWebhook] = React.useState(false);

  // Competition linking & Repo Dashboard
  const [linkTargetComp, setLinkTargetComp] = React.useState<Record<string, string>>({});
  const [dashboardRepo, setDashboardRepo] = React.useState<string | null>(null);

  const loadStatusAndImported = React.useCallback(async () => {
    if (!workspaceId) return;
    setStatusLoading(true);
    try {
      const [statusRes, importedRes, teamRes] = await Promise.all([
        fetch(`/api/github/status?workspaceId=${workspaceId}`, { cache: "no-store" }).then((r) =>
          r.json()
        ),
        fetch(`/api/github/import?workspaceId=${workspaceId}`, { cache: "no-store" }).then((r) =>
          r.json()
        ),
        fetch(`/api/github/team?workspaceId=${workspaceId}`, { cache: "no-store" }).then((r) =>
          r.json()
        ),
      ]);

      const isConf = Boolean(statusRes.configured);
      setConfigured(isConf);
      setWorkspaceEnabled(Boolean(statusRes.workspaceEnabled ?? true));
      setCanManageWorkspace(Boolean(statusRes.canManageWorkspace));
      if (!isConf) {
        console.error(
          "[ORBYTE GitHub OAuth] Server OAuth credentials are not configured. Refer to GITHUB_OAUTH_SETUP.md."
        );
      }
      setConnected(Boolean(statusRes.connected));
      setConnection(statusRes.connection ?? null);
      setImported(importedRes.repositories ?? []);
      setTeamConnections(teamRes.teamConnections ?? []);
      setWebhookConfigured(Boolean(teamRes.webhookConfigured));
    } finally {
      setStatusLoading(false);
    }
  }, [workspaceId]);

  const loadRepos = React.useCallback(async () => {
    setLoadingRepos(true);
    setRepoError(null);
    try {
      const res = await fetch("/api/github/repos", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setRepoError(data.error ?? "Failed to load repositories");
        setRepos([]);
        if (data.revoked) setConnected(false);
      } else {
        setRepos(data.repos ?? []);
      }
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ghStatus = params.get("github");
    const ghErr = params.get("github_error");
    if (ghStatus === "connected") {
      toast({ title: "GitHub connected successfully", variant: "success" });
      params.delete("github");
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    } else if (ghErr) {
      const friendly =
        ghErr === "cancelled"
          ? "GitHub authorization was cancelled before completion. You can try again anytime."
          : ghErr === "invalid_state"
            ? "Your GitHub authorization session expired. Please retry connecting."
            : ghErr === "not_configured"
              ? "GitHub OAuth is not currently configured on the server."
              : ghErr === "workspace_disabled"
                ? "GitHub integration is not enabled for this workspace yet."
                : `GitHub authorization failed (${ghErr}). Please try again.`;
      setOauthError(friendly);
      params.delete("github_error");
      const next = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${next ? `?${next}` : ""}`);
    }
  }, [toast]);

  React.useEffect(() => {
    loadStatusAndImported();
  }, [loadStatusAndImported]);

  React.useEffect(() => {
    if (connected) loadRepos();
  }, [connected, loadRepos]);

  const startOAuthConnect = () => {
    setOauthError(null);
    setConnecting(true);
    window.location.href = `/api/github/connect?workspaceId=${encodeURIComponent(
      workspaceId
    )}&includePrivate=${includePrivate ? "1" : "0"}`;
  };

  const handleToggleWorkspaceGitHub = async (enable: boolean) => {
    setEnablingWorkspace(true);
    try {
      const res = await fetch("/api/workspaces/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, github_enabled: enable }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast({ title: "Failed to update setting", description: data.error, variant: "error" });
        return;
      }
      setWorkspaceEnabled(enable);
      toast({
        title: enable ? "GitHub integration enabled" : "GitHub integration disabled",
        variant: enable ? "success" : "info",
      });
    } finally {
      setEnablingWorkspace(false);
    }
  };

  const handleDisconnect = async () => {
    await fetch("/api/github/disconnect", { method: "POST" });
    setConnected(false);
    setDisconnectedOnce(true);
    setConnection(null);
    setRepos([]);
    toast({ title: "GitHub disconnected", variant: "info" });
    loadStatusAndImported();
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/github/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Sync failed", description: data.error, variant: "error" });
      } else {
        toast({
          title: "Repositories synchronized",
          description: `Updated ${data.syncedCount} imported repositories.`,
          variant: "success",
        });
      }
      await loadStatusAndImported();
      if (connected) await loadRepos();
    } finally {
      setSyncing(false);
    }
  };

  const handleImportSelected = async () => {
    const selectedRepos = repos.filter((r) => selectedFullNames.includes(r.full_name));
    if (selectedRepos.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/github/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, repos: selectedRepos }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Import failed", description: data.error, variant: "error" });
      } else {
        toast({
          title: "Repositories imported",
          description: `${data.importedCount} new, ${data.updatedCount} refreshed.`,
          variant: "success",
        });
        setSelectedFullNames([]);
        loadStatusAndImported();
      }
    } finally {
      setImporting(false);
    }
  };

  const handleRemoveImported = async (id: string, name: string) => {
    const res = await fetch(`/api/github/import?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      toast({
        title: "Repository removed from Orbyte",
        description: `"${name}" remains untouched on GitHub.`,
        variant: "info",
      });
      loadStatusAndImported();
    }
  };

  const handleToggleShare = async (repo: ImportedRepo) => {
    const res = await fetch("/api/github/import", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: repo.id, shared_with_team: !repo.shared_with_team }),
    });
    if (res.ok) {
      toast({
        title: !repo.shared_with_team ? "Shared with team" : "Private to you",
        variant: "success",
      });
      loadStatusAndImported();
    }
  };

  const handleTogglePin = async (repo: ImportedRepo) => {
    const res = await fetch("/api/github/import", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: repo.id, is_pinned: !repo.is_pinned }),
    });
    if (res.ok) {
      toast({
        title: !repo.is_pinned ? "Pinned to Featured Projects" : "Unpinned from Featured Projects",
        variant: "success",
      });
      loadStatusAndImported();
    }
  };

  const handleLinkToComp = async (repo: GitHubRepoSummary | ImportedRepo) => {
    const fullName = "full_name" in repo ? repo.full_name : repo.repo_full_name;
    const compId = linkTargetComp[fullName];
    if (!compId) return;
    const payloadRepo =
      "full_name" in repo
        ? repo
        : {
            full_name: repo.repo_full_name,
            name: repo.repo_name,
            description: repo.description,
            html_url: repo.html_url,
            language: repo.language,
            private: repo.is_private,
            stargazers_count: repo.stargazers_count,
          };
    const res = await fetch("/api/github/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId, competitionId: compId, repo: payloadRepo }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Link failed", description: data.error, variant: "error" });
    } else {
      toast({ title: "Repository linked to competition", description: fullName, variant: "success" });
    }
  };

  const filteredRepos = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return repos
      .filter((r) => {
        if (visFilter === "public" && r.private) return false;
        if (visFilter === "private" && !r.private) return false;
        if (q && !`${r.full_name} ${r.description ?? ""} ${r.language ?? ""}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.full_name.localeCompare(b.full_name);
        if (sortBy === "stars") return (b.stargazers_count || 0) - (a.stargazers_count || 0);
        return new Date(b.pushed_at || 0).getTime() - new Date(a.pushed_at || 0).getTime();
      });
  }, [repos, search, visFilter, sortBy]);

  const importedSet = React.useMemo(() => new Set(imported.map((r) => r.repo_full_name)), [imported]);
  const webhookUrl =
    typeof window !== "undefined" ? `${window.location.origin}/api/github/webhook` : "/api/github/webhook";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-[var(--accent)]" />
              GitHub Integration & Settings
            </CardTitle>
            <CardDescription>
              Connect GitHub via OAuth to import repositories, inspect commits/PRs, and link projects.
            </CardDescription>
          </div>
          <Badge variant={connected ? "accent" : oauthError ? "outline" : "outline"}>
            {statusLoading
              ? "Checking..."
              : connecting
                ? "Connecting..."
                : connected
                  ? `Connected as @${connection?.github_login}`
                  : oauthError
                    ? "Connection Failed"
                    : disconnectedOnce || connection?.status === "revoked"
                      ? "Disconnected"
                      : "Not Connected"}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-5">
          <AnimatePresence mode="wait">
            {statusLoading ? (
              <motion.div
                key="gh-loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-2.5 py-6 text-xs text-[var(--text-muted)]"
              >
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
                Checking GitHub connection status...
              </motion.div>
            ) : !connected ? (
              <motion.div
                key="gh-disconnected"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                {oauthError && (
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-300">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                      <div>
                        <p className="font-semibold text-rose-200">Connection Failed</p>
                        <p className="mt-0.5 leading-relaxed">{oauthError}</p>
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={startOAuthConnect} disabled={connecting}>
                      Retry
                    </Button>
                  </div>
                )}

                {connection?.status === "revoked" && !oauthError && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                    <p>
                      Your previous GitHub authorization expired or was revoked. Reconnect below to restore repository syncing.
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 space-y-2 text-xs">
                  <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                    Permissions & Privacy
                  </p>
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    ORBYTE requests only the minimum permissions needed to read your GitHub profile and link public repositories to your competitions.
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-[var(--text-muted)]">
                    <li>
                      <code className="text-[var(--text-primary)]">read:user</code> — Display your GitHub username and avatar.
                    </li>
                    <li>
                      <code className="text-[var(--text-primary)]">public_repo</code> — Access public repositories, commits, issues, and pull requests.
                    </li>
                  </ul>
                  <label className="flex items-center gap-2 pt-1.5 text-xs text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePrivate}
                      onChange={(e) => setIncludePrivate(e.target.checked)}
                      className="rounded border-[var(--border-strong)]"
                    />
                    Optional: Also allow access to private repositories
                  </label>
                </div>

                {!configured ? (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
                    GitHub OAuth is not currently configured on the server.
                  </div>
                ) : !workspaceEnabled ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
                    <span className="text-[var(--text-muted)]">
                      GitHub integration is not currently enabled for this workspace.{" "}
                      {canManageWorkspace
                        ? "As workspace administrator, you can enable it below."
                        : "Please contact your workspace administrator to enable GitHub integration."}
                    </span>
                    {canManageWorkspace && (
                      <Button
                        size="sm"
                        disabled={enablingWorkspace}
                        onClick={() => handleToggleWorkspaceGitHub(true)}
                      >
                        {enablingWorkspace && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Enable for Workspace
                      </Button>
                    )}
                  </div>
                ) : (
                  <Button disabled={connecting} onClick={startOAuthConnect}>
                    {connecting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Connecting to GitHub...
                      </>
                    ) : (
                      <>
                        <GitBranch className="h-4 w-4" />
                        {disconnectedOnce || connection?.status === "revoked"
                          ? "Reconnect GitHub"
                          : "Connect GitHub"}
                      </>
                    )}
                  </Button>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="gh-connected"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
              {/* Connected Account Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
                <div className="flex items-center gap-3">
                  {connection?.github_avatar_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={connection.github_avatar_url}
                      alt={connection.github_login}
                      className="h-10 w-10 rounded-full border border-[var(--border-strong)]"
                    />
                  )}
                  <div>
                    <a
                      href={connection?.github_profile_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] inline-flex items-center gap-1"
                    >
                      {connection?.github_name || connection?.github_login}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      @{connection?.github_login} • Scope: <code>{connection?.scope}</code>
                      {connection?.last_sync_at && ` • Synced ${formatDateTime(connection.last_sync_at)}`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" onClick={handleSync} disabled={syncing}>
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                    Sync Now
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
                  <Button variant="destructive" size="sm" onClick={handleDisconnect}>
                    <Unlink className="h-3.5 w-3.5" />
                    Disconnect
                  </Button>
                </div>
              </div>

              {connection?.last_sync_error && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  Last sync error: {connection.last_sync_error}
                </div>
              )}

              {/* Webhook Configuration Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Live Webhook Endpoint
                    <Badge variant={webhookConfigured ? "accent" : "outline"}>
                      {webhookConfigured ? "Signature Verified" : "Secret Optional"}
                    </Badge>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] truncate">
                    {webhookUrl}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    setCopiedWebhook(true);
                    toast({ title: "Webhook URL copied", variant: "success" });
                    setTimeout(() => setCopiedWebhook(false), 2000);
                  }}
                >
                  {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy URL
                </Button>
              </div>

              {/* Team GitHub Connections */}
              {workspaceType === "team" && teamConnections.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Team GitHub Connections
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {teamConnections.map((tm) => (
                      <div
                        key={tm.user_id}
                        className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {tm.github_avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={tm.github_avatar_url}
                              alt={tm.full_name}
                              className="h-6 w-6 rounded-full"
                            />
                          ) : (
                            <div className="h-6 w-6 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)]" />
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--text-primary)] truncate">{tm.full_name}</p>
                            <p className="text-[10px] text-[var(--text-muted)] truncate">
                              {tm.connected ? `@${tm.github_login}` : "Not connected"}
                            </p>
                          </div>
                        </div>
                        <Badge variant={tm.connected ? "accent" : "outline"}>
                          {tm.connected ? "Connected" : "Pending"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Imported Workspace Repositories */}
              {imported.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <FolderGit2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                    Imported Repositories ({imported.length})
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {imported.map((repo) => {
                      const canToggleShare =
                        repo.is_private && (repo.imported_by_user_id === userId || myRole === "admin");
                      return (
                        <div
                          key={repo.id}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2.5 hover:border-[var(--border-strong)] transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setDashboardRepo(repo.repo_full_name)}
                              className="text-left text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] truncate cursor-pointer"
                            >
                              {repo.repo_full_name}
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Badge variant="outline">
                                {repo.is_private ? <Lock className="h-2.5 w-2.5" /> : <Globe className="h-2.5 w-2.5" />}
                              </Badge>
                              {repo.language && <Badge variant="accent">{repo.language}</Badge>}
                            </div>
                          </div>
                          {repo.description && (
                            <p className="text-[11px] text-[var(--text-muted)] line-clamp-2">
                              {repo.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
                            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center gap-1">
                                <Star className="h-3 w-3 text-amber-400" />
                                {repo.stargazers_count}
                              </span>
                              {canToggleShare && workspaceType === "team" && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleShare(repo)}
                                  className="text-[10px] text-[var(--accent)] hover:underline cursor-pointer"
                                >
                                  {repo.shared_with_team ? "Team Shared" : "Private Only"}
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => handleTogglePin(repo)}
                                title={repo.is_pinned ? "Unpin project" : "Pin as featured"}
                              >
                                <Star
                                  className={`h-3 w-3 ${repo.is_pinned ? "fill-amber-400 text-amber-400" : ""}`}
                                />
                                {repo.is_pinned ? "Pinned" : "Pin"}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => setDashboardRepo(repo.repo_full_name)}
                              >
                                Dashboard
                              </Button>
                              <button
                                type="button"
                                onClick={() => handleRemoveImported(repo.id, repo.repo_full_name)}
                                className="rounded-md p-1 text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                                title="Remove from Orbyte"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Repository Explorer */}
              <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Repository Explorer ({filteredRepos.length})
                  </p>
                  {selectedFullNames.length > 0 && (
                    <Button size="sm" onClick={handleImportSelected} disabled={importing}>
                      {importing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      Import Selected ({selectedFullNames.length})
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="relative sm:col-span-6">
                    <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <Input
                      placeholder="Search repositories by name, language..."
                      className="pl-8 h-8 text-xs"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <Select
                    value={visFilter}
                    onChange={(e) => setVisFilter(e.target.value as "all" | "public" | "private")}
                    className="sm:col-span-3 h-8 text-xs"
                  >
                    <option value="all">All Visibility</option>
                    <option value="public">Public Only</option>
                    <option value="private">Private Only</option>
                  </Select>
                  <Select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as "updated" | "name" | "stars")}
                    className="sm:col-span-3 h-8 text-xs"
                  >
                    <option value="updated">Recently Updated</option>
                    <option value="name">Name (A–Z)</option>
                    <option value="stars">Most Stars</option>
                  </Select>
                </div>

                {repoError && <p className="text-xs text-rose-400">{repoError}</p>}

                {loadingRepos ? (
                  <p className="text-xs text-[var(--text-muted)] py-4">Loading GitHub repositories...</p>
                ) : filteredRepos.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-4">No matching repositories found.</p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {filteredRepos.map((repo) => {
                      const isImported = importedSet.has(repo.full_name);
                      const checked = selectedFullNames.includes(repo.full_name);
                      return (
                        <div
                          key={repo.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedFullNames((prev) =>
                                  prev.includes(repo.full_name)
                                    ? prev.filter((n) => n !== repo.full_name)
                                    : [...prev, repo.full_name]
                                )
                              }
                              className="mt-1 rounded border-[var(--border-strong)] cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setDashboardRepo(repo.full_name)}
                                  className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)] truncate cursor-pointer"
                                >
                                  {repo.full_name}
                                </button>
                                <Badge variant="outline">{repo.private ? "Private" : "Public"}</Badge>
                                {repo.language && <Badge>{repo.language}</Badge>}
                                {isImported && <Badge variant="accent">Imported</Badge>}
                              </div>
                              {repo.description && (
                                <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                                  {repo.description}
                                </p>
                              )}
                            </div>
                          </div>

                          {competitions.length > 0 && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Select
                                className="h-7 text-[11px] w-36 px-2"
                                value={linkTargetComp[repo.full_name] ?? ""}
                                onChange={(e) =>
                                  setLinkTargetComp((prev) => ({
                                    ...prev,
                                    [repo.full_name]: e.target.value,
                                  }))
                                }
                              >
                                <option value="">Link competition...</option>
                                {competitions.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </Select>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[11px]"
                                disabled={!linkTargetComp[repo.full_name]}
                                onClick={() => handleLinkToComp(repo)}
                              >
                                Link
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>

      <RepoDashboardDialog
        open={Boolean(dashboardRepo)}
        onOpenChange={(open) => !open && setDashboardRepo(null)}
        fullName={dashboardRepo}
        workspaceId={workspaceId}
      />
    </div>
  );
}
