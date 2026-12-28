"use client";

import * as React from "react";
import { Check, Copy, KeyRound, Puzzle, RefreshCw, Trash2, Upload } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/shared/lib/utils";
import type { IncomingUnstopApplication } from "@/app/api/unstop/applications/sync/route";

function parseCsvApplications(text: string): IncomingUnstopApplication[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ""));
  const out: IncomingUnstopApplication[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const get = (keys: string[]) => {
      const idx = headers.findIndex((h) => keys.some((k) => h.includes(k)));
      return idx >= 0 ? cols[idx] || null : null;
    };
    const title = get(["event", "title", "name", "competition"]);
    if (!title) continue;
    out.push({
      application_id: get(["application_id", "app_id", "id"]),
      title,
      official_url: get(["url", "link"]),
      organizer: get(["org", "institute", "company"]),
      category: get(["category", "type"]),
      registration_date: get(["registration_date", "registered", "date"]),
      registered_by_email: get(["email"]),
      team_name: get(["team_name", "team"]),
      form_status: get(["form_status", "form"]),
      team_status: get(["team_status"]),
      deadline: get(["deadline"]),
      application_status: get(["application_status", "status"]),
    });
  }
  return out;
}

export function UnstopSyncDialog({
  open,
  onOpenChange,
  workspaceId,
  workspaceName,
  onSynced,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string;
  workspaceName?: string;
  onSynced: () => void;
}) {
  const { toast } = useToast();
  const [tab, setTab] = React.useState<"extension" | "import">("extension");
  const [tokenMeta, setTokenMeta] = React.useState<{
    token_prefix: string;
    created_at: string;
    last_used_at: string | null;
  } | null>(null);
  const [rawToken, setRawToken] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open || !workspaceId) return;
    fetch(`/api/unstop/sync-token?workspaceId=${workspaceId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setTokenMeta(d.token ?? null))
      .catch(() => {});
  }, [open, workspaceId]);

  async function handleGenerateToken() {
    setBusy(true);
    try {
      const res = await fetch("/api/unstop/sync-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId }),
      });
      const data = await res.json();
      if (res.ok) {
        setRawToken(data.rawToken);
        setTokenMeta(data.token);
        toast({ title: "Sync Token generated", description: "Copy it into the ORBYTE Chrome Extension.", variant: "success" });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeToken() {
    setBusy(true);
    try {
      await fetch(`/api/unstop/sync-token?workspaceId=${workspaceId}`, { method: "DELETE" });
      setRawToken(null);
      setTokenMeta(null);
      toast({ title: "Sync Token revoked", variant: "info" });
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      let applications: IncomingUnstopApplication[] = [];
      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(text);
        applications = Array.isArray(parsed) ? parsed : parsed.applications || [];
      } else {
        applications = parseCsvApplications(text);
      }
      if (applications.length === 0) {
        toast({ title: "No applications found in file", variant: "error" });
        return;
      }
      const res = await fetch("/api/unstop/applications/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, source: "file_import", applications }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Import failed", description: data.error, variant: "error" });
        return;
      }
      toast({
        title: "Applications imported",
        description: `${data.createdCount} new, ${data.updatedCount} updated.`,
        variant: "success",
      });
      onOpenChange(false);
      onSynced();
    } catch (err) {
      toast({
        title: "Could not parse file",
        description: err instanceof Error ? err.message : "Use CSV or JSON export",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Sync Unstop My Applications"
      description="Sync your actual registered Unstop applications via the ORBYTE Chrome Extension or CSV/JSON import."
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex gap-2 border-b border-[var(--border-subtle)] pb-2">
          <button
            type="button"
            onClick={() => setTab("extension")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === "extension"
                ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
            }`}
          >
            <Puzzle className="h-3.5 w-3.5" />
            Chrome Extension (Recommended)
          </button>
          <button
            type="button"
            onClick={() => setTab("import")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === "import"
                ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            CSV / JSON Fallback
          </button>
        </div>

        {tab === "extension" ? (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3.5 space-y-2">
              <div className="font-semibold text-[var(--text-primary)]">How it works (Zero Passwords / Zero Cookies)</div>
              <ol className="list-decimal list-inside space-y-1 text-[var(--text-secondary)]">
                <li>Load <code className="font-mono text-[var(--accent)]">chrome-extension/</code> in <code className="font-mono">chrome://extensions</code> (Developer Mode → Load unpacked).</li>
                <li>Generate an ORBYTE Sync Token below and paste it into the extension popup, together with the Orbyte URL below. The token syncs into the <strong>{workspaceName || "current"}</strong> workspace only — if your events land in the wrong workspace, this is why.</li>
                <li>Open Unstop → <strong>My Activity → My Applications</strong> and click <strong>Sync My Applications to ORBYTE</strong>.</li>
              </ol>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3.5 space-y-3">
              <div className="space-y-1.5">
                <span className="font-medium text-[var(--text-primary)]">Orbyte URL for the extension</span>
                <p className="text-[var(--text-muted)]">
                  Paste this exact URL into the extension popup. If it points anywhere else
                  (for example localhost:3000 while Orbyte runs on another port), sync goes
                  to the wrong place and no events appear.
                </p>
                <Input
                  readOnly
                  value={typeof window !== "undefined" ? window.location.origin : ""}
                  className="font-mono text-[11px]"
                  onFocus={(e) => e.target.select()}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <KeyRound className="h-3.5 w-3.5 text-[var(--accent)]" />
                  ORBYTE Sync Token{workspaceName ? ` — ${workspaceName}` : ""}
                </span>
                {tokenMeta && (
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {tokenMeta.token_prefix}
                    {tokenMeta.last_used_at ? ` · Used ${formatDateTime(tokenMeta.last_used_at)}` : ""}
                  </span>
                )}
              </div>

              {rawToken && (
                <div className="flex items-center gap-2">
                  <Input readOnly value={rawToken} className="font-mono text-[11px]" />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      navigator.clipboard.writeText(rawToken);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <Button size="sm" onClick={handleGenerateToken} disabled={busy}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  {tokenMeta ? "Regenerate Token" : "Generate Sync Token"}
                </Button>
                {tokenMeta && (
                  <Button size="sm" variant="outline" onClick={handleRevokeToken} disabled={busy}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Revoke
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            <p className="text-[var(--text-secondary)]">
              Upload a CSV or JSON file containing your Unstop My Applications records (<code className="font-mono">title, official_url, organizer, category, registration_date, team_name, form_status, team_status, deadline, application_status</code>).
            </p>
            <div>
              <Label htmlFor="unstop-file-import">Select CSV or JSON File</Label>
              <Input
                id="unstop-file-import"
                type="file"
                accept=".csv,.json"
                disabled={busy}
                onChange={handleFileUpload}
              />
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
