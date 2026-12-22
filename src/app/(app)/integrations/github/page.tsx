"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, GitBranch } from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { GitHubWorkspacePanel } from "@/components/github/github-workspace-panel";
import { MotionPage } from "@/components/ui/motion";
import { Button } from "@/components/ui/button";
import type { Competition } from "@/types/database";

export default function GitHubIntegrationPage() {
  const { activeWorkspace, user, myRole } = useWorkspace();
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);

  React.useEffect(() => {
    if (!activeWorkspace?.id) return;
    fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setCompetitions(d.competitions ?? []))
      .catch(() => {});
  }, [activeWorkspace?.id]);

  return (
    <MotionPage className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-4">
        <div>
          <Link
            href="/integrations"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Integrations
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2.5">
            <GitBranch className="h-6 w-6 text-emerald-400" />
            GitHub Integration
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Connect your GitHub developer profile, showcase public repositories, and link hackathon builds.
          </p>
        </div>
        <Link href="/competitions">
          <Button variant="outline" size="sm">
            View Hackathon Portfolio
          </Button>
        </Link>
      </div>

      {activeWorkspace?.id && user?.id && (
        <GitHubWorkspacePanel
          workspaceId={activeWorkspace.id}
          workspaceType={activeWorkspace.type}
          userId={user.id}
          myRole={myRole}
          competitions={competitions}
        />
      )}
    </MotionPage>
  );
}
