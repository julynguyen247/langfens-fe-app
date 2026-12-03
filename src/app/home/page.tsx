"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { getAttempt, startAttempt, getPlacementStatus } from "@/services/attempts";
import { getPublicExams } from "@/services/exams";
import { getWritingHistory } from "@/services/writing";
import { getSpeakingHistory } from "@/services/speaking";
import { getAnalyticsSummary } from "@/services/analytics";
import { getGamificationStats, getLeaderboard, getAchievements } from "@/services/gamification";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";
import { useUserStore } from "@/stores/userStore";
import {
  mapSpeakingHistoryToAttempt,
  mapWritingHistoryToAttempt,
  normalizeAttemptItem,
} from "./components/utils";
import { EmptyState } from "@/components/ui/EmptyState";
import { HeroDashboard } from "./components/HeroDashboard";
import { SkillProgressGrid } from "./components/SkillProgressGrid";
import { StatsRow } from "./components/StatsRow";
import { TodayGoal } from "./components/TodayGoal";
import { ContinueLearning } from "./components/ContinueLearning";
import { RecentActivityTimeline } from "./components/RecentActivityTimeline";
// ====================================
// TYPES
// ====================================
import type { Attempt, PlacementStatus } from "./types";

import { buildAttemptUrl } from "./attemptNavigation";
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

