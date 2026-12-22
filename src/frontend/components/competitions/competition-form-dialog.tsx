"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { COMPETITION_CATEGORIES, COMPETITION_STATUS_CONFIG } from "@/shared/lib/constants";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import type { Competition, CompetitionStatus } from "@/types/database";

interface CompetitionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData?: Competition | null;
  onSaved: () => void;
}

function toDateInput(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : "";
}

function toIsoOrNull(dateStr: string): string | null {
  return dateStr ? new Date(`${dateStr}T23:59:00Z`).toISOString() : null;
}

export function CompetitionFormDialog({
  open,
  onOpenChange,
  initialData,
  onSaved,
}: CompetitionFormDialogProps) {
  const { activeWorkspace } = useWorkspace();
  const isEdit = Boolean(initialData?.id);

  const [name, setName] = React.useState("");
  const [organizer, setOrganizer] = React.useState("");
  const [platform, setPlatform] = React.useState("");
  const [registrationUrl, setRegistrationUrl] = React.useState("");
  const [officialUrl, setOfficialUrl] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState("AI / ML");
  const [regDate, setRegDate] = React.useState("");
  const [subDeadline, setSubDeadline] = React.useState("");
  const [resultDate, setResultDate] = React.useState("");
  const [currentRound, setCurrentRound] = React.useState("1");
  const [status, setStatus] = React.useState<CompetitionStatus>("interested");
  const [projectName, setProjectName] = React.useState("");
  const [githubUrl, setGithubUrl] = React.useState("");
  const [deploymentUrl, setDeploymentUrl] = React.useState("");
  const [submissionUrl, setSubmissionUrl] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setError(null);
      if (initialData) {
        setName(initialData.name ?? "");
        setOrganizer(initialData.organizer ?? "");
        setPlatform(initialData.platform ?? "");
        setRegistrationUrl(initialData.registration_url ?? "");
        setOfficialUrl(initialData.official_url ?? "");
        setDescription(initialData.description ?? "");
        setCategory(initialData.category ?? "General");
        setRegDate(toDateInput(initialData.registration_date));
        setSubDeadline(toDateInput(initialData.submission_deadline));
        setResultDate(toDateInput(initialData.result_announcement_date));
        setCurrentRound(String(initialData.current_round_number ?? 1));
        setStatus(initialData.status ?? "interested");
        setProjectName(initialData.project_name ?? "");
        setGithubUrl(initialData.github_url ?? "");
        setDeploymentUrl(initialData.deployment_url ?? "");
        setSubmissionUrl(initialData.submission_url ?? "");
        setNotes(initialData.notes ?? "");
      } else {
        setName("");
        setOrganizer("");
        setPlatform("");
        setRegistrationUrl("");
        setOfficialUrl("");
        setDescription("");
        setCategory("AI / ML");
        setRegDate("");
        setSubDeadline("");
        setResultDate("");
        setCurrentRound("1");
        setStatus("interested");
        setProjectName("");
        setGithubUrl("");
        setDeploymentUrl("");
        setSubmissionUrl("");
        setNotes("");
      }
    }
  }, [open, initialData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !name.trim()) return;

    setSaving(true);
    setError(null);

    const payload = {
      workspace_id: activeWorkspace.id,
      name: name.trim(),
      organizer: organizer.trim(),
      platform: platform.trim() || null,
      registration_url: registrationUrl.trim() || null,
      official_url: officialUrl.trim() || null,
      description: description.trim() || null,
      category,
      registration_date: toIsoOrNull(regDate),
      submission_deadline: toIsoOrNull(subDeadline),
      result_announcement_date: toIsoOrNull(resultDate),
      current_round_number: Number(currentRound) || 1,
      status,
      project_name: projectName.trim() || null,
      github_url: githubUrl.trim() || null,
      deployment_url: deploymentUrl.trim() || null,
      submission_url: submissionUrl.trim() || null,
      notes: notes.trim() || null,
    };

    try {
      const res = await fetch(
        isEdit && initialData?.id ? `/api/competitions/${initialData.id}` : "/api/competitions",
        {
          method: isEdit && initialData?.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save competition");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save competition");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? `Edit ${initialData?.name}` : "Add Competition"}
      description="Quick-add a competition. Leave any unannounced dates blank."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-800/60 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Label htmlFor="c-name">Competition Name *</Label>
            <Input
              id="c-name"
              required
              placeholder="e.g., ETHGlobal Agentic Hackathon"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="c-org">Organizer</Label>
            <Input
              id="c-org"
              placeholder="e.g., ETHGlobal"
              value={organizer}
              onChange={(e) => setOrganizer(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="c-plat">Platform</Label>
            <Input
              id="c-plat"
              placeholder="e.g., Devfolio, Unstop, Devpost"
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="c-status">Status</Label>
            <Select
              id="c-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CompetitionStatus)}
            >
              {Object.entries(COMPETITION_STATUS_CONFIG).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="c-cat">Category</Label>
            <Select id="c-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              {COMPETITION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="c-regurl">Registration Link</Label>
            <Input
              id="c-regurl"
              type="url"
              placeholder="https://..."
              value={registrationUrl}
              onChange={(e) => setRegistrationUrl(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="c-web">Official Website</Label>
            <Input
              id="c-web"
              type="url"
              placeholder="https://..."
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[#222630] pt-3">
          <div>
            <Label htmlFor="c-regdate">Registration Date</Label>
            <Input id="c-regdate" type="date" value={regDate} onChange={(e) => setRegDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-subdate">Submission Deadline</Label>
            <Input id="c-subdate" type="date" value={subDeadline} onChange={(e) => setSubDeadline(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-resdate">Result Date</Label>
            <Input id="c-resdate" type="date" value={resultDate} onChange={(e) => setResultDate(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-round">Current Round</Label>
            <Input id="c-round" type="number" min={1} value={currentRound} onChange={(e) => setCurrentRound(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[#222630] pt-3">
          <div>
            <Label htmlFor="c-proj">Project Name</Label>
            <Input id="c-proj" value={projectName} onChange={(e) => setProjectName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-gh">GitHub Link</Label>
            <Input id="c-gh" type="url" placeholder="https://github.com/..." value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-dep">Deployment Link</Label>
            <Input id="c-dep" type="url" placeholder="https://..." value={deploymentUrl} onChange={(e) => setDeploymentUrl(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-sub">Submission Link</Label>
            <Input id="c-sub" type="url" placeholder="https://..." value={submissionUrl} onChange={(e) => setSubmissionUrl(e.target.value)} />
          </div>
        </div>

        <div>
          <Label htmlFor="c-desc">Description</Label>
          <Textarea id="c-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="c-notes">Notes</Label>
          <Textarea id="c-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <div className="flex justify-end gap-2 border-t border-[#222630] pt-3">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? "Save Changes" : "Add Competition"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
