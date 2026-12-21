"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { getAttempt, startAttempt, getPlacementStatus } from "@/services/attempts";
import { getPublicExams } from "@/services/exams";
import { getWritingHistory } from "@/services/writing";
import { getSpeakingHistory } from "@/services/speaking";
import {
  getAnalyticsSummary,
  getPredictedBand,
  getRecentAnalyticsActivity,
} from "@/services/analytics";
import {
  getGamificationStats,
  getLeaderboard,
  getAchievements,
  getProgressRing,
} from "@/services/gamification";
import { getActiveStudyGoal } from "@/services/studyPlan";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";
import { useUserStore } from "@/stores/userStore";
import {
  mapSpeakingHistoryToAttempt,
  mapWritingHistoryToAttempt,
  normalizeAttemptItem,
  parseExplicitSkill,
} from "./components/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { HeroDashboard } from "./components/HeroDashboard";
import { SkillProgressGrid } from "./components/SkillProgressGrid";
import { StatsRow } from "./components/StatsRow";
import { ContinueLearning } from "./components/ContinueLearning";
import { RecentActivityTimeline } from "./components/RecentActivityTimeline";
// ====================================
// TYPES
// ====================================
import type { Attempt, PlacementStatus, Skill } from "./types";

import {
  buildAttemptUrl,
  isInProgressObjectiveAttempt,
  type AttemptWithStatus,
} from "./attemptNavigation";
import { fadeInUp, staggerContainer } from "./dashboardVariants";
import { SkeletonCard } from "./components/SkeletonCard";

const StreakCalendar = dynamic(
  () => import("./components/StreakCalendar").then((m) => m.StreakCalendar),
  { ssr: false, loading: () => <SkeletonCard className="h-48" /> }
);
const LeaderboardWidget = dynamic(
  () => import("./components/LeaderboardWidget").then((m) => m.LeaderboardWidget),
  { ssr: false, loading: () => <SkeletonCard className="h-44" /> }
);
const AchievementsWidget = dynamic(
  () => import("./components/AchievementsWidget").then((m) => m.AchievementsWidget),
  { ssr: false, loading: () => <SkeletonCard className="h-36" /> }
);

// ====================================
// MAIN PAGE COMPONENT
// ====================================

interface GamificationUserStats {
  level: number;
  currentStreak: number;
  totalTestsCompleted: number;
  totalCardsReviewed: number;
  totalLessonsCompleted: number;
}

interface RawAchievement {
  id: string;
  title: string;
  description?: string;
  category: string;
  requiredValue: number;
  progress: number;
  unlocked: boolean;
}

interface PredictedSkillBands {
  readingBand: number | null;
  listeningBand: number | null;
  writingBand: number | null;
  speakingBand: number | null;
}

function toLocalDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isoToLocalDateKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  return toLocalDateKey(parsed);
}

