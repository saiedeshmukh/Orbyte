"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Trophy,
  CheckSquare,
  CalendarDays,
  UserCircle,
  Bell,
  LogOut,
  Menu,
  X,
  Orbit,
  CheckCheck,
  Sparkles,
  Users,
  User,
  Sun,
  Moon,
  Search,
  Blocks,
  Settings,
} from "lucide-react";
import { cn, formatDateTime, getInitials } from "@/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { AIAssistantDrawer } from "@/components/assistant/ai-assistant-drawer";
import { CommandPalette } from "@/components/layout/command-palette";
import { Button } from "@/components/ui/button";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/competitions", label: "Competitions", icon: Trophy },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/integrations", label: "Integrations", icon: Blocks },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    loading,
    configError,
    user,
    profile,
    activeWorkspace,
    myRole,
    notifications,
    unreadCount,
    clearWorkspace,
    markAllNotificationsRead,
  } = useWorkspace();

  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [assistantOpen, setAssistantOpen] = React.useState(false);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<"dark" | "light">("dark");

  React.useEffect(() => {
    const saved = window.localStorage.getItem("orbyte_theme") as "dark" | "light" | null;
    const initial = saved === "light" ? "light" : "dark";
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    window.localStorage.setItem("orbyte_theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const handleSignOut = async () => {
    clearWorkspace();
    await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    router.push("/login");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] orbyte-ambient-bg flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-lg"
          >
            <Orbit className="h-5 w-5" />
          </motion.div>
          <p className="text-xs font-medium text-[var(--text-muted)] tracking-wide">
            Initializing ORBYTE Command Center...
          </p>
        </div>
      </div>
    );
  }

  if (configError) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3 text-center">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Database Configuration Required
          </h2>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{configError}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">You are not signed in.</p>
          <Link href="/login">
            <Button size="sm">Go to Sign In</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] orbyte-ambient-bg text-[var(--text-primary)] flex">
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Left Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-56 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-12 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] transition-transform duration-150 group-hover:scale-105">
              <Orbit className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[13px] font-semibold tracking-[0.14em] text-[var(--text-primary)]">
                ORBYTE
              </span>
              <p className="text-[10px] text-[var(--text-muted)] leading-none mt-0.5">
                COMMAND CENTER
              </p>
            </div>
          </Link>
          <button
            type="button"
            className="lg:hidden rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active Account / Workspace Info (no switcher dropdown) */}
        <div className="px-3 pt-4 pb-3 space-y-2">
          <div className="px-1.5">
            <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] font-semibold">
              Account
            </span>
          </div>

          <div className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs border bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]">
            <span className="flex items-center gap-2 min-w-0">
              {activeWorkspace?.type === "personal" ? (
                <User className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
              ) : (
                <Users className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
              )}
              <span className="truncate font-medium">
                {activeWorkspace?.name || profile?.full_name || user.email}
              </span>
            </span>
            <span className="text-[10px] capitalize text-[var(--text-muted)] shrink-0">
              {activeWorkspace?.type === "team"
                ? myRole === "admin"
                  ? "Team Admin"
                  : "Team Member"
                : "Personal"}
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2.5 border-t border-[var(--border-subtle)]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                  active
                    ? "text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]/70 hover:text-[var(--text-primary)]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: "spring", stiffness: 400, damping: 34 }}
                    className="absolute inset-0 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)]"
                  />
                )}
                <Icon
                  className={cn(
                    "relative z-10 h-3.5 w-3.5 shrink-0",
                    active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                  )}
                />
                <span className="relative z-10 truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Settings & User Card */}
        <div className="border-t border-[var(--border-subtle)] p-2.5 space-y-1.5">
          <Link
            href="/profile"
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
              pathname === "/profile"
                ? "bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-border)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]/70 hover:text-[var(--text-primary)]"
            )}
          >
            <Settings className={cn("h-3.5 w-3.5 shrink-0", pathname === "/profile" ? "text-[var(--accent)]" : "text-[var(--text-muted)]")} />
            <span>Settings</span>
          </Link>
          <div className="flex items-center justify-between gap-2 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5">
            <Link href="/profile" className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11px] font-semibold text-[var(--accent)]">
                {getInitials(profile?.full_name, user.email)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                  {profile?.full_name || user.email?.split("@")[0]}
                </p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">
                  {profile?.role_title || "Competitor"}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-sm px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text-primary)]">
                {activeWorkspace?.name}
              </span>
              <span>•</span>
              <span className="capitalize">{activeWorkspace?.type}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden md:flex items-center gap-2 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              title="Command Palette (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick jump...</span>
              <kbd className="ml-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-mono">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs border-[var(--accent-border)] text-[var(--accent)] hover:bg-[var(--accent-soft)]"
              onClick={() => setAssistantOpen(true)}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Assistant</span>
            </Button>

            <Link href="/competitions?new=1">
              <Button size="sm" className="h-8 text-xs">
                + New Competition
              </Button>
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-bold text-[var(--accent-foreground)]">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl animate-page-enter">
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Alerts & Reminders
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          <CheckCheck className="h-3 w-3" />
                          Mark read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-center text-xs text-[var(--text-muted)]">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={cn(
                              "px-3.5 py-2.5 text-xs",
                              !n.is_read && "bg-[var(--accent-soft)]"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[var(--text-primary)]">
                                {n.title}
                              </span>
                              {!n.is_read && (
                                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                              {n.message}
                            </p>
                            <p className="mt-1 text-[10px] text-[var(--text-muted)] opacity-75">
                              {formatDateTime(n.created_at)}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main
          key={pathname}
          className="flex-1 p-5 lg:p-8 max-w-[1360px] w-full mx-auto animate-page-enter"
        >
          {children}
        </main>
      </div>

      <AIAssistantDrawer open={assistantOpen} onClose={() => setAssistantOpen(false)} />
      <CommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        onOpenAssistant={() => setAssistantOpen(true)}
        onToggleTheme={toggleTheme}
        theme={theme}
      />
    </div>
  );
}
