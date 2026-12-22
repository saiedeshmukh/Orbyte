"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/shared/lib/utils";

interface OrbyteLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  animateIntro?: boolean;
  className?: string;
}

export function OrbyteLogo({
  size = "sm",
  showWordmark = true,
  animateIntro = false,
  className,
}: OrbyteLogoProps) {
  const dim =
    size === "lg" ? "h-14 w-14 rounded-2xl" : size === "md" ? "h-10 w-10 rounded-xl" : "h-8 w-8 rounded-lg";

  return (
    <div className={cn("inline-flex items-center gap-2.5 group select-none", className)}>
      <motion.div
        initial={animateIntro ? { opacity: 0, scale: 0.92 } : false}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          "relative overflow-hidden border border-[var(--accent-border)] bg-[var(--bg-surface)] shadow-md transition-all duration-200 group-hover:border-[#39ff9c] group-hover:shadow-[0_0_18px_-4px_rgba(57,255,156,0.45)]",
          dim
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/orbyte-logo.png"
          alt="ORBYTE"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
        {animateIntro && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-[#39ff9c]/45 to-transparent orbyte-logo-sweep"
          />
        )}
      </motion.div>

      {showWordmark && (
        <motion.span
          initial={animateIntro ? { opacity: 0, x: -6 } : false}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: animateIntro ? 0.12 : 0, ease: [0.16, 1, 0.3, 1] }}
          className={cn(
            "font-display font-semibold tracking-[0.16em] text-[var(--text-primary)]",
            size === "lg" ? "text-base" : "text-xs"
          )}
        >
          ORBYTE
        </motion.span>
      )}
    </div>
  );
}
