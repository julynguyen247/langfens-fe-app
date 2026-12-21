// Shared utilities for attempt history and analytics.
// CEFR + band descriptor mappings, date formatting, skill styling.

export type SkillKey = "reading" | "listening" | "writing" | "speaking";
export type AttemptSkillKey = SkillKey | "placement";

export const SKILL_LABEL: Record<SkillKey, string> = {
  reading: "Reading",
  listening: "Listening",
  writing: "Writing",
  speaking: "Speaking",
};

export const ATTEMPT_SKILL_LABEL: Record<AttemptSkillKey, string> = {
  ...SKILL_LABEL,
  placement: "Placement",
};

// Maps a normalised skill string back to its long form so we can read
// `item.skill === "LISTENING"` etc.
export function normaliseSkill(raw: string | undefined | null): SkillKey | null {
  if (!raw) return null;
  const s = String(raw).toUpperCase().trim();
  if (s.startsWith("READ")) return "reading";
  if (s.startsWith("LIST")) return "listening";
  if (s.startsWith("WRIT")) return "writing";
  if (s.startsWith("SPEAK")) return "speaking";
  return null;
}

// Convert a 0–100 percentage score to an official Academic IELTS 40-question band
// matching backend IeltsBandConverter.FromScaledPercent.
export function scaledPercentToIeltsBand(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  const clamped = Math.max(0, Math.min(100, pct));
  const raw40 = Math.round((clamped / 100) * 40);
  if (raw40 >= 39) return 9.0;
  if (raw40 >= 37) return 8.5;
  if (raw40 >= 35) return 8.0;
  if (raw40 >= 33) return 7.5;
  if (raw40 >= 30) return 7.0;
  if (raw40 >= 27) return 6.5;
  if (raw40 >= 23) return 6.0;
  if (raw40 >= 19) return 5.5;
  if (raw40 >= 15) return 5.0;
  if (raw40 >= 13) return 4.5;
  if (raw40 >= 10) return 4.0;
  if (raw40 >= 8) return 3.5;
  if (raw40 >= 6) return 3.0;
  if (raw40 >= 4) return 2.5;
  if (raw40 >= 2) return 2.0;
  if (raw40 >= 1) return 1.0;
  return 0.0;
}

// CEFR mapping (IELTS → CEFR) — matches backend PlacementLevelMapper thresholds.
export function cefrForBand(band: number | null | undefined): string {
  if (band == null || Number.isNaN(band)) return "—";
  const b = Math.round(band * 2) / 2;
  if (b < 1.0) return "—";
  if (b >= 8.5) return "C2";
  if (b >= 7.0) return "C1";
  if (b >= 5.5) return "B2";
  if (b >= 4.0) return "B1";
  if (b >= 3.0) return "A2";
  return "A1";
}

// British Council style band descriptor.
export function bandDescriptor(band: number | null | undefined): string {
  if (band == null || Number.isNaN(band)) return "Pending";
  const b = Math.round(band * 2) / 2;
  if (b >= 9.0) return "Expert user";
  if (b >= 8.0) return "Very good user";
  if (b >= 7.0) return "Good user";
  if (b >= 6.0) return "Competent user";
  if (b >= 5.0) return "Modest user";
  if (b >= 4.0) return "Limited user";
  if (b >= 3.0) return "Extremely limited user";
  if (b >= 2.0) return "Intermittent user";
  if (b >= 1.0) return "Non-user";
  return "Did not attempt";
}

// Render a band number as a 1-decimal IELTS string (e.g. "6.0", "7.5"). `null/NaN` → "—".
export function formatBand(band: number | null | undefined): string {
  if (band == null || Number.isNaN(band)) return "—";
  const b = Math.round(band * 2) / 2;
  return b.toFixed(1);
}

// IELTS date format: "14 March 2026"
export function formatAttemptDate(input: string | undefined | null): string {
  if (!input) return "—";
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  const day = d.getDate();
  const month = d.toLocaleString("en-US", { month: "long" });
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

// Relative time. Returns "today", "yesterday", "N days ago", "N weeks ago",
// "N months ago", or "in N days" for future dates (defensive only).
export function relativeTime(input: string | undefined | null): string {
  if (!input) return "";
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "";
  const now = Date.now();
  const diffMs = d.getTime() - now;
  const absMs = Math.abs(diffMs);
  const day = 24 * 60 * 60 * 1000;
  const days = Math.round(absMs / day);
  if (days <= 0) return "today";
  if (days === 1) return diffMs > 0 ? "in 1 day" : "yesterday";
  if (days < 7) return diffMs > 0 ? `in ${days} days` : `${days} days ago`;
  const weeks = Math.round(days / 7);
  if (weeks < 5) return diffMs > 0 ? `in ${weeks} weeks` : `${weeks} weeks ago`;
  const months = Math.round(days / 30);
  if (months < 12) return diffMs > 0 ? `in ${months} months` : `${months} months ago`;
  const years = Math.round(days / 365);
  return diffMs > 0 ? `in ${years} years` : `${years} years ago`;
}

// Format seconds as "12m 04s". Defensive on undefined/NaN.
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || Number.isNaN(seconds)) return "";
  const s = Math.max(0, Math.round(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return `${hours}h ${minutes.toString().padStart(2, "0")}m`;
  }
  return `${minutes}m ${secs.toString().padStart(2, "0")}s`;
}

