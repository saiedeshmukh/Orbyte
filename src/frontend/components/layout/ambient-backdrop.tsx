"use client";

import * as React from "react";
import { motion } from "framer-motion";

/**
 * Subtle layered atmospheric backdrop using strictly ORBYTE's existing
 * obsidian, dark-plum, and violet/lavender colour tokens with angular facets.
 */
export function AmbientBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Subtle architectural grid */}
      <div className="absolute inset-0 orbyte-grid-pattern opacity-40" />

      {/* Soft blurred violet/plum light orbs */}
      <motion.div
        animate={{ y: [0, -16, 0], x: [0, 10, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -top-32 left-1/4 h-[420px] w-[420px] rounded-full bg-[var(--accent)]/10 blur-[120px]"
      />
      <motion.div
        animate={{ y: [0, 18, 0], x: [0, -12, 0] }}
        transition={{ duration: 24, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-1/3 -right-24 h-[380px] w-[380px] rounded-full bg-[var(--accent)]/8 blur-[130px]"
      />

      {/* Angular geometric facet lines & horizon */}
      <svg
        viewBox="0 0 1440 720"
        fill="none"
        className="absolute inset-x-0 top-0 h-[520px] w-full opacity-25"
        preserveAspectRatio="xMidYMin slice"
      >
        <path
          d="M120 0 L520 320 L920 120 L1340 0"
          stroke="var(--border-subtle)"
          strokeWidth="0.9"
        />
        <path
          d="M0 540 L420 440 L980 510 L1440 430 L1440 720 L0 720 Z"
          fill="url(#orbyte-angular-grad)"
        />
        <defs>
          <linearGradient id="orbyte-angular-grad" x1="720" y1="430" x2="720" y2="720" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.06" />
            <stop offset="100%" stopColor="var(--bg-canvas)" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
