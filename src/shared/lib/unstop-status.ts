/**
 * One place that decides what an Unstop event status means.
 *
 * Statuses reach `unstop_events` from several writers (extension sync,
 * CSV/JSON import, catalog save, manual add, older builds), so the stored
 * value is not always one of interested/registered/ongoing/completed/missed
 * — it can be "Applied", "Shortlisted", "Participated", "In Progress", etc.
 * The dashboard and Unstop page previously filtered on exact lowercase
 * values, so any other spelling silently disappeared from the UI even
 * though the event was stored. Bucket by meaning instead, and never drop
 * an event: an unrecognised status counts as active (it is a synced
 * application until proven finished), so it stays visible.
 */

export type UnstopBucket = "active" | "completed" | "interested";

const COMPLETED = [
  "completed",
  "complete",
  "missed",
  "winner",
  "runner_up",
  "runner up",
  "finalist",
  "rejected",
  "closed",
  "result declared",
  "participated",
  "attended",
  "finished",
  "ended",
];

const INTERESTED = ["interested", "saved", "bookmarked", "watching", "wishlist"];

export function unstopBucket(status: string | null | undefined): UnstopBucket {
  const s = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/[-]+/g, " ");
  if (!s) return "active";
  if (COMPLETED.some((c) => s === c || s.includes(c))) return "completed";
  if (INTERESTED.some((c) => s === c || s.includes(c))) return "interested";
  // registered, ongoing, applied, shortlisted, selected, submitted,
  // in progress, pending, round 2, and anything unknown: still in play.
  return "active";
}

export function isActiveUnstopStatus(status: string | null | undefined): boolean {
  return unstopBucket(status) === "active";
}

export function isCompletedUnstopStatus(status: string | null | undefined): boolean {
  return unstopBucket(status) === "completed";
}
