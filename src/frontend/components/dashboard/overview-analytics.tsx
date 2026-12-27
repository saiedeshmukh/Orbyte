"use client";

import * as React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { BarChart3, Target } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AnimatedNumber } from "@/components/ui/motion";
import type { Competition, Task } from "@/types/database";

const PIPELINE_COLORS: Record<string, string> = {
  Interested: "#6e8c88",
  Pending: "#9670ff",
  Registered: "#21d4c5",
  Active: "#39ff9c",
  Results: "#50ddf5",
  Shortlisted: "#38bdf8",
  Finalist: "#a78bfa",
  Won: "#39ff9c",
};

const TASK_COLORS: Record<string, string> = {
  "To Do": "#6e8c88",
  "In Progress": "#50ddf5",
  "In Review": "#9670ff",
  Completed: "#39ff9c",
  Blocked: "#fb7185",
};

export function OverviewAnalytics({
  competitions,
  tasks,
}: {
  competitions: Competition[];
  tasks: Task[];
}) {
  const pipelineData = React.useMemo(() => {
    const groups = [
      { name: "Interested", count: competitions.filter((c) => c.status === "interested").length },
      { name: "Pending", count: competitions.filter((c) => c.status === "registration_pending").length },
      { name: "Registered", count: competitions.filter((c) => c.status === "registered").length },
      { name: "Active", count: competitions.filter((c) => c.status === "active").length },
      { name: "Results", count: competitions.filter((c) => c.status === "results_pending").length },
      { name: "Shortlisted", count: competitions.filter((c) => c.status === "shortlisted").length },
      { name: "Finalist", count: competitions.filter((c) => c.status === "finalist").length },
      {
        name: "Won",
        count: competitions.filter((c) => c.status === "winner" || c.status === "runner_up").length,
      },
    ].filter((g) => g.count > 0);
    return groups;
  }, [competitions]);

  const taskData = React.useMemo(() => {
    return [
      { name: "To Do", value: tasks.filter((t) => t.status === "todo").length },
      { name: "In Progress", value: tasks.filter((t) => t.status === "in_progress").length },
      { name: "In Review", value: tasks.filter((t) => t.status === "in_review").length },
      { name: "Completed", value: tasks.filter((t) => t.status === "completed").length },
      { name: "Blocked", value: tasks.filter((t) => t.status === "blocked").length },
    ].filter((d) => d.value > 0);
  }, [tasks]);

  const completionPct = React.useMemo(() => {
    if (tasks.length === 0) return 0;
    const done = tasks.filter((t) => t.status === "completed").length;
    return Math.round((done / tasks.length) * 100);
  }, [tasks]);

  if (competitions.length === 0 && tasks.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-label="Workspace analytics">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              Competition Pipeline
            </CardTitle>
            <CardDescription>Distribution across competition stages</CardDescription>
          </div>
          <span className="text-xs font-mono text-[var(--text-muted)]">
            {competitions.length} total
          </span>
        </CardHeader>
        <CardContent className="h-56 pt-2">
          {pipelineData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
              Add competitions to visualize your pipeline.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "var(--text-primary)",
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={38} animationDuration={700} animationEasing="ease-out">
                  {pipelineData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={PIPELINE_COLORS[entry.name] || "var(--accent)"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Task Execution Pulse
            </CardTitle>
            <CardDescription>Real-time completion rate across workspace tasks</CardDescription>
          </div>
          <span className="text-xs font-mono font-semibold text-emerald-400">
            <AnimatedNumber value={completionPct} />% done
          </span>
        </CardHeader>
        <CardContent className="h-56 pt-2 flex items-center">
          {taskData.length === 0 ? (
            <div className="w-full text-center text-xs text-[var(--text-muted)]">
              Create tasks to track execution velocity.
            </div>
          ) : (
            <div className="w-full h-full flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-full sm:w-1/2 h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={taskData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      stroke="none"
                      animationDuration={700}
                      animationEasing="ease-out"
                    >
                      {taskData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={TASK_COLORS[entry.name] || "#64748b"}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                        borderRadius: "10px",
                        fontSize: "12px",
                        color: "var(--text-primary)",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-bold text-[var(--text-primary)]">
                    <AnimatedNumber value={completionPct} />%
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">Complete</span>
                </div>
              </div>
              <div className="w-full sm:w-1/2 grid grid-cols-2 sm:grid-cols-1 gap-1.5">
                {taskData.map((entry) => (
                  <div
                    key={entry.name}
                    className="flex items-center justify-between rounded-lg bg-[var(--bg-elevated)]/60 px-2.5 py-1.5 text-xs"
                  >
                    <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: TASK_COLORS[entry.name] }}
                      />
                      {entry.name}
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {entry.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
