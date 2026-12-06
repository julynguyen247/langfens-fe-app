import type { Attempt, Skill } from "../types";

function fallbackId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    Math.random().toString(36).slice(2, 10)
  );
}

export function parseExplicitSkill(raw: unknown): Skill | null {
  const s = String(raw ?? "").toUpperCase().trim();
  if (!s) return null;
  if (s.includes("PLACE")) return "Placement";
  if (s.includes("LIST")) return "Listening";
  if (s.includes("WRIT")) return "Writing";
  if (s.includes("SPEAK")) return "Speaking";
  if (s.includes("READ")) return "Reading";
  return null;
}

function normaliseHomeSkill(
  raw: unknown,
  title?: unknown,
  fallbackSkill?: Skill | null
): Skill {
  const explicit = parseExplicitSkill(raw);
  if (explicit) return explicit;
  if (fallbackSkill) return fallbackSkill;
  const t = String(title ?? "").toLowerCase();
  if (t.includes("placement")) return "Placement";
  if (t.includes("listening")) return "Listening";
  if (t.includes("writing")) return "Writing";
  if (t.includes("speaking")) return "Speaking";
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

export function normalizeAttemptItem(
  item: any,
  examSkillById?: Record<string, Skill>
): Attempt {
  const title = item.title ?? item.examTitle ?? "Practice Test";
  const examId = item.examId ? String(item.examId) : undefined;
  const rawScore = item.scorePct ?? item.score ?? item.correctPercent;
  const score =
    typeof rawScore === "number" && Number.isFinite(rawScore)
      ? Math.round(rawScore)
      : undefined;
  const rawSkill = item.skill ?? item.category ?? item.examCategory ?? item.examSkill;
  const placementBand =
    typeof item.placementBand === "number" && Number.isFinite(item.placementBand)
      ? item.placementBand
      : undefined;
  const explicitSkill =
    parseExplicitSkill(rawSkill) ?? (placementBand !== undefined ? "Placement" : null);
  const resolvedSkill = normaliseHomeSkill(
    rawSkill,
    title,
    examId ? examSkillById?.[examId] : undefined
  );
  const finalSkill = explicitSkill ?? resolvedSkill;
  const usePlacementBand = finalSkill === "Placement" && placementBand !== undefined;

  return {
    id: String(item.attemptId ?? item.id ?? fallbackId()),
    examId,
    hasExplicitSkill: explicitSkill !== null,
    title: String(title),
    skill: finalSkill,
    dateISO: String(
      item.submittedAt ??
        item.finishedAt ??
        item.startedAt ??
        new Date().toISOString()
    ),
    score: usePlacementBand ? placementBand : score,
    band: usePlacementBand ? placementBand : undefined,
    scoreUnit: usePlacementBand
      ? "band"
      : score !== undefined
        ? "percent"
        : undefined,
    durationMin:
      item.durationMin ?? Math.round(Number(item.timeUsedSec ?? 0) / 60),
  };
}
