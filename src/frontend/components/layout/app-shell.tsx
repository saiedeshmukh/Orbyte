"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import {
  LayoutDashboard,
  Trophy,
  CheckSquare,
  CalendarDays,
  Bell,
  LogOut,
  Menu,
  X,
  CheckCheck,
  Sparkles,
  Sun,
  Moon,
  Search,
  Blocks,
  Crosshair,
  Keyboard,
  Settings,
} from "lucide-react";
import { cn, formatDateTime, getInitials } from "@/shared/lib/utils";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { AIAssistantDrawer } from "@/components/assistant/ai-assistant-drawer";
import { CommandPalette } from "@/components/layout/command-palette";
import { ShortcutsModal } from "@/components/layout/shortcuts-modal";
import { AuroraBackground } from "@/components/layout/aurora-background";
import { OrbyteLogo } from "@/components/ui/orbyte-logo";
import { Button } from "@/components/ui/button";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/command-center", label: "Command Center", icon: Crosshair },
  { href: "/competitions", label: "Competitions", icon: Trophy },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/integrations", label: "Integrations", icon: Blocks },
];

function subscribeToTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("orbyte-theme-change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("orbyte-theme-change", onChange);
  };
}

function getThemeSnapshot(): "dark" | "light" {
  return window.localStorage.getItem("orbyte_theme") === "light" ? "light" : "dark";
}

