"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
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
  Crosshair,
  Clock,
  Keyboard,
  Users,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { cn } from "@/shared/lib/utils";
import type { Competition, Task } from "@/types/database";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenAssistant: () => void;
  onOpenShortcuts: () => void;
  onToggleTheme: () => void;
  theme: "dark" | "light";
}

interface PaletteEntry {
  id: string;
  group: "Recent" | "Quick Actions" | "Navigation" | "Hackathons & Projects" | "Tasks" | "Team Members";
  label: string;
  subtitle?: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass?: string;
  onSelect: () => void;
}

const RECENT_STORAGE_KEY = "orbyte_recent_routes";

const ROUTE_LABELS: Record<string, string> = {
  "/": "Overview Dashboard",
  "/command-center": "Hackathon Command Center",
  "/competitions": "Competitions & Projects",
  "/tasks": "Tasks",
  "/calendar": "Calendar & Deadlines",
  "/integrations": "Integrations Hub",
  "/profile": "Profile & Settings",
};

export function CommandPalette({
  open,
  onOpenChange,
  onOpenAssistant,
  onOpenShortcuts,
  onToggleTheme,
  theme,
}: CommandPaletteProps) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { activeWorkspace, members } = useWorkspace();
  const [query, setQuery] = React.useState("");
  const [competitions, setCompetitions] = React.useState<Competition[]>([]);
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [recentRoutes, setRecentRoutes] = React.useState<string[]>([]);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      const parsed: string[] = raw ? JSON.parse(raw) : [];
      const next = [pathname, ...parsed.filter((p) => p !== pathname)].slice(0, 4);
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      setRecentRoutes(next);
    } catch {
      // ignore storage errors
    }
  }, [pathname]);

  React.useEffect(() => {
    if (!open || !activeWorkspace?.id) return;
    setTimeout(() => {
      setQuery("");
      setActiveIndex(0);
      inputRef.current?.focus();
    }, 10);

    Promise.all([
      fetch(`/api/competitions?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => ({})),
      fetch(`/api/tasks?workspaceId=${activeWorkspace.id}`, { cache: "no-store" })
        .then((r) => r.json())
        .catch(() => ({})),
    ]).then(([cData, tData]) => {
      setCompetitions(cData.competitions ?? []);
      setTasks(tData.tasks ?? []);
    });
  }, [open, activeWorkspace?.id]);

  const go = React.useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href);
    },
    [onOpenChange, router]
  );

  const entries = React.useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteEntry[] = [];

    if (!q) {
      for (const route of recentRoutes) {
        if (route === pathname) continue;
        const title = ROUTE_LABELS[route];
        if (!title) continue;
        list.push({
          id: `recent-${route}`,
          group: "Recent",
          label: title,
          subtitle: "Recently visited",
          hint: "↵",
          icon: Clock,
          iconClass: "text-[var(--accent-cyan)]",
          onSelect: () => go(route),
        });
      }
    }

    const quickActions = (
      [
        {
          id: "act-new-comp",
          group: "Quick Actions",
          label: "New Competition / Hackathon",
          subtitle: "Add an event to your workspace",
          hint: "Action",
          icon: Plus,
          iconClass: "text-[var(--accent)]",
          onSelect: () => go("/competitions?new=1"),
        },
        {
          id: "act-new-task",
          group: "Quick Actions",
          label: "Create Task",
          subtitle: "Open tasks board to add a task",
          hint: "Action",
          icon: CheckSquare,
          iconClass: "text-[var(--accent-emerald)]",
          onSelect: () => go("/tasks"),
        },
        {
          id: "act-ai",
          group: "Quick Actions",
          label: "Ask ORBYTE AI",
          subtitle: "Workspace intelligence & planning",
          hint: "AI",
          icon: Sparkles,
          iconClass: "text-[var(--accent-violet)]",
          onSelect: () => {
            onOpenChange(false);
            onOpenAssistant();
          },
        },
        {
          id: "act-shortcuts",
          group: "Quick Actions",
          label: "View Keyboard Shortcuts",
          subtitle: "Global shortcuts reference",
          hint: "?",
          icon: Keyboard,
          iconClass: "text-[var(--text-secondary)]",
          onSelect: () => {
            onOpenChange(false);
            onOpenShortcuts();
          },
        },
        {
          id: "act-theme",
          group: "Quick Actions",
          label: theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
          subtitle: "Toggle visual theme",
          hint: "Theme",
          icon: theme === "dark" ? Sun : Moon,
          iconClass: "text-amber-400",
          onSelect: () => {
            onToggleTheme();
            onOpenChange(false);
          },
        },
      ] satisfies PaletteEntry[]
    ).filter((a) => !q || `${a.label} ${a.subtitle}`.toLowerCase().includes(q));
    list.push(...quickActions);

    const navItems = (
      [
        { id: "nav-d", group: "Navigation", label: "Overview Dashboard", hint: "G then D", icon: LayoutDashboard, onSelect: () => go("/") },
        { id: "nav-h", group: "Navigation", label: "Hackathon Command Center", hint: "G then H", icon: Crosshair, onSelect: () => go("/command-center") },
        { id: "nav-p", group: "Navigation", label: "Competitions & Projects", hint: "G then P", icon: Trophy, onSelect: () => go("/competitions") },
        { id: "nav-t", group: "Navigation", label: "Tasks", hint: "G then T", icon: CheckSquare, onSelect: () => go("/tasks") },
        { id: "nav-c", group: "Navigation", label: "Calendar & Deadlines", hint: "G then C", icon: CalendarDays, onSelect: () => go("/calendar") },
        { id: "nav-i", group: "Navigation", label: "Integrations Hub", hint: "G then I", icon: Blocks, onSelect: () => go("/integrations") },
        { id: "nav-prof", group: "Navigation", label: "Profile & Settings", hint: "Settings", icon: User, onSelect: () => go("/profile") },
      ] satisfies PaletteEntry[]
    ).filter((n) => !q || n.label.toLowerCase().includes(q));
    list.push(...navItems);

    const matchedComps = competitions
      .filter((c) => !q || `${c.name} ${c.organizer} ${c.project_name || ""}`.toLowerCase().includes(q))
      .slice(0, 5)
      .map<PaletteEntry>((c) => ({
        id: `comp-${c.id}`,
        group: "Hackathons & Projects",
        label: c.name,
        subtitle: c.project_name ? `${c.organizer} · ${c.project_name}` : c.organizer,
        hint: "Command Center",
        icon: Trophy,
        iconClass: "text-[var(--accent)]",
        onSelect: () => go(`/command-center?id=${c.id}`),
      }));
    list.push(...matchedComps);

    const matchedTasks = tasks
      .filter((t) => !q || `${t.title} ${t.priority} ${t.status}`.toLowerCase().includes(q))
      .slice(0, 5)
      .map<PaletteEntry>((t) => ({
        id: `task-${t.id}`,
        group: "Tasks",
        label: t.title,
        subtitle: `${t.status.replace("_", " ")} · ${t.priority} priority`,
        hint: "Task",
        icon: CheckSquare,
        iconClass: t.status === "completed" ? "text-[var(--accent-emerald)]" : "text-[var(--accent-cyan)]",
        onSelect: () => go("/tasks"),
      }));
    list.push(...matchedTasks);

    const matchedMembers = members
      .filter((m) => {
        const name = m.profile?.full_name || m.profile?.email || "";
        return !q || name.toLowerCase().includes(q);
      })
      .slice(0, 4)
      .map<PaletteEntry>((m) => ({
        id: `mem-${m.user_id}`,
        group: "Team Members",
        label: m.profile?.full_name || m.profile?.email || "Team Member",
        subtitle: `${m.role} · ${m.profile?.role_title || "Member"}`,
        hint: "Profile",
        icon: Users,
        iconClass: "text-[var(--accent-violet)]",
        onSelect: () => go("/profile"),
      }));
    list.push(...matchedMembers);

    return list;
  }, [query, recentRoutes, pathname, competitions, tasks, members, theme, go, onOpenChange, onOpenAssistant, onOpenShortcuts, onToggleTheme]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length === 0 ? 0 : (prev + 1) % entries.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length === 0 ? 0 : (prev - 1 + entries.length) % entries.length));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = entries[activeIndex];
      if (target) target.onSelect();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onOpenChange(false);
    }
  };

  const groups = Array.from(new Set(entries.map((e) => e.group)));

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center pt-[10vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => onOpenChange(false)}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl glass-panel border border-[var(--border-subtle)] shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Global Command Palette"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--accent)] shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search pages, hackathons, tasks, team members, or actions..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <kbd className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
              {entries.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No matching pages, hackathons, tasks, or team members found.
                </div>
              ) : (
                groups.map((group) => {
                  const groupEntries = entries.filter((e) => e.group === group);
                  return (
                    <div key={group}>
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {group}
                      </p>
                      <div className="space-y-0.5">
                        {groupEntries.map((entry) => {
                          const globalIdx = entries.indexOf(entry);
                          const isSelected = globalIdx === activeIndex;
                          const Icon = entry.icon;
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              onMouseEnter={() => setActiveIndex(globalIdx)}
                              onClick={entry.onSelect}
                              className={cn(
                                "flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
                                isSelected
                                  ? "bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-border)]"
                                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] border border-transparent"
                              )}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <Icon className={cn("h-3.5 w-3.5 shrink-0", entry.iconClass || "text-[var(--text-muted)]")} />
                                <span className="truncate font-medium text-[var(--text-primary)]">
                                  {entry.label}
                                </span>
                                {entry.subtitle && (
                                  <span className="hidden sm:inline truncate text-[11px] text-[var(--text-muted)]">
                                    {entry.subtitle}
                                  </span>
                                )}
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0 ml-2">
                                {entry.hint && (
                                  <kbd className="rounded border border-[var(--border-subtle)] bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                    {entry.hint}
                                  </kbd>
                                )}
                                {isSelected && <ArrowRight className="h-3 w-3 text-[var(--accent)]" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-black/25 px-4 py-2 text-[10px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Select</span>
                <span>? Shortcuts</span>
              </div>
              <span className="font-mono">{activeWorkspace?.name || "ORBYTE"}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
