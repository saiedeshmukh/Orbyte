"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Search,
  LayoutDashboard,
  Trophy,
  CheckSquare,
  CalendarDays,
  User,
  Plus,
  Sparkles,
  Sun,
  Moon,
  ArrowRight,
  Blocks,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { cn } from "@/lib/utils";
import type { Competition, Task } from "@/types/database";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenAssistant: () => void;
  onToggleTheme: () => void;
  theme: "dark" | "light";
}

export function CommandPalette({
  open,
  onOpenChange,
  onOpenAssistant,
  onToggleTheme,
  theme,
}: CommandPaletteProps) {
  const router = useRouter();
  const { activeWorkspace } = useWorkspace();
  const [query, setQuery] = React.useState("");
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open || !activeWorkspace?.id) return;
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 40);
    Promise.all([
      fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { competitions: [] }))
        .catch(() => ({ competitions: [] })),
      fetch(`/api/tasks?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { tasks: [] }))
        .catch(() => ({ tasks: [] })),
    ]).then(([cData, tData]) => {
      setCompetitions(cData.competitions ?? []);
      setTasks(tData.tasks ?? []);
    });
  }, [open, activeWorkspace?.id]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const q = query.trim().toLowerCase();

  const navItems = [
    { label: "Overview Dashboard", href: "/", icon: LayoutDashboard, hint: "G O" },
    { label: "My Competitions", href: "/competitions", icon: Trophy, hint: "G C" },
    { label: "Task Board", href: "/tasks", icon: CheckSquare, hint: "G T" },
    { label: "Calendar & Deadlines", href: "/calendar", icon: CalendarDays, hint: "G D" },
    { label: "Integrations Hub", href: "/integrations", icon: Blocks, hint: "G I" },
    { label: "Profile & Settings", href: "/profile", icon: User, hint: "G P" },
  ].filter((item) => !q || item.label.toLowerCase().includes(q));

  const matchedCompetitions = competitions
    .filter((c) => !q || `${c.name} ${c.organizer}`.toLowerCase().includes(q))
    .slice(0, 4);

  const matchedTasks = tasks
    .filter((t) => !q || t.title.toLowerCase().includes(q))
    .slice(0, 4);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center pt-[12vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => onOpenChange(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl glass-panel shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--accent)] shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search competitions, tasks, or jump to a page..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              <div>
                <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Quick Actions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 px-1">
                  <button
                    type="button"
                    onClick={() => go("/competitions?new=1")}
                    className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[var(--accent)]" />
                    New Competition
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenAssistant();
                    }}
                    className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-violet-500/40 hover:bg-violet-500/10 transition-colors cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                    Ask ORBYTE AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheme();
                      onOpenChange(false);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                  >
                    {theme === "dark" ? (
                      <Sun className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <Moon className="h-3.5 w-3.5 text-indigo-400" />
                    )}
                    {theme === "dark" ? "Light Mode" : "Dark Mode"}
                  </button>
                </div>
              </div>

              {navItems.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Navigation
                  </p>
                  <div className="space-y-0.5">
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.href}
                          type="button"
                          onClick={() => go(item.href)}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                            {item.label}
                          </span>
                          <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchedCompetitions.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Competitions
                  </p>
                  <div className="space-y-0.5">
                    {matchedCompetitions.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => go(`/competitions/${c.id}`)}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Trophy className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {c.name}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)] truncate">
                            {c.organizer}
                          </span>
                        </span>
                        <span className={cn("text-[10px] uppercase tracking-wide text-[var(--text-muted)]")}>
                          {c.status.replace("_", " ")}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedTasks.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Tasks
                  </p>
                  <div className="space-y-0.5">
                    {matchedTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => go("/tasks")}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <CheckSquare className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {t.title}
                          </span>
                        </span>
                        <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                          {t.priority}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
