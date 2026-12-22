"use client";

import * as React from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Sparkles,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DailyBriefing, ReadinessBreakdown } from "@/types/database";

export function ReadinessPanel({
  readiness,
  briefing,
  onGenerateAiPlan,
  planningBusy,
}: {
  readiness: ReadinessBreakdown;
  briefing: DailyBriefing | null;
  onGenerateAiPlan: () => void;
  planningBusy: boolean;
}) {
  const statusColor =
    readiness.status_label === "On Track"
      ? "text-[var(--accent)] border-[var(--accent)]/30 bg-[var(--accent)]/10"
      : readiness.status_label === "Needs Attention"
        ? "text-[#F59E0B] border-[#F59E0B]/30 bg-[#F59E0B]/10"
        : readiness.status_label === "At Risk"
          ? "text-[#EF4444] border-[#EF4444]/30 bg-[#EF4444]/10"
          : "text-[var(--accent-cyan)] border-[var(--accent-cyan)]/30 bg-[var(--accent-cyan)]/10";

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Readiness Score Card */}
      <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Hackathon Readiness Score
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {readiness.explanation}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusColor}`}>
              {readiness.status_label}
            </span>
            <div className="text-right">
              <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">
                {readiness.overall_score}%
              </span>
              <div className="text-[10px] font-mono text-[var(--text-muted)]">
                {readiness.known_weight_pct}% data coverage
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${readiness.overall_score}%`,
              background:
                readiness.overall_score >= 75
                  ? "linear-gradient(90deg, #21D4C5, #39FF9C)"
                  : readiness.overall_score >= 45
                    ? "linear-gradient(90deg, #F59E0B, #21D4C5)"
                    : "linear-gradient(90deg, #EF4444, #F59E0B)",
            }}
          />
        </div>

        {/* Weighted Factors */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          {readiness.factors.map((f) => (
            <div
              key={f.key}
              className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {f.label}
                </span>
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  {f.score !== null ? `${f.score}%` : "Unknown"} · {f.weight}w
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)] line-clamp-2">
                {f.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Completed vs Remaining */}
        <div className="grid gap-3 sm:grid-cols-2 pt-1">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/20 p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent-emerald)]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Completed Requirements ({readiness.completed_requirements.length})
            </div>
            <ul className="mt-2 space-y-1 text-xs text-[var(--text-secondary)]">
              {readiness.completed_requirements.length === 0 ? (
                <li className="text-[var(--text-muted)]">No completed requirements yet.</li>
              ) : (
                readiness.completed_requirements.slice(0, 4).map((item, i) => (
                  <li key={i} className="truncate">• {item}</li>
                ))
              )}
            </ul>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-black/20 p-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#F59E0B]">
              <HelpCircle className="h-3.5 w-3.5" />
              Remaining / Incomplete ({readiness.remaining_requirements.length})
            </div>
            <ul className="mt-2 space-y-1 text-xs text-[var(--text-secondary)]">
              {readiness.remaining_requirements.length === 0 ? (
                <li className="text-[var(--text-muted)]">All configured requirements complete.</li>
              ) : (
                readiness.remaining_requirements.slice(0, 4).map((item, i) => (
                  <li key={i} className="truncate">• {item}</li>
                ))
              )}
            </ul>
          </div>
        </div>
      </div>

      {/* Daily Briefing & AI Manager Card */}
      <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--accent-cyan)]" />
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Daily Command Briefing
              </h2>
            </div>
            {readiness.time_remaining_hours !== null && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-black/30 px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                <Clock className="h-3 w-3 text-[var(--accent)]" />
                {readiness.time_remaining_hours >= 0
                  ? `${readiness.time_remaining_hours}h left`
                  : `${Math.abs(readiness.time_remaining_hours)}h overdue`}
              </span>
            )}
          </div>

          {briefing && (
            <>
              <p className="text-xs text-[var(--text-secondary)]">{briefing.summary}</p>

              {briefing.critical_blockers.length > 0 && (
                <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FCA5A5]">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Major Blockers
                  </div>
                  {briefing.critical_blockers.slice(0, 3).map((b, i) => (
                    <p key={i} className="text-xs text-[#FECACA] truncate">• {b}</p>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Top Priorities
                </div>
                {briefing.priorities.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No open tasks queued.</p>
                ) : (
                  <ul className="space-y-1">
                    {briefing.priorities.map((p, i) => (
                      <li key={i} className="text-xs text-[var(--text-secondary)] truncate">
                        {i + 1}. {p}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/5 p-3">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent)]">
                  Recommended Next Action
                </div>
                <p className="mt-1 text-xs font-medium text-[var(--text-primary)]">
                  {briefing.recommended_next_action}
                </p>
              </div>
            </>
          )}
        </div>

        <Button
          onClick={onGenerateAiPlan}
          disabled={planningBusy}
          className="w-full justify-center gap-2"
          variant="default"
        >
          <Sparkles className="h-4 w-4" />
          {planningBusy ? "Generating Completion Plan..." : "Generate AI Completion Plan"}
        </Button>
      </div>
    </div>
  );
}
