"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Radar, Sparkles } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AnimatedNumber } from "@/components/ui/motion";
import {
  computeDeadlineRadar,
  type RadarBlip,
  type Urgency,
} from "@/shared/lib/deadline-radar";
import { formatDate, formatRelativeDeadline } from "@/shared/lib/utils";
import type { Competition, Round, Task } from "@/types/database";

const URGENCY_STYLES: Record<Urgency, { dot: string; chip: string; label: string }> = {
  overdue: {
    dot: "#fb7185",
    chip: "border-rose-400/40 bg-rose-400/10 text-rose-300",
    label: "Overdue",
  },
  critical: {
    dot: "#fbbf24",
    chip: "border-amber-400/40 bg-amber-400/10 text-amber-300",
    label: "Critical",
  },
  soon: {
    dot: "#50ddf5",
    chip: "border-cyan-400/40 bg-cyan-400/10 text-cyan-300",
    label: "This week",
  },
  watch: {
    dot: "#21d4c5",
    chip: "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
    label: "Watch",
  },
  calm: {
    dot: "#39ff9c",
    chip: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
    label: "Calm",
  },
};

/** Radius encodes time-to-deadline: overdue sits on the core, 30+ days on the rim. */
function blipPosition(blip: RadarBlip, index: number) {
  const clampedDays = Math.min(Math.max(blip.days, 0), 30);
  const radius = 14 + (clampedDays / 30) * 78; // % of half-size
  // Deterministic golden-angle spread so blips never stack in a line.
  const angle = (index * 137.5 - 90) * (Math.PI / 180);
  return {
    left: `${50 + Math.cos(angle) * radius * 0.5}%`,
    top: `${50 + Math.sin(angle) * radius * 0.5}%`,
  };
}

function ScoreRing({ score }: { score: number }) {
  const reduceMotion = useReducedMotion();
  const r = 30;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (score / 100) * circumference;
  return (
    <div className="relative h-[76px] w-[76px] shrink-0" role="img" aria-label={`Readiness score ${score} out of 100`}>
      <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="38" cy="38" r={r} fill="none" stroke="var(--bg-elevated)" strokeWidth="7" />
        <motion.circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="url(#radar-score-gradient)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: reduceMotion ? offset : circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: reduceMotion ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] }}
        />
        <defs>
          <linearGradient id="radar-score-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#21d4c5" />
            <stop offset="100%" stopColor="#39ff9c" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="font-mono text-xl font-bold leading-none text-[var(--text-primary)]">
          <AnimatedNumber value={score} />
        </span>
        <span className="mt-0.5 text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
          / 100
        </span>
      </div>
    </div>
  );
}

