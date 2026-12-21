import * as React from "react";
import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { AppShell } from "@/components/layout/app-shell";

export default function AppGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <WorkspaceProvider>
      <React.Suspense
        fallback={
          <div className="min-h-screen bg-[#090a0c] flex items-center justify-center text-xs text-zinc-400">
            Loading HACKHUB...
          </div>
        }
      >
        <AppShell>{children}</AppShell>
      </React.Suspense>
    </WorkspaceProvider>
  );
}