export default function Home() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { setAttempt } = useAttemptStore();
  const { setLoading } = useLoadingStore();
  const user = useUserStore((s) => s.user);
  const fetchUser = useUserStore((s) => s.fetchUser);

  // Independent attempt sources so a slow/hung microservice never blocks fast ones
  const [coreAttempts, setCoreAttempts] = useState<Attempt[]>([]);
  const [writingAttempts, setWritingAttempts] = useState<Attempt[]>([]);
  const [speakingAttempts, setSpeakingAttempts] = useState<Attempt[]>([]);
  const [loadingCoreAttempts, setLoadingCoreAttempts] = useState(true);
  const [loadingWritingAttempts, setLoadingWritingAttempts] = useState(true);
  const [loadingSpeakingAttempts, setLoadingSpeakingAttempts] = useState(true);

  // Placement state
  const [placementTestId, setPlacementTestId] = useState("");
  const [placementStatus, setPlacementStatus] =
    useState<PlacementStatus | null>(null);
  const [loadingPlacementExams, setLoadingPlacementExams] = useState(true);
  const [loadingPlacementStatus, setLoadingPlacementStatus] = useState(true);

  // Analytics state
  const [analytics, setAnalytics] = useState<{
    totalAttempts: number;
    totalStudyTimeMin: number;
    avgScore: number;
    skillScores?: Record<string, number>;
  } | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);

  // Gamification states (each loaded independently)
  const [streak, setStreak] = useState(0);
  const [gamification, setGamification] = useState<{
    currentXP: number;
    dailyTarget: number;
    level: number;
    activityDays: { date: string; count: number }[];
  } | null>(null);
  const [loadingGamificationStats, setLoadingGamificationStats] = useState(true);

  const [leaderboardRaw, setLeaderboardRaw] = useState<
    { userId: string; name: string; xp: number; rank: number }[]
  >([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);

  const [achievementsList, setAchievementsList] = useState<
    {
      id: string;
      title: string;
      description?: string;
      progress: number;
      unlocked: boolean;
    }[]
  >([]);
  const [loadingAchievements, setLoadingAchievements] = useState(true);

  // Reuse shared user store (deduplicated with LangfensHeader)
  useEffect(() => {
    if (!user) {
      void fetchUser();
    }
  }, [user, fetchUser]);

  const userName = useMemo(() => {
    const raw = user?.name || user?.displayName || user?.username || "there";
    return String(raw).split(" ")[0];
  }, [user]);
  const userId = user?.id ? String(user.id) : "";

  // Progressive independent fetches — each section updates immediately as its service responds
  useEffect(() => {
    let cancelled = false;

    // 1. Core attempts (Reading / Listening / Grammar)
    getAttempt(1, 10)
      .then((res) => {
        if (cancelled) return;
        const raw =
          (res as any)?.data?.data?.items ??
          (res as any)?.data?.items ??
          (res as any)?.data?.data ??
          [];
        setCoreAttempts(Array.isArray(raw) ? raw.map(normalizeAttemptItem) : []);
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
        if (summaryData) setAnalytics(summaryData);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingAnalytics(false);
      });

    // 5. Gamification stats (XP, streak, level, activity calendar)
    getGamificationStats()
      .then((gamificationRes) => {
        if (cancelled) return;
        const gamificationData =
          (gamificationRes as any)?.data?.data ??
          (gamificationRes as any)?.data;
        if (gamificationData?.currentStreak !== undefined) {
          setStreak(gamificationData.currentStreak);
        }
        if (gamificationData) {
          setGamification({
            currentXP: gamificationData.todayXP ?? gamificationData.xp ?? 0,
            dailyTarget: gamificationData.dailyTarget ?? 50,
            level: gamificationData.level ?? 1,
            activityDays: gamificationData.activityDays ?? [],
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingGamificationStats(false);
      });

    // 6. Leaderboard (fetched once; currentUserRank derived via useMemo)
    getLeaderboard(3)
      .then((lbRes) => {
        if (cancelled) return;
        const lbData = (lbRes as any)?.data?.data ?? (lbRes as any)?.data;
        if (Array.isArray(lbData)) {
          setLeaderboardRaw(
            lbData.map((u: any, i: number) => ({
              userId: String(u.userId ?? u.id ?? i),
              name: String(u.name ?? u.username ?? "User"),
              xp: Number(u.xp ?? u.totalXP ?? 0),
              rank: i + 1,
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
          setAchievementsList(
            achData.map((a: any) => ({
              id: String(a.id ?? a.achievementId ?? ""),
              title: String(a.title ?? a.name ?? "Achievement"),
              description: a.description,
              progress: Number(a.progress ?? 0),
              unlocked: !!a.unlocked,
            }))
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingAchievements(false);
      });

    // 8. Placement exam lookup & status (independent)
    getPublicExams(1, 100)
      .then((testsRes) => {
        if (cancelled) return;
        const data =
          (testsRes as any)?.data?.data ?? (testsRes as any)?.data ?? [];
        const placement = Array.isArray(data)
          ? data.find((item: any) =>
              String(item.title || "").includes("English Placement")
            )
          : null;
        if (placement?.id) setPlacementTestId(String(placement.id));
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
    const merged = [...coreAttempts, ...writingAttempts, ...speakingAttempts];
    merged.sort(
      (a, b) => new Date(b.dateISO).getTime() - new Date(a.dateISO).getTime()
    );
    return merged;
  }, [coreAttempts, writingAttempts, speakingAttempts]);

  const leaderboardUsers = useMemo(
    () => leaderboardRaw.slice(0, 3),
    [leaderboardRaw]
  );

  const currentUserRank = useMemo(() => {
    if (!userId || leaderboardRaw.length === 0) return undefined;
    const idx = leaderboardRaw.findIndex((u) => u.userId === userId);
    return idx !== -1 ? idx + 1 : undefined;
  }, [leaderboardRaw, userId]);

  // Handlers
  async function handleStartPlacement() {
    if (!placementTestId) return;
    try {
      setLoading(true);
      const res = await startAttempt(placementTestId);
      const payload =
        (res as any)?.data?.data ?? (res as any)?.data ?? res;
      const attemptId = payload?.attemptId ?? payload?.id;
      if (!attemptId) throw new Error("Missing attemptId");
      setAttempt(payload);
      router.push(`/placement/${attemptId}`);
    } catch (err) {
      console.error(err);
      alert("Unable to start test. Please try again!");
    } finally {
      setLoading(false);
    }
  }

  // Compute weakest skill from analytics
  const weakestSkill = useMemo(() => {
    if (!analytics?.skillScores) return undefined;
    const entries = Object.entries(analytics.skillScores);
    if (entries.length === 0) return undefined;
    entries.sort((a, b) => a[1] - b[1]);
    return entries[0][0];
  }, [analytics]);

  // Skill scores for progress bars
  const skillScores = useMemo(() => {
    const defaults = { Reading: 0, Listening: 0, Writing: 0, Speaking: 0 };
    if (!analytics?.skillScores) return defaults;
    return { ...defaults, ...analytics.skillScores };
  }, [analytics]);

  // Convert attempts for RecentActivityTimeline
  const recentActivityAttempts = useMemo(
    () =>
      attempts.slice(0, 5).map((a) => ({
        id: a.id,
        title: a.title,
        skill: a.skill,
        dateISO: a.dateISO,
        score: a.score,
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

  const motionProps = prefersReducedMotion
    ? {}
    : { variants: fadeInUp };

  return (
    <div className="min-h-screen w-full bg-[var(--background)]">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* =============================================
            COMMAND CENTER GRID
        ============================================= */}
        <motion.div
          variants={prefersReducedMotion ? undefined : staggerContainer}
          initial="hidden"
          animate="show"
          className="grid lg:grid-cols-3 gap-8"
        >
          {/* =============================================
              MAIN COLUMN (2 cols)
          ============================================= */}
          <div className="lg:col-span-2 space-y-6">
            {/* Welcome Banner */}
            <motion.div {...motionProps}>
              <HeroDashboard
                userName={userName}
                streak={streak}
                level={gamification?.level ?? 0}
                currentXP={gamification?.currentXP ?? 0}
                dailyTarget={gamification?.dailyTarget ?? 50}
              />
            </motion.div>

            {/* Placement Test Alert */}
            {!loadingPlacement &&
              !loadingPlacementExams &&
              !placementStatus?.completed &&
              placementTestId && (
                <motion.section
                  {...motionProps}
                  className="flex items-center justify-between p-5 bg-[var(--primary-light)] border-[3px] border-[var(--border)] rounded-[2rem]"
                >
                  <div>
                    <p className="font-bold text-[var(--foreground)]">
                      Take Your Placement Test
                    </p>
                    <p className="text-sm text-[var(--text-muted)]">
                      Let us assess your level to personalize your learning
                      path.
                    </p>
                  </div>
                  <button
                    onClick={handleStartPlacement}
                    className="px-6 py-2.5 bg-[var(--primary)] text-white font-bold rounded-full border-[2px] border-[var(--primary-dark)] transition-all duration-150 hover:bg-[var(--primary-hover)] active:scale-[0.98]"
                  >
                    Start Now
                  </button>
                </motion.section>
              )}

            {/* Placement Complete Badge */}
            {!loadingPlacement && placementStatus?.completed && (
              <motion.section
                {...motionProps}
                className="flex items-center justify-between p-5 bg-[var(--skill-speaking-light)] border-[3px] border-[var(--skill-speaking-border)] rounded-[2rem]"
              >
                <div>
                  <p className="font-bold text-[var(--foreground)]">
                    Placement Complete
                  </p>
                  <p className="text-sm text-[var(--text-muted)]">
                    Level:{" "}
                    <strong>{placementStatus.level || "N/A"}</strong>
                    {placementStatus.band > 0 && (
                      <span className="ml-2">
                        Band{" "}
                        <strong>{placementStatus.band.toFixed(1)}</strong>
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleStartPlacement}
                    className="text-sm text-[var(--text-muted)] hover:text-[var(--foreground)] font-bold transition-colors"
                  >
                    Retake
                  </button>
                  <button
                    onClick={() =>
                      router.push(
                        `/attempts/${placementStatus.attemptId}?source=attempt`
                      )
                    }
                    className="text-sm text-[var(--skill-speaking)] hover:text-[var(--foreground)] font-bold transition-colors"
                  >
                    View Report
                  </button>
                </div>
              </motion.section>
            )}

            {/* Empty state for new users */}
            {isNewUser && (
              <motion.div {...motionProps}>
                <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white">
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
                {loadingAnalytics && !analytics ? (
                  <div className="grid grid-cols-2 gap-4">
                    <SkeletonCard className="h-40" />
                    <SkeletonCard className="h-40" />
                    <SkeletonCard className="h-40" />
                    <SkeletonCard className="h-40" />
                  </div>
                ) : (
                  <SkillProgressGrid scores={skillScores} />
                )}
              </motion.div>
            )}

            {/* Continue Learning CTA */}
            {!isNewUser && !fastAttemptsPending && (
              <motion.div {...motionProps}>
                <ContinueLearning
                  weakestSkill={weakestSkill}
                  lastAttemptTitle={
                    attempts[0]?.score === undefined
                      ? attempts[0]?.title
                      : undefined
                  }
                  lastAttemptSkill={
                    attempts[0]?.score === undefined
                      ? attempts[0]?.skill
                      : undefined
                  }
                  lastAttemptHref={
                    attempts[0]?.score === undefined
                      ? buildAttemptUrl(attempts[0])
                      : undefined
                  }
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

            {/* Today Goal */}
            {!isNewUser && gamification && (
              <motion.div {...motionProps}>
                <TodayGoal
                  currentXP={gamification.currentXP}
                  dailyTarget={gamification.dailyTarget}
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
                      <p className="text-xs font-semibold text-[var(--text-muted)] px-2">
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
          <div className="space-y-6">
            {/* Streak Calendar */}
            <motion.div {...motionProps}>
              {loadingGamificationStats ? (
                <SkeletonCard className="h-48" />
              ) : (
                <StreakCalendar
                  days={gamification?.activityDays ?? []}
                  streak={streak}
                />
              )}
            </motion.div>

            {/* Leaderboard Mini */}
            <motion.div {...motionProps}>
              {loadingLeaderboard ? (
                <SkeletonCard className="h-44" />
              ) : leaderboardUsers.length > 0 ? (
                <LeaderboardWidget
                  topUsers={leaderboardUsers}
                  currentUserId={userId}
                  currentUserRank={currentUserRank}
                />
              ) : null}
            </motion.div>

            {/* Achievement Teaser */}
            <motion.div {...motionProps}>
              {loadingAchievements ? (
                <SkeletonCard className="h-36" />
              ) : achievementsList.length > 0 ? (
                <AchievementsWidget achievements={achievementsList} />
              ) : null}
            </motion.div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
