import * as React from "react";
import { cn } from "@/shared/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "outline" | "accent";
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 tracking-[0.01em] whitespace-nowrap",
        variant === "default" &&
          "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
        variant === "outline" &&
          "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)]",
        variant === "accent" &&
          "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]",
        className
      )}
      {...props}
    />
  );
}
