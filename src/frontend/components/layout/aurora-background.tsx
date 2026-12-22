"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

/**
 * Authentic Northern Lights / Aurora Borealis background:
 * - 85-90% pure Deep Space Black (#050608) negative space
 * - 10-15% narrow, curved vertical-curtain aurora ribbons that fade naturally into black
 * - Subtle route-based placement variation across pages
 */
export function AuroraBackground() {
  const pathname = usePathname() || "/";

  // Subtly vary ribbon placement per section so pages don't look identical
  const isCommandCenter = pathname.startsWith("/command-center");
  const isCompetitions = pathname.startsWith("/competitions");
  const isTasks = pathname.startsWith("/tasks");
  const isCalendar = pathname.startsWith("/calendar");
  const isIntegrations = pathname.startsWith("/integrations");
  const isProfile = pathname.startsWith("/profile");
  const isAuth = pathname.startsWith("/login") || pathname.startsWith("/signup");

  const primaryPos = isCommandCenter
    ? "top-[-8%] left-[22%] w-[56%]"
    : isCompetitions
      ? "top-[-5%] right-[14%] w-[58%]"
      : isTasks
        ? "top-[-6%] left-[18%] w-[58%]"
        : isCalendar
          ? "top-[-7%] right-[18%] w-[54%]"
          : isIntegrations
            ? "top-[-8%] right-[8%] w-[62%]"
            : isProfile
              ? "top-[-6%] left-[26%] w-[50%]"
              : isAuth
                ? "top-[-4%] left-[14%] w-[72%]"
                : "top-[-7%] left-[8%] w-[64%]";

  const secondaryPos = isCommandCenter
    ? "top-[5%] left-[6%] w-[42%]"
    : isCompetitions
      ? "top-[7%] left-[10%] w-[44%]"
      : isTasks
        ? "top-[6%] right-[6%] w-[44%]"
        : isCalendar
          ? "top-[8%] left-[8%] w-[42%]"
          : isIntegrations
            ? "top-[10%] left-[6%] w-[46%]"
            : isProfile
              ? "top-[6%] right-[12%] w-[40%]"
              : "top-[4%] right-[10%] w-[48%]";

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--bg-canvas)]"
      aria-hidden="true"
    >
      {/* Primary narrow curved aurora curtain (Emerald -> Teal -> Cyan) */}
      <div
        className={`aurora-ribbon-a absolute ${primaryPos} h-[220px] sm:h-[260px] blur-[38px] mix-blend-screen`}
        style={{
          background:
            "linear-gradient(100deg, transparent 0%, rgba(57,255,156,0.22) 22%, rgba(33,212,197,0.28) 48%, rgba(80,221,245,0.18) 72%, rgba(150,112,255,0.10) 86%, transparent 100%)",
          maskImage:
            "radial-gradient(ellipse 80% 55% at 50% 45%, #000 15%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 55% at 50% 45%, #000 15%, transparent 75%)",
        }}
      />

      {/* Vertical light-curtain striations inside the primary arc */}
      <div
        className={`aurora-ribbon-a absolute ${primaryPos} h-[210px] blur-[22px] opacity-60 mix-blend-screen`}
        style={{
          backgroundImage:
            "repeating-linear-gradient(95deg, transparent 0px, transparent 18px, rgba(57,255,156,0.18) 24px, rgba(33,212,197,0.14) 30px, transparent 42px)",
          maskImage:
            "radial-gradient(ellipse 70% 50% at 48% 40%, #000 5%, transparent 70%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 70% 50% at 48% 40%, #000 5%, transparent 70%)",
        }}
      />

      {/* Secondary thinner cyan-violet fold */}
      <div
        className={`aurora-ribbon-b absolute ${secondaryPos} h-[170px] sm:h-[200px] blur-[44px] mix-blend-screen`}
        style={{
          background:
            "linear-gradient(125deg, transparent 5%, rgba(80,221,245,0.18) 35%, rgba(150,112,255,0.16) 62%, rgba(57,255,156,0.12) 80%, transparent 100%)",
          maskImage:
            "radial-gradient(ellipse 75% 50% at 52% 50%, #000 10%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 75% 50% at 52% 50%, #000 10%, transparent 75%)",
        }}
      />
    </div>
  );
}
