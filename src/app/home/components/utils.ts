import type { Attempt, Skill } from "../types";

function fallbackId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    Math.random().toString(36).slice(2, 10)
  );
}

function normaliseHomeSkill(raw: unknown, title?: unknown): Skill {
  const s = String(raw ?? "").toUpperCase().trim();
  if (s.startsWith("LIST")) return "Listening";
  if (s.startsWith("WRIT")) return "Writing";
  if (s.startsWith("SPEAK")) return "Speaking";
  if (s.startsWith("READ")) return "Reading";
  const t = String(title ?? "").toLowerCase();
  if (t.includes("listening")) return "Listening";
  return "Reading";
}

export function mapWritingHistoryToAttempt(item: any): Attempt {
  const band =
    typeof item.overallBand === "number" &&
    Number.isFinite(item.overallBand) &&
    item.overallBand > 0
      ? item.overallBand
      : undefined;

  return {
    id: String(item.submissionId ?? item.id ?? fallbackId()),
    title: String(item.title ?? "Writing Test"),
    skill: "Writing",
    dateISO: String(item.submittedAt ?? new Date().toISOString()),
    score: band,
    band,
    scoreUnit: band !== undefined ? "band" : undefined,
    durationMin: Math.max(
      1,
      Math.round(Number(item.timeSpentSeconds ?? 0) / 60)
    ),
  };
}

export function mapSpeakingHistoryToAttempt(item: any): Attempt {
  const band =
    typeof item.overallBand === "number" &&
    Number.isFinite(item.overallBand) &&
    item.overallBand > 0
      ? item.overallBand
      : undefined;

  return {
    id: String(item.submissionId ?? item.id ?? fallbackId()),
    title: String(item.title ?? item.taskName ?? "Speaking Test"),
    skill: "Speaking",
    dateISO: String(item.submittedAt ?? new Date().toISOString()),
    score: band,
    band,
    scoreUnit: band !== undefined ? "band" : undefined,
    durationMin: Math.max(
      1,
      Math.round(Number(item.timeSpentSeconds ?? 0) / 60)
    ),
  };
}

export function normalizeAttemptItem(item: any): Attempt {
  const title = item.title ?? item.examTitle ?? "Practice Test";
  const rawScore = item.scorePct ?? item.score ?? item.correctPercent;
  const score =
    typeof rawScore === "number" && Number.isFinite(rawScore)
      ? Math.round(rawScore)
      : undefined;

  return {
    id: String(item.attemptId ?? item.id ?? fallbackId()),
    title: String(title),
    skill: normaliseHomeSkill(item.skill ?? item.category, title),
    dateISO: String(
      item.submittedAt ??
        item.finishedAt ??
        item.startedAt ??
        new Date().toISOString()
    ),
    score,
    scoreUnit: score !== undefined ? "percent" : undefined,
    durationMin:
      item.durationMin ?? Math.round(Number(item.timeUsedSec ?? 0) / 60),
  };
}
