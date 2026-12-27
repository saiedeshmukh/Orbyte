"use client";

import * as React from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/shared/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

export function MotionPage({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.28, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? false : "hidden"}
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: reduceMotion ? 0 : 0.06,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MotionItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: reduceMotion ? 0 : 14, scale: reduceMotion ? 1 : 0.985 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: reduceMotion ? 0 : 0.34, ease: EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({ value }: { value: number }) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = React.useState(0);
  const displayRef = React.useRef(0);

  React.useEffect(() => {
    if (reduceMotion) return;
    const controls = animate(displayRef.current, value, {
      duration: 0.55,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        displayRef.current = Math.round(latest);
        setDisplay(displayRef.current);
      },
    });
    return () => controls.stop();
  }, [value, reduceMotion]);

  return <span>{reduceMotion ? value : display}</span>;
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("rounded-lg skeleton-shimmer", className)} />;
}

export function SkeletonDashboard() {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label="Loading your dashboard">
      <span className="sr-only">Loading your dashboard…</span>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
          >
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-7 w-14" />
            <SkeletonBlock className="h-2.5 w-32" />
          </div>
        ))}
      </div>
      <SkeletonBlock className="h-56 rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonBlock className="h-64 rounded-xl" />
        <SkeletonBlock className="h-64 rounded-xl" />
      </div>
    </div>
  );
}
