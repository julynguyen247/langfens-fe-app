import { scaledPercentToIeltsBand } from "@/lib/attemptDisplay";
import type { AnalyticsSummary, UserStats } from "./types";

// ====================================
// UTILITY FUNCTIONS
// ====================================
export function formatXpSource(source: string): string {
  const sourceMap: Record<string, string> = {
    DailyLogin: "Daily Login",
    TestCompleted: "Completed Practice Test",
    CardReviewed: "Card Reviewed",
    LessonCompleted: "Lesson Completed",
    AchievementUnlocked: "Achievement Unlocked",
    StreakBonus: "Streak Bonus",
    DAILY_LOGIN: "Daily Login",
    TEST_COMPLETED: "Completed Practice Test",
    CARD_REVIEWED: "Card Reviewed",
    LESSON_COMPLETED: "Lesson Completed",
    ACHIEVEMENT_UNLOCKED: "Achievement Unlocked",
    STREAK_BONUS: "Streak Bonus",
    DAILY_CHECKIN: "Daily Check-in",
  };
  if (sourceMap[source]) return sourceMap[source];
  const spaced = source.replace(/([a-z])([A-Z])/g, "$1 $2");
  return spaced
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
function finiteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function normaliseUserStats(value: unknown): UserStats {
  const stats = value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};

  return {
    userId: typeof stats.userId === "string" ? stats.userId : "",
    totalXp: finiteNumber(stats.totalXp),
    level: finiteNumber(stats.level, 1),
    xpForNextLevel: Math.max(1, finiteNumber(stats.xpForNextLevel, 1000)),
    currentStreak: finiteNumber(stats.currentStreak),
    longestStreak: finiteNumber(stats.longestStreak),
    totalTestsCompleted: finiteNumber(stats.totalTestsCompleted),
    totalCardsReviewed: finiteNumber(stats.totalCardsReviewed),
    totalLessonsCompleted: finiteNumber(stats.totalLessonsCompleted),
    recentAchievements: Array.isArray(stats.recentAchievements)
      ? stats.recentAchievements
      : [],
  };
}

export function normaliseAnalyticsSummary(value: unknown): AnalyticsSummary {
  if (!value || typeof value !== "object") return {};
  const summary = value as Record<string, unknown>;
  const rawSkills = summary.skillScores;
  const skills = rawSkills && typeof rawSkills === "object"
    ? (rawSkills as Record<string, unknown>)
    : {};

  const directBand = finiteNumber(summary.averageBandScore);
  const avgPct = finiteNumber(summary.avgScore);
  const averageBandScore =
    directBand > 0
      ? directBand
      : avgPct > 0
        ? scaledPercentToIeltsBand(avgPct)
        : 0;

  return {
    averageBandScore,
    skillScores: {
      reading: finiteNumber(skills.reading),
      listening: finiteNumber(skills.listening),
      writing: finiteNumber(skills.writing),
      speaking: finiteNumber(skills.speaking),
    },
  };
}

export function normalisePredictedBand(res: unknown): AnalyticsSummary | null {
  if (!res || typeof res !== "object") return null;
  const outer = res as Record<string, unknown>;
  const top =
    outer.data && typeof outer.data === "object"
      ? (outer.data as Record<string, unknown>)
      : outer;
  const raw =
    top.isSuccess === true && top.data && typeof top.data === "object"
      ? (top.data as Record<string, unknown>)
      : top.data && typeof top.data === "object"
        ? (top.data as Record<string, unknown>)
        : top;

  const overall = finiteNumber(raw.overallBand);
  const reading = finiteNumber(raw.readingBand);
  const listening = finiteNumber(raw.listeningBand);
  const writing = finiteNumber(raw.writingBand);
  const speaking = finiteNumber(raw.speakingBand);

  if (!overall && !reading && !listening && !writing && !speaking) return null;

  return {
    averageBandScore: overall,
    skillScores: {
      reading,
      listening,
      writing,
      speaking,
    },
  };
}
