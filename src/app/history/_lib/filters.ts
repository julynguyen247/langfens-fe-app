import { type TimeRangeKey } from "../_components/FilterBar";
import { effectiveBand, type AttemptRecord } from "@/lib/attemptDisplay";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function ts(item: AttemptRecord): number {
  const raw = item.finishedAt ?? item.startedAt;
  if (!raw) return 0;
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** Calendar-day relative label so yesterday never renders as "today". */
export function relativeAttemptTime(input: string | undefined | null): string {
  if (!input) return "";
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return "today";
  if (diffDays === -1) return "yesterday";
  if (diffDays === 1) return "in 1 day";
  const absDays = Math.abs(diffDays);
  if (absDays < 7) return diffDays > 0 ? `in ${absDays} days` : `${absDays} days ago`;
  const weeks = Math.round(absDays / 7);
  if (weeks < 5) return diffDays > 0 ? `in ${weeks} weeks` : `${weeks} weeks ago`;
  const months = Math.round(absDays / 30);
  if (months < 12) return diffDays > 0 ? `in ${months} months` : `${months} months ago`;
  const years = Math.round(absDays / 365);
  return diffDays > 0 ? `in ${years} years` : `${years} years ago`;
}

export function bandValue(item: AttemptRecord): number {
  return effectiveBand(item) ?? -1;
}

export function timeRangeCutoff(range: TimeRangeKey): number | null {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  if (range === "7d") return now - 7 * day;
  if (range === "30d") return now - 30 * day;
  if (range === "90d") return now - 90 * day;
  return null;
}

export function bandDescriptorShort(band: number): string {
  const b = Math.round(band * 2) / 2;
  if (b >= 7.0) return "On track";
  if (b >= 5.5) return "Building";
  if (b >= 4.0) return "Growing";
  return "Just starting";
}

export function isAcademic(tag: unknown): boolean {
  if (typeof tag !== "string") return false;
  const s = tag.trim().toLowerCase();
  return s.includes("academic") || s === "ac";
}

export function isGeneral(tag: unknown): boolean {
  if (typeof tag !== "string") return false;
  const s = tag.trim().toLowerCase();
  return s.includes("general") || s === "gt";
}