export function DeadlineRadar({
  competitions,
  rounds,
  tasks,
}: {
  competitions: Competition[];
  rounds: Round[];
  tasks: Task[];
}) {
  const reduceMotion = useReducedMotion();
  const radar = React.useMemo(
    () => computeDeadlineRadar(competitions, rounds, tasks),
    [competitions, rounds, tasks]
  );
  const { score, verdict, signals, blips, nextAction } = radar;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Radar className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            Deadline Radar
            <Badge variant="accent">New</Badge>
          </CardTitle>
          <CardDescription>
            Readiness &amp; momentum, computed live from your competitions, rounds and tasks
          </CardDescription>
        </div>
        <span className="text-xs font-medium text-[var(--accent)]">{verdict}</span>
      </CardHeader>

      <CardContent className="grid gap-5 pt-2 md:grid-cols-[auto_1fr] lg:grid-cols-[auto_1fr_1.1fr]">
        {/* Score + signals */}
        <div className="flex items-start gap-4">
          {score !== null ? (
            <ScoreRing score={score} />
          ) : (
            <div className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--border-strong)] text-center text-[10px] leading-tight text-[var(--text-muted)]">
              No data
              <br />
              yet
            </div>
          )}
          <ul className="min-w-[170px] flex-1 space-y-2.5" aria-label="Readiness signals">
            {signals.map((signal, i) => (
              <li key={signal.key}>
                <div className="flex items-baseline justify-between gap-3 text-[11px]">
                  <span className="font-medium text-[var(--text-secondary)]">{signal.label}</span>
                  <span className="font-mono text-[var(--text-muted)]">{signal.value}</span>
                </div>
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]"
                  role="progressbar"
                  aria-label={`${signal.label}: ${signal.value} out of 100. ${signal.detail}`}
                  aria-valuenow={signal.value}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-[#21d4c5] to-[#39ff9c]"
                    initial={{ width: reduceMotion ? `${signal.value}%` : "0%" }}
                    animate={{ width: `${signal.value}%` }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.7,
                      delay: reduceMotion ? 0 : 0.08 * i,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  />
                </div>
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{signal.detail}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* Radar plot */}
        <div className="flex items-center gap-4">
          <div
            className="relative mx-auto aspect-square w-full max-w-[190px] shrink-0"
            role="img"
            aria-label={
              blips.length === 0
                ? "Radar plot: no upcoming deadlines"
                : `Radar plot of ${blips.length} upcoming deadlines. Nearest: ${blips[0].title}, ${formatRelativeDeadline(blips[0].date)}.`
            }
          >
            {[100, 72, 44].map((size) => (
              <span
                key={size}
                aria-hidden="true"
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--border-subtle)]"
                style={{ width: `${size}%`, height: `${size}%` }}
              />
            ))}
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[var(--border-subtle)]/60"
            />
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-[var(--border-subtle)]/60"
            />
            {!reduceMotion && (
              <span aria-hidden="true" className="radar-sweep absolute inset-0 rounded-full" />
            )}
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] shadow-[0_0_12px_var(--accent)]"
            />
            {blips.map((blip, i) => (
              <motion.span
                key={blip.id}
                aria-hidden="true"
                title={`${blip.title} — ${formatRelativeDeadline(blip.date)}`}
                className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--bg-canvas)]"
                style={{
                  ...blipPosition(blip, i),
                  backgroundColor: URGENCY_STYLES[blip.urgency].dot,
                  boxShadow: `0 0 10px ${URGENCY_STYLES[blip.urgency].dot}`,
                }}
                initial={{ scale: reduceMotion ? 1 : 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.35,
                  delay: reduceMotion ? 0 : 0.15 + i * 0.07,
                  ease: [0.16, 1, 0.3, 1],
                }}
              />
            ))}
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
              centre = due now · rim = 30d+
            </span>
          </div>

          <ul className="hidden min-w-0 flex-1 space-y-1.5 xl:block" aria-label="Nearest deadlines">
            {blips.length === 0 ? (
              <li className="text-xs text-[var(--text-muted)]">
                No deadlines on the radar. Add a competition with a deadline and it will appear here.
              </li>
            ) : (
              blips.slice(0, 4).map((blip) => (
                <li key={blip.id}>
                  <Link
                    href={blip.href}
                    className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-[var(--bg-elevated)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-[var(--text-primary)]">
                        {blip.title}
                      </span>
                      <span className="block text-[10px] text-[var(--text-muted)]">
                        {blip.subtitle} · {formatDate(blip.date)}
                      </span>
                    </span>
                    <Badge className={URGENCY_STYLES[blip.urgency].chip}>
                      {formatRelativeDeadline(blip.date)}
                    </Badge>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </div>

        {/* Next best action */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)]/60 p-4 md:col-span-2 lg:col-span-1">
          <div>
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Next best action
            </p>
            <h3 className="mt-2 text-sm font-semibold leading-snug text-[var(--text-primary)]">
              {nextAction.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {nextAction.reason}
            </p>
          </div>
          <Link href={nextAction.href} className="self-start">
            <Button size="sm">
              {nextAction.cta}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