function aggregateRecentActivityDays(res: unknown): { date: string; count: number }[] {
  const outer = res && typeof res === "object" ? (res as Record<string, unknown>) : null;
  const data = outer?.data && typeof outer.data === "object" ? (outer.data as Record<string, unknown>) : null;
  const inner = data?.data && typeof data.data === "object" ? (data.data as Record<string, unknown>) : data;

  const daysList = (inner?.days ?? data?.days) as unknown;
  if (Array.isArray(daysList)) {
    const counts = new Map<string, number>();
    for (const d of daysList) {
      if (!d || typeof d !== "object" || typeof (d as Record<string, unknown>).date !== "string") continue;
      const dayKey = isoToLocalDateKey(String((d as Record<string, unknown>).date));
      if (!dayKey) continue;
      counts.set(dayKey, (counts.get(dayKey) ?? 0) + (Number((d as Record<string, unknown>).count) || 0));
    }
    return Array.from(counts.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  const activities = (inner?.activities ?? data?.activities ?? (Array.isArray(inner) ? inner : null)) as unknown;
  if (!Array.isArray(activities)) return [];

  const counts = new Map<string, number>();
  for (const item of activities) {
    if (!item || typeof item !== "object") continue;
    const rawDate = (item as Record<string, unknown>).date;
    if (typeof rawDate !== "string" || !rawDate) continue;
    const dayKey = isoToLocalDateKey(rawDate);
    if (dayKey) {
      counts.set(dayKey, (counts.get(dayKey) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function finitePositiveNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

export default function Home() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { setAttempt } = useAttemptStore();
  const { setLoading } = useLoadingStore();
  const user = useUserStore((s) => s.user);
  const fetchUser = useUserStore((s) => s.fetchUser);

  // Independent attempt sources so a slow/hung microservice never blocks fast ones
  const [coreAttempts, setCoreAttempts] = useState<AttemptWithStatus[]>([]);
  const [writingAttempts, setWritingAttempts] = useState<Attempt[]>([]);
  const [speakingAttempts, setSpeakingAttempts] = useState<Attempt[]>([]);
  const [examSkillById, setExamSkillById] = useState<Record<string, Skill>>({});
  const [loadingCoreAttempts, setLoadingCoreAttempts] = useState(true);
  const [loadingWritingAttempts, setLoadingWritingAttempts] = useState(true);
  const [loadingSpeakingAttempts, setLoadingSpeakingAttempts] = useState(true);

  // Placement state
  const [placementTestId, setPlacementTestId] = useState("");
  const [placementStatus, setPlacementStatus] =
    useState<PlacementStatus | null>(null);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [loadingPlacementExams, setLoadingPlacementExams] = useState(true);
  const [loadingPlacementStatus, setLoadingPlacementStatus] = useState(true);

  // Analytics & target band state
  const [analytics, setAnalytics] = useState<{
    totalAttempts: number;
    totalStudyTimeMin: number;
    avgScore: number;
    skillScores?: Record<string, number>;
  } | null>(null);
  const [predictedBands, setPredictedBands] = useState<PredictedSkillBands | null>(null);
  const [targetBand, setTargetBand] = useState(7.0);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [loadingPredicted, setLoadingPredicted] = useState(true);

  // Gamification & activity calendar states (each loaded independently)
  const [userStats, setUserStats] = useState<GamificationUserStats | null>(null);
  const [progressRing, setProgressRing] = useState<{
    todayXp: number;
    dailyGoal: number;
    totalXp: number;
    nextLevelXp: number;
    level?: number;
    streak?: number;
  } | null>(null);
  const [activityDays, setActivityDays] = useState<{ date: string; count: number }[]>([]);
  const [loadingGamificationStats, setLoadingGamificationStats] = useState(true);
  const [loadingActivityDays, setLoadingActivityDays] = useState(true);

  const [leaderboardRaw, setLeaderboardRaw] = useState<
    { userId: string; name: string; xp: number; rank: number }[]
  >([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);

  const [rawAchievements, setRawAchievements] = useState<RawAchievement[]>([]);
  const [loadingAchievements, setLoadingAchievements] = useState(true);

  // Reuse shared user store (deduplicated with LangfensHeader)
  useEffect(() => {
    if (!user) {
      void fetchUser();
    }
  }, [user, fetchUser]);

  const userId = user?.id ? String(user.id) : "";

  const userName = useMemo(() => {
    const emailLower = (user?.email ?? "").trim().toLowerCase();
    const isFriendly = (v: unknown): v is string => {
      if (typeof v !== "string") return false;
      const trimmed = v.trim();
      return Boolean(trimmed) && !trimmed.includes("@") && trimmed.toLowerCase() !== emailLower;
    };

    const userRecord = user as (typeof user & { fullName?: string }) | null;
    const directCandidate = [
      userRecord?.fullName,
      userRecord?.displayName,
      userRecord?.name,
      userRecord?.username,
    ].find(isFriendly);
    if (directCandidate) {
      return directCandidate.trim().split(/\s+/)[0] || "there";
    }

    const leaderboardName = userId
      ? leaderboardRaw.find((u) => u.userId === userId)?.name
      : undefined;
    if (isFriendly(leaderboardName) && leaderboardName !== "IELTS Learner") {
      return leaderboardName.trim().split(/\s+/)[0] || "there";
    }

    const rawEmail =
      user?.email ||
      userRecord?.displayName ||
      userRecord?.username ||
      "";
    if (rawEmail.includes("@")) {
      const localPart = rawEmail.split("@")[0].trim();
      const firstToken = localPart.split(/[._+-]+/).find(Boolean) || localPart;
      if (firstToken) {
        return firstToken.charAt(0).toUpperCase() + firstToken.slice(1);
      }
    }
    return "there";
  }, [user, userId, leaderboardRaw]);

  // Progressive independent fetches — each section updates immediately as its service responds
  useEffect(() => {
    let cancelled = false;

    // 1. Core attempts (Reading / Listening)
    getAttempt(1, 10)
      .then((res) => {
        if (cancelled) return;
        const raw =
          (res as any)?.data?.data?.items ??
          (res as any)?.data?.items ??
          (res as any)?.data?.data ??
          [];
        setCoreAttempts(
          Array.isArray(raw)
            ? raw.map((item: any) => ({
                ...normalizeAttemptItem(item),
                status: typeof item?.status === "string" ? item.status : undefined,
              }))
            : []
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCoreAttempts(false);
      });

    // 2. Writing history
    getWritingHistory()
      .then((wres) => {
        if (cancelled) return;
        const wraw = (wres as any)?.data?.data ?? [];
        setWritingAttempts(
          Array.isArray(wraw) ? wraw.map(mapWritingHistoryToAttempt) : []
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingWritingAttempts(false);
      });

    // 3. Speaking history (isolated — timeout/failure never blocks other cards)
    getSpeakingHistory()
      .then((sres) => {
        if (cancelled) return;
        const sraw = (sres as any)?.data?.data ?? [];
        setSpeakingAttempts(
          Array.isArray(sraw) ? sraw.map(mapSpeakingHistoryToAttempt) : []
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSpeakingAttempts(false);
      });

    // 4. Analytics summary
    getAnalyticsSummary()
      .then((analyticsRes) => {
        if (cancelled) return;
        const summaryData =
          (analyticsRes as any)?.data?.data ?? (analyticsRes as any)?.data;
        if (
          summaryData &&
          !Array.isArray(summaryData) &&
          typeof summaryData === "object"
        ) {
          setAnalytics(summaryData);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingAnalytics(false);
      });

    // 4b. Predicted per-skill IELTS bands
    getPredictedBand()
      .then((predRes) => {
        if (cancelled) return;
        const outer = (predRes as any)?.data;
        const raw =
          outer?.isSuccess === true && outer?.data
            ? outer.data
            : (outer?.data ?? outer);
        if (raw && typeof raw === "object") {
          setPredictedBands({
            readingBand: finitePositiveNumber(raw.readingBand),
            listeningBand: finitePositiveNumber(raw.listeningBand),
            writingBand: finitePositiveNumber(raw.writingBand),
            speakingBand: finitePositiveNumber(raw.speakingBand),
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPredicted(false);
      });

    // 4c. Active study goal target band (falls back to 7.0 if no goal exists)
    getActiveStudyGoal()
      .then((goalRes) => {
        if (cancelled) return;
        const goalData = (goalRes as any)?.data?.data ?? (goalRes as any)?.data;
        const goalBand = finitePositiveNumber(goalData?.targetBandScore);
        if (goalBand != null && goalBand >= 1 && goalBand <= 9) {
          setTargetBand(goalBand);
        }
      })
      .catch(() => {});

    // 4d. Recent activity days for StreakCalendar
    getRecentAnalyticsActivity(50)
      .then((actRes) => {
        if (cancelled) return;
        setActivityDays(aggregateRecentActivityDays(actRes));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingActivityDays(false);
      });

    // 5. Gamification stats (streak, level, counts for achievement progress)
    getGamificationStats()
      .then((gamificationRes) => {
        if (cancelled) return;
        const gamificationData =
          (gamificationRes as any)?.data?.data ??
          (gamificationRes as any)?.data;
        if (gamificationData && typeof gamificationData === "object") {
          setUserStats({
            level: Number(gamificationData.level ?? 1),
            currentStreak: Number(gamificationData.currentStreak ?? 0),
            totalTestsCompleted: Number(gamificationData.totalTestsCompleted ?? 0),
            totalCardsReviewed: Number(gamificationData.totalCardsReviewed ?? 0),
            totalLessonsCompleted: Number(gamificationData.totalLessonsCompleted ?? 0),
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingGamificationStats(false);
      });

    // 5b. Daily progress ring (real todayXp & dailyGoal vs next-level XP)
    getProgressRing()
      .then((ring) => {
        if (cancelled || !ring) return;
        const parsedTodayXp = Number(ring.todayXp ?? 0);
        const rawDailyGoal = Number(
          (ring as any).dailyGoal ??
            (ring as any).dailyTarget ??
            50
        );
        const parsedTotalXp = Number(ring.currentXp ?? 0);
        const parsedNextLevelXp = Number(ring.targetXp ?? 0);
        const rawLevel = Number((ring as any).level);
        const rawStreak = Number((ring as any).streak ?? (ring as any).currentStreak);
        setProgressRing({
          todayXp: Number.isFinite(parsedTodayXp) ? Math.max(0, parsedTodayXp) : 0,
          dailyGoal: Number.isFinite(rawDailyGoal) && rawDailyGoal > 0 ? rawDailyGoal : 50,
          totalXp: Number.isFinite(parsedTotalXp) ? Math.max(0, parsedTotalXp) : 0,
          nextLevelXp: Number.isFinite(parsedNextLevelXp) && parsedNextLevelXp > 0 ? parsedNextLevelXp : 0,
          level: Number.isFinite(rawLevel) && rawLevel > 0 ? rawLevel : undefined,
          streak: Number.isFinite(rawStreak) && rawStreak >= 0 ? rawStreak : undefined,
        });
      })
      .catch(() => {});

    // 6. Leaderboard (fetched once; currentUserRank derived via useMemo)
    getLeaderboard(50)
      .then((lbRes) => {
        if (cancelled) return;
        const lbData = (lbRes as any)?.data?.data ?? (lbRes as any)?.data;
        if (Array.isArray(lbData)) {
          setLeaderboardRaw(
            lbData.map((u: any, i: number) => ({
              userId: String(u.userId ?? u.id ?? i),
              name:
                String(u.displayName ?? u.name ?? u.username ?? "").trim() ||
                "IELTS Learner",
              xp: Number(u.totalXp ?? u.xp ?? u.totalXP ?? 0),
              rank: Number(u.rank) > 0 ? Number(u.rank) : i + 1,
            }))
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingLeaderboard(false);
      });

    // 7. Achievements
    getAchievements()
      .then((achRes) => {
        if (cancelled) return;
        const achData = (achRes as any)?.data?.data ?? (achRes as any)?.data;
        if (Array.isArray(achData)) {
          setRawAchievements(
            achData.map((a: any) => ({
              id: String(a.id ?? a.achievementId ?? ""),
              title: String(a.title ?? a.name ?? "Achievement"),
              description: a.description,
              category: String(a.category ?? ""),
              requiredValue: Number(a.requiredValue ?? 0),
              progress: Number(a.progress ?? 0),
              unlocked: Boolean(a.isUnlocked ?? a.unlocked),
            }))
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingAchievements(false);
      });

    // 8. Placement exam lookup & exam-id -> skill map for accurate attempt labeling
    getPublicExams(1, 100)
      .then((testsRes) => {
        if (cancelled) return;
        const data =
          (testsRes as any)?.data?.data ?? (testsRes as any)?.data ?? [];
        if (Array.isArray(data)) {
          const skillMap: Record<string, Skill> = {};
          for (const item of data) {
            if (!item?.id) continue;
            const parsedSkill =
              parseExplicitSkill(item.skill) ??
              parseExplicitSkill(item.category) ??
              (String(item.title || "").toLowerCase().includes("placement")
                ? "Placement"
                : null);
            if (parsedSkill) {
              skillMap[String(item.id)] = parsedSkill;
            }
          }
          setExamSkillById(skillMap);
          const placement = data.find(
            (item: any) =>
              String(item.category || "").toUpperCase() === "PLACEMENT" ||
              String(item.title || "").toLowerCase().includes("placement")
          );
          if (placement?.id) setPlacementTestId(String(placement.id));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPlacementExams(false);
      });

    getPlacementStatus()
      .then((statusRes) => {
        if (cancelled) return;
        const raw =
          (statusRes as any)?.data?.data ?? (statusRes as any)?.data ?? null;
        if (raw) {
          setPlacementStatus({
            completed: !!raw.completed,
            attemptId: String(raw.attemptId ?? ""),
            examId: raw.examId ? String(raw.examId) : undefined,
            level: String(raw.level ?? ""),
            band: Number(raw.band ?? 0),
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPlacementStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const attempts = useMemo(() => {
    const resolvedCore = coreAttempts.map((a) => {
      if (!a.hasExplicitSkill && a.examId && examSkillById[a.examId]) {
        return { ...a, skill: examSkillById[a.examId] };
      }
      return a;
    });
    const merged = [...resolvedCore, ...writingAttempts, ...speakingAttempts];
    merged.sort(
      (a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime()
    );
    return merged;
  }, [coreAttempts, writingAttempts, speakingAttempts, examSkillById]);

  const leaderboardUsers = useMemo(
    () => leaderboardRaw.slice(0, 3),
    [leaderboardRaw]
  );

  const currentUserRank = useMemo(() => {
    if (!userId || leaderboardRaw.length === 0) return undefined;
    const match = leaderboardRaw.find((u) => u.userId === userId);
    return match ? match.rank : undefined;
  }, [leaderboardRaw, userId]);

  const streak = userStats?.currentStreak ?? progressRing?.streak ?? 0;
  const level = userStats?.level ?? progressRing?.level ?? 0;
  const todayXp = progressRing?.todayXp ?? 0;
  const dailyTarget = progressRing?.dailyGoal ?? 50;
  const totalXp = progressRing?.totalXp ?? 0;
  const nextLevelXp = progressRing?.nextLevelXp ?? 0;

  const achievementsList = useMemo(
    () =>
      rawAchievements.map((a) => {
        let progress = a.unlocked ? 100 : a.progress;
        if (!a.unlocked && a.requiredValue > 0 && userStats) {
          const cat = a.category.toUpperCase();
          let current: number | null = null;
          if (cat === "STREAK") current = userStats.currentStreak;
          else if (cat === "TEST") current = userStats.totalTestsCompleted;
          else if (cat === "VOCABULARY") current = userStats.totalCardsReviewed;
          else if (cat === "COURSE") current = userStats.totalLessonsCompleted;
          if (current !== null) {
            progress = Math.min(
              100,
              Math.max(0, Math.round((current / a.requiredValue) * 100))
            );
          }
        }
        return {
          id: a.id,
          title: a.title,
          description: a.description,
          progress: Math.min(100, Math.max(0, Math.round(progress))),
          unlocked: a.unlocked,
        };
      }),
    [rawAchievements, userStats]
  );

  const placementExamIdForStart = placementStatus?.examId || placementTestId;

  // Handlers
  async function handleStartPlacement() {
    if (!placementExamIdForStart) return;
    setPlacementError(null);
    try {
      setLoading(true);
      const res = await startAttempt(placementExamIdForStart);
      const payload =
        (res as any)?.data?.data ?? (res as any)?.data ?? res;
      const attemptId = payload?.attemptId ?? payload?.id;
      if (!attemptId) throw new Error("Missing attemptId");
      setAttempt(payload);
      router.push(`/placement/${attemptId}`);
    } catch {
      setPlacementError("Unable to start the placement test right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // Skill bands for progress rings (predicted bands primary, analytics.skillScores fallback)
  const skillScores = useMemo(() => {
    const normalized = { Reading: 0, Listening: 0, Writing: 0, Speaking: 0 };
    if (analytics?.skillScores) {
      const keyMap: Record<string, keyof typeof normalized> = {
        reading: "Reading",
        listening: "Listening",
        writing: "Writing",
        speaking: "Speaking",
      };
      for (const [rawKey, val] of Object.entries(analytics.skillScores)) {
        const target = keyMap[rawKey.toLowerCase()];
        if (target && typeof val === "number" && Number.isFinite(val)) {
          normalized[target] = val;
        }
      }
    }
    if (predictedBands) {
      if (predictedBands.readingBand != null) normalized.Reading = predictedBands.readingBand;
      if (predictedBands.listeningBand != null) normalized.Listening = predictedBands.listeningBand;
      if (predictedBands.writingBand != null) normalized.Writing = predictedBands.writingBand;
      if (predictedBands.speakingBand != null) normalized.Speaking = predictedBands.speakingBand;
    }
    return normalized;
  }, [analytics, predictedBands]);

  // Compute weakest skill from normalized skill scores (Title Case for human copy)
  const weakestSkill = useMemo(() => {
    const entries = Object.entries(skillScores).filter(([, score]) => score > 0);
    if (entries.length === 0) return undefined;
    entries.sort((a, b) => a[1] - b[1]);
    return entries[0][0];
  }, [skillScores]);

  // Convert attempts for RecentActivityTimeline
  const recentActivityAttempts = useMemo(
    () =>
      attempts.slice(0, 5).map((a) => ({
        id: a.id,
        title: a.title,
        skill: a.skill,
        dateISO: a.dateISO,
        score: a.score,
        band: a.band,
        scoreUnit: a.scoreUnit,
        href: buildAttemptUrl(a),
      })),
    [attempts]
  );

  const fastAttemptsPending =
    attempts.length === 0 && (loadingCoreAttempts || loadingWritingAttempts);
  const isNewUser =
    !loadingCoreAttempts &&
    !loadingWritingAttempts &&
    !loadingAnalytics &&
    attempts.length === 0 &&
    (!analytics || analytics.totalAttempts === 0);
  const loadingPlacement = loadingPlacementStatus;

  const continueTask =
    attempts.find((a) => isInProgressObjectiveAttempt(a)) ??
    (attempts[0] && attempts[0].score === undefined && !("status" in attempts[0] && attempts[0].status)
      ? attempts[0]
      : undefined);
  const continueUrl = continueTask
    ? buildAttemptUrl(continueTask)
    : undefined;

  const motionProps = prefersReducedMotion
    ? {}
    : { variants: fadeInUp, initial: "hidden" as const, animate: "show" as const };

  return (
    <div className="w-full bg-[#F8FAFC]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* =============================================
            COMMAND CENTER GRID
        ============================================= */}
        <motion.div
          variants={prefersReducedMotion ? undefined : staggerContainer}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 lg:grid-cols-3 gap-8"
        >
          {/* =============================================
              MAIN COLUMN (2 cols)
          ============================================= */}
          <div className="lg:col-span-2 min-w-0 space-y-6">
            {/* Welcome Banner */}
            <motion.div {...motionProps}>
              <HeroDashboard
                userName={userName}
                streak={streak}
                level={level}
                currentXP={todayXp}
                dailyTarget={dailyTarget}
                totalXP={totalXp}
                nextLevelXP={nextLevelXp}
              />
            </motion.div>

            {/* Inline Placement Error Banner */}
            {placementError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-sm font-bold text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
              >
                <span>{placementError}</span>
                <button
                  type="button"
                  onClick={() => setPlacementError(null)}
                  className="shrink-0 rounded-full border-2 border-[#FDA4AF] bg-white px-3 py-1 text-xs font-extrabold text-[#B91C1C] hover:bg-[#FFE4E6] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Placement Test Alert */}
            {!loadingPlacement &&
              !loadingPlacementExams &&
              !placementStatus?.completed &&
              placementTestId && (
                <motion.section
                  {...motionProps}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-5 sm:p-6 shadow-[0_4px_0_#BFDBFE]"
                >
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A]">
                      Take Your Placement Test
                    </h2>
                    <p className="mt-1 text-sm font-medium text-[#334155]">
                      Let us assess your level to personalize your learning
                      path.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartPlacement}
                    className="duo-btn-primary h-10 shrink-0 px-5 text-sm"
                  >
                    Start Now
                  </button>
                </motion.section>
              )}

            {/* Placement Complete Badge */}
            {!loadingPlacement && placementStatus?.completed && (
              <motion.section
                {...motionProps}
                className="duo-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full border-2 border-[#58CC02] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-extrabold text-[#15803D] shadow-[0_2px_0_#86EFAC]">
                      Completed
                    </span>
                    <h2 className="text-base font-extrabold text-[#0F172A]">
                      Placement Complete
                    </h2>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[#475569]">
                    Level:{" "}
                    <strong className="font-extrabold text-[#0F172A]">
                      {placementStatus.level || "N/A"}
                    </strong>
                    {placementStatus.band > 0 && (
                      <span className="ml-2">
                        Band{" "}
                        <strong className="font-extrabold text-[#2563EB] tabular-nums">
                          {placementStatus.band.toFixed(1)}
                        </strong>
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  {placementExamIdForStart && (
                    <button
                      type="button"
                      onClick={handleStartPlacement}
                      className="duo-btn-secondary h-10 px-4 text-[13.5px]"
                    >
                      Retake
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        `/placement/${placementStatus.attemptId}/result`
                      )
                    }
                    className="duo-btn-primary h-10 px-4 text-[13.5px]"
                  >
                    View Report
                  </button>
                </div>
              </motion.section>
            )}

            {/* Empty state for new users */}
            {isNewUser && (
              <motion.div {...motionProps}>
                <div className="duo-card">
                  <EmptyState
                    title="Welcome to Langfens!"
                    subtitle="Start your IELTS journey by taking your first practice test. We'll track your progress and help you improve."
                    ctaText="Take your first test"
                    ctaHref="/practice"
                  />
                </div>
              </motion.div>
            )}

            {/* Skill Cards Grid */}
            {!isNewUser && (
              <motion.div {...motionProps}>
                {loadingAnalytics && loadingPredicted && !analytics && !predictedBands ? (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <SkeletonCard className="h-48" />
                    <SkeletonCard className="h-48" />
                    <SkeletonCard className="h-48" />
                    <SkeletonCard className="h-48" />
                  </div>
                ) : (
                  <SkillProgressGrid
                    scores={skillScores}
                    targetScore={targetBand}
                  />
                )}
              </motion.div>
            )}

            {/* Continue Learning CTA */}
            {!isNewUser && !fastAttemptsPending && (
              <motion.div {...motionProps}>
                <ContinueLearning
                  weakestSkill={weakestSkill}
                  lastAttemptTitle={continueTask?.title}
                  lastAttemptSkill={continueTask?.skill}
                  lastAttemptHref={continueUrl}
                />
              </motion.div>
            )}

            {/* Stats Summary Row */}
            {analytics && analytics.totalAttempts > 0 && (
              <motion.div {...motionProps}>
                <StatsRow
                  totalAttempts={analytics.totalAttempts}
                  avgScore={analytics.avgScore}
                  totalStudyTimeMin={analytics.totalStudyTimeMin}
                  streak={streak}
                />
              </motion.div>
            )}

            {/* Recent Activity */}
            {!isNewUser && (
              <motion.div {...motionProps} className="space-y-2">
                {fastAttemptsPending ? (
                  <SkeletonCard className="h-48" />
                ) : (
                  <>
                    <RecentActivityTimeline attempts={recentActivityAttempts} />
                    {loadingSpeakingAttempts && (
                      <p className="px-2 text-xs font-medium text-[#64748B]">
                        Syncing speaking history...
                      </p>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </div>

          {/* =============================================
              SIDEBAR (1 col)
          ============================================= */}
          <div className="min-w-0 space-y-6">
            {/* Streak Calendar */}
            <motion.div {...motionProps}>
              {loadingGamificationStats && loadingActivityDays ? (
                <SkeletonCard className="h-48" />
              ) : (
                <StreakCalendar
                  days={activityDays}
                  streak={streak}
                />
              )}
            </motion.div>

            {/* Leaderboard Mini */}
            <motion.div {...motionProps}>
              {loadingLeaderboard ? (
                <SkeletonCard className="h-44" />
              ) : (
                <LeaderboardWidget
                  topUsers={leaderboardUsers}
                  currentUserId={userId}
                  currentUserRank={currentUserRank}
                />
              )}
            </motion.div>

            {/* Achievement Teaser */}
            <motion.div {...motionProps}>
              {loadingAchievements ? (
                <SkeletonCard className="h-36" />
              ) : (
                <AchievementsWidget achievements={achievementsList} />
              )}
            </motion.div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