const EXAM_TYPE_LABELS: Record<string, string> = {
  WRITING_TASK1: "Writing Task 1",
  WRITING_TASK_1: "Writing Task 1",
  WRITING_TASK2: "Writing Task 2",
  WRITING_TASK_2: "Writing Task 2",
  SPEAKING_PART1: "Speaking Part 1",
  SPEAKING_PART_1: "Speaking Part 1",
  SPEAKING_PART2: "Speaking Part 2",
  SPEAKING_PART_2: "Speaking Part 2",
  SPEAKING_PART3: "Speaking Part 3",
  SPEAKING_PART_3: "Speaking Part 3",
};

function toTitleCase(raw: string): string {
  return raw
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

// Extract a human-readable exam-type label from various backend shapes.
export function examTypeLabel(input: unknown, skill?: AttemptSkillKey): string {
  if (input == null) return "";
  const raw =
    typeof input === "number"
      ? Number.isFinite(input)
        ? String(input)
        : ""
      : String(input).trim();
  if (!raw) return "";
  if (skill === "placement" && raw.toUpperCase() === "PLACEMENT") return "";

  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    if (skill === "writing") {
      if (n === 1) return "Writing Task 1";
      if (n === 2) return "Writing Task 2";
      return "";
    }
    if (skill === "speaking") {
      if (n === 1) return "Speaking Part 1";
      if (n === 2) return "Speaking Part 2";
      if (n === 3) return "Speaking Part 3";
      return "";
    }
    return "";
  }

  const enumKey = raw.toUpperCase().replace(/[\s-]+/g, "_");
  if (EXAM_TYPE_LABELS[enumKey]) return EXAM_TYPE_LABELS[enumKey];

  const s = raw.toLowerCase();
  if (s === "gt" || s.includes("general")) return "General Training";
  if (s === "ac" || s.includes("academic")) return "Academic";

  return toTitleCase(raw);
}

export function normaliseStatus(raw: string | undefined | null): {
  key: "graded" | "submitted" | "in_progress" | "expired" | "unknown";
  label: string;
} {
  if (!raw) return { key: "unknown", label: "Unknown" };
  const s = String(raw).toUpperCase().trim();
  if (s === "GRADED" || s === "COMPLETED") return { key: "graded", label: "Graded" };
  if (s === "SUBMITTED" || s === "PENDING") return { key: "submitted", label: "Submitted" };
  if (s === "IN_PROGRESS" || s === "STARTED" || s === "DOING") {
    return { key: "in_progress", label: "In progress" };
  }
  if (s === "EXPIRED") return { key: "expired", label: "Expired" };
  return { key: "unknown", label: toTitleCase(s) || "Unknown" };
}

// Read an attempt row and return the best-known band, regardless of which
// skill it covers.
export function effectiveBand(item: AttemptRecord): number | null {
  const candidates = [
    item.placementBand,
    item.bandScore,
    item.overallBand,
    item.writingBand,
    item.speakingBand,
  ];
  for (const v of candidates) {
    if (typeof v === "number" && !Number.isNaN(v)) return v;
  }
  return null;
}

// Generate a smooth bezier path through the supplied points (cubic). Used by
// the line chart in `ScoreTrendChart.tsx`. Caller controls coordinates.
export function smoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  const parts: string[] = [`M ${points[0].x} ${points[0].y}`];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const tension = 0.18;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    parts.push(`C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`);
  }
  return parts.join(" ");
}

// Compact shape used throughout the redesigned page.
export interface AttemptRecord {
  id: string;
  skill: AttemptSkillKey;
  examTitle: string;
  status: string;
  bandScore?: number | null;
  placementBand?: number | null;
  placementLevel?: string | null;
  overallBand?: number | null;
  writingBand?: number | null;
  speakingBand?: number | null;
  correctCount?: number | null;
  totalQuestions?: number | null;
  finishedAt?: string | null;
  startedAt?: string | null;
  examType?: string | number | null;
  level?: string | null;
  timeSpentSeconds?: number | null;
}