function getServerThemeSnapshot(): "dark" | "light" {
  return "dark";
}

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
  const [profileMenuOpen, setProfileMenuOpen] = React.useState(false);
  const [assistantOpen, setAssistantOpen] = React.useState(false);
  const [cmdOpen, setCmdOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const theme = React.useSyncExternalStore(
    subscribeToTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );

  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  React.useEffect(() => {
    let gPending = false;
    let gTimer: ReturnType<typeof setTimeout> | null = null;

    const clearGPending = () => {
      gPending = false;
      if (gTimer) {
        clearTimeout(gTimer);
        gTimer = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        setCmdOpen(false);
        setShortcutsOpen(false);
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setAssistantOpen(false);
        setMobileOpen(false);
        clearGPending();
        return;
      }

      if (isEditing || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        clearGPending();
        return;
      }

      const key = e.key.toLowerCase();
      if (gPending) {
        clearGPending();
        const routeMap: Record<string, string> = {
          d: "/",
          h: "/command-center",
          p: "/competitions",
          t: "/tasks",
          c: "/calendar",
          i: "/integrations",
        };
        if (routeMap[key]) {
          e.preventDefault();
          router.push(routeMap[key]);
        }
        return;
      }

      if (key === "g") {
        gPending = true;
        gTimer = setTimeout(clearGPending, 900);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearGPending();
    };
  }, [router]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    window.localStorage.setItem("orbyte_theme", next);
    document.documentElement.setAttribute("data-theme", next);
    window.dispatchEvent(new Event("orbyte-theme-change"));
  };

  const handleSignOut = async () => {
    clearWorkspace();
    await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    router.push("/login");
    router.refresh();
  };

  if (loading) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[var(--bg-canvas)] orbyte-ambient-bg flex items-center justify-center relative">
          <AuroraBackground />
          <div className="relative z-10 flex flex-col items-center gap-3">
            <OrbyteLogo size="lg" showWordmark={false} animateIntro />
            <p className="text-xs font-medium text-[var(--text-muted)] tracking-wide">
              Entering ORBYTE...
            </p>
          </div>
        </div>
      </MotionConfig>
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

  const roleLabel =
    activeWorkspace?.type === "team"
      ? myRole === "admin"
        ? "Team Admin"
        : "Team Member"
      : "Personal";

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-[var(--bg-canvas)] orbyte-ambient-bg text-[var(--text-primary)] relative flex flex-col">
      <AuroraBackground />

      {/* Floating Translucent Top Navigation */}
      <div className="sticky top-0 z-40 px-4 pt-3 sm:px-6">
        <header className="mx-auto max-w-6xl glass-panel rounded-2xl px-3.5 py-2 flex items-center justify-between gap-3 shadow-lg">
          {/* Left: Brand + Workspace Pill */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <Link href="/" className="shrink-0">
              <OrbyteLogo size="sm" />
            </Link>

            <span className="hidden sm:inline-block h-4 w-px bg-[var(--border-subtle)]" />

            <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1 text-[11px] min-w-0">
              <span className="font-medium text-[var(--text-primary)] truncate max-w-[130px]">
                {activeWorkspace?.name || profile?.full_name || user.email}
              </span>
              <span className="text-[10px] text-[var(--text-muted)] shrink-0">• {roleLabel}</span>
            </div>
          </div>

          {/* Center: Floating Nav Links (Desktop) */}
          <nav className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "text-[var(--text-primary)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="floating-nav-pill"
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)]"
                    />
                  )}
                  <Icon
                    className={cn(
                      "relative z-10 h-3.5 w-3.5",
                      active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                    )}
                  />
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right: Search, Assistant, Notifications, Theme, Profile */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden md:flex items-center gap-1.5 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              title="Quick Search (Ctrl+K)"
              aria-label="Quick search"
            >
              <Search className="h-3 w-3" />
              <kbd className="font-mono text-[10px]">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Keyboard Shortcuts (?)"
              aria-label="Keyboard Shortcuts"
              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Keyboard className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "Light theme" : "Dark theme"}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setNotifOpen((v) => !v);
                }}
                className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
                aria-haspopup="true"
                aria-expanded={notifOpen}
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
                  <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl glass-panel shadow-2xl animate-page-enter">
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Notifications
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

            {/* Profile & Settings Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setProfileMenuOpen((v) => !v);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11px] font-semibold text-[var(--accent)] hover:opacity-90 transition-opacity cursor-pointer"
                title={profile?.full_name || user.email}
                aria-label="Account and workspace menu"
                aria-haspopup="true"
                aria-expanded={profileMenuOpen}
              >
                {getInitials(profile?.full_name, user.email)}
              </button>

              {profileMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setProfileMenuOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-56 rounded-xl glass-panel shadow-2xl p-1.5 animate-page-enter text-xs">
                    <div className="px-2.5 py-2 border-b border-[var(--border-subtle)] mb-1">
                      <p className="font-semibold text-[var(--text-primary)] truncate">
                        {profile?.full_name || user.email?.split("@")[0]}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)] truncate">{user.email}</p>
                    </div>
                    <Link
                      href="/profile"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Settings & Workspace
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              className="fixed inset-y-0 left-0 z-50 w-64 glass-panel border-r border-[var(--border-subtle)] flex flex-col p-3 lg:hidden"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                <span className="text-xs font-semibold tracking-[0.16em] text-[var(--text-primary)]">
                  ORBYTE
                </span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label="Close navigation"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 py-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium",
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent-border)]"
                          : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                })}
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </Link>
              </nav>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Spacious Centered Main Workspace */}
      <main
        key={pathname}
        className="relative z-10 flex-1 px-4 py-6 sm:px-6 lg:py-8 max-w-6xl w-full mx-auto animate-page-enter"
      >
        {children}
      </main>

      {/* Floating ORBYTE AI Access Pill */}
      <button
        type="button"
        onClick={() => setAssistantOpen(true)}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full gradient-accent-btn px-4 py-2.5 text-xs font-semibold shadow-2xl transition-transform hover:scale-105 cursor-pointer"
        aria-label="Open ORBYTE AI"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>ORBYTE AI</span>
      </button>

      <AIAssistantDrawer open={assistantOpen} onClose={() => setAssistantOpen(false)} />
      <CommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        onOpenAssistant={() => setAssistantOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onToggleTheme={toggleTheme}
        theme={theme}
      />
      <ShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
    </MotionConfig>
  );
}
