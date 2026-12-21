"use client";

import * as React from "react";
import type {
  NotificationItem,
  Profile,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from "@/types/database";

interface WorkspaceContextValue {
  loading: boolean;
  configError: string | null;
  user: Profile | null;
  profile: Profile | null;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  members: (WorkspaceMember & { profile: Profile })[];
  myRole: WorkspaceRole | null;
  notifications: NotificationItem[];
  unreadCount: number;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = React.useState(true);
  const [configError, setConfigError] = React.useState<string | null>(null);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [workspaces, setWorkspaces] = React.useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = React.useState<Workspace | null>(null);
  const [members, setMembers] = React.useState<(WorkspaceMember & { profile: Profile })[]>([]);
  const [myRole, setMyRole] = React.useState<WorkspaceRole | null>(null);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);

  const inFlightRef = React.useRef<Promise<void> | null>(null);

  const loadWorkspace = React.useCallback(async () => {
    if (inFlightRef.current) {
      return inFlightRef.current;
    }

    const promise = (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) {
          setConfigError(data.error ?? "Failed to connect to database");
          return;
        }
        setConfigError(null);
        setProfile(data.user ?? null);
        setWorkspaces(data.workspaces ?? []);
        setActiveWorkspace(data.activeWorkspace ?? null);
        setMembers(data.members ?? []);
        setMyRole(data.myRole ?? null);
        setNotifications(data.notifications ?? []);

        if (data.activeWorkspace?.id && typeof window !== "undefined") {
          window.localStorage.setItem("orbyte_last_workspace", data.activeWorkspace.id);
        }
      } catch (err) {
        setConfigError(err instanceof Error ? err.message : "Failed to initialize workspace");
      } finally {
        setLoading(false);
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = promise;
    return promise;
  }, []);

  React.useEffect(() => {
    loadWorkspace();
    const interval = setInterval(loadWorkspace, 20000);
    return () => clearInterval(interval);
  }, [loadWorkspace]);

  const switchWorkspace = React.useCallback(
    async (workspaceId: string) => {
      if (workspaceId === activeWorkspace?.id) return;
      await fetch("/api/workspaces/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId }),
      });
      await loadWorkspace();
    },
    [activeWorkspace?.id, loadWorkspace]
  );

  const markAllNotificationsRead = React.useCallback(async () => {
    if (!activeWorkspace?.id) return;
    await fetch("/api/notifications/mark-read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId: activeWorkspace.id }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, [activeWorkspace?.id]);

  const unreadCount = React.useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        loading,
        configError,
        user: profile,
        profile,
        workspaces,
        activeWorkspace,
        members,
        myRole,
        notifications,
        unreadCount,
        switchWorkspace,
        refreshWorkspace: loadWorkspace,
        markAllNotificationsRead,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = React.useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within WorkspaceProvider");
  }
  return ctx;
}
