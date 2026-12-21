"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  getGamificationStats,
  getXpHistory,
  getAchievements,
  dailyCheckin,
} from "@/services/gamification";
import { getAnalyticsSummary, getPredictedBand } from "@/services/analytics";
import { createStudyGoal, getActiveStudyGoal } from "@/services/studyPlan";
import { updateMeProfile } from "@/services/auth";
import { useUserStore } from "@/stores/userStore";
import { SkillProgressBar } from "@/components/ui/SkillProgressBar";

import {
  type UserStats,
  type XpHistoryItem,
  type Achievement,
  type UserProfile,
  type AnalyticsSummary,
  type TabKey,
} from "./types";
import { SkeletonProfile } from "./components/SkeletonProfile";
import {
  formatXpSource,
  formatDate,
  normaliseAnalyticsSummary,
  normalisePredictedBand,
  normaliseUserStats,
} from "./utils";

function TrophyIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function ChevronRightIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

type ActiveStudyGoal = {
  id?: string;
  targetBandScore: number;
  targetDate: string;
  focusSkills: string[];
  studyHoursPerDay: number;
};

function formatGoalDateInput(raw?: string): string {
  if (!raw) return "";
  const isoMatch = /^\d{4}-\d{2}-\d{2}/.exec(raw);
  if (isoMatch) return isoMatch[0];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const d = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatFocusSkillsLabel(skills?: string[]): string {
  if (!Array.isArray(skills) || skills.length === 0) return "";
  return skills
    .map((s) => {
      const trimmed = String(s).trim();
      return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase() : "";
    })
    .filter(Boolean)
    .join(", ");
}

const VALID_GOAL_SKILLS = new Set(["reading", "listening", "writing", "speaking"]);

function parseFocusSkillsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,&/]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => VALID_GOAL_SKILLS.has(s))
    )
  );
}

function formatFriendlyName(raw?: string | null, email?: string | null): string {
  const emailLower = (email ?? "").trim().toLowerCase();
  const trimmed = (raw ?? "").trim();
  if (trimmed && !trimmed.includes("@") && trimmed.toLowerCase() !== emailLower) {
    return trimmed;
  }
  const source = trimmed.includes("@") ? trimmed : (email ?? "").trim();
  if (source.includes("@")) {
    const localPart = source.split("@")[0].trim();
    const words = localPart
      .split(/[._+-]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
    if (words.length > 0) return words.join(" ");
  }
  return "IELTS Learner";
}

export default function ProfilePage() {
  const router = useRouter();
  const user = useUserStore((s) => s.user);
  const fetchUser = useUserStore((s) => s.fetchUser);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [xpHistory, setXpHistory] = useState<XpHistoryItem[]>([]);
  const [allAchievements, setAllAchievements] = useState<Achievement[]>([]);
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummary | null>(null);
  const [predictedSummary, setPredictedSummary] = useState<AnalyticsSummary | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [degradedAi, setDegradedAi] = useState<string | null>(null);
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [checkinResult, setCheckinResult] = useState<{
    success: boolean;
    message: string;
    xpEarned?: number;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [activeGoal, setActiveGoal] = useState<ActiveStudyGoal | null>(null);
  const [displayNameInput, setDisplayNameInput] = useState<string | null>(null);
  const [targetBand, setTargetBand] = useState("7.0");
  const [currentLevel, setCurrentLevel] = useState("");
  const [studyFocus, setStudyFocus] = useState("");
  const [dailyMinutes, setDailyMinutes] = useState("30");
  const [dailyMinutesHydrated, setDailyMinutesHydrated] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!user && !activeGoal) return;
    if (displayNameInput === null && user) {
      const candidate = (user.displayName || user.fullName || user.name || "").trim();
      if (candidate && !candidate.includes("@")) {
        setDisplayNameInput(candidate);
      }
    }
    if (user && typeof user.targetBand === "number" && user.targetBand >= 5 && user.targetBand <= 9 && !activeGoal) {
      setTargetBand(user.targetBand.toFixed(1));
    }
    if (user?.currentLevel && !currentLevel) {
      setCurrentLevel(user.currentLevel);
    }
    if (!studyFocus) {
      if (user?.studyFocus) {
        setStudyFocus(user.studyFocus);
      } else if (activeGoal?.focusSkills?.length) {
        setStudyFocus(formatFocusSkillsLabel(activeGoal.focusSkills));
      }
    }
    if (!dailyMinutesHydrated) {
      if (typeof user?.dailyMinutes === "number" && user.dailyMinutes > 0) {
        setDailyMinutes(String(user.dailyMinutes));
        setDailyMinutesHydrated(true);
      } else if (
        typeof activeGoal?.studyHoursPerDay === "number" &&
        Number.isFinite(activeGoal.studyHoursPerDay) &&
        activeGoal.studyHoursPerDay > 0
      ) {
        setDailyMinutes(String(Math.round(activeGoal.studyHoursPerDay * 60)));
        setDailyMinutesHydrated(true);
      }
    }
  }, [user, activeGoal, displayNameInput, currentLevel, studyFocus, dailyMinutesHydrated]);

  const loadData = useCallback((isCancelled?: () => boolean) => {
    setLoadingStats(true);
    setLoadError(null);
    setDegradedAi(null);

    const userPromise = fetchUser(true).catch(() => null);

    const statsPromise: Promise<boolean> = getGamificationStats()
      .then((statsRes) => {
        if (isCancelled?.()) return true;
        const statsData = (statsRes as any)?.data?.data ?? (statsRes as any)?.data;
        setStats(normaliseUserStats(statsData));
        return true;
      })
      .catch(() => false);

    const historyPromise = getXpHistory(10)
      .then((historyRes) => {
        if (isCancelled?.()) return;
        const historyData = (historyRes as any)?.data?.data ?? (historyRes as any)?.data ?? [];
        setXpHistory(Array.isArray(historyData) ? historyData : []);
      })
      .catch(() => {});

    const achievementsPromise = getAchievements()
      .then((achievementsRes) => {
        if (isCancelled?.()) return;
        const achievementsData = (achievementsRes as any)?.data?.data ?? (achievementsRes as any)?.data ?? [];
        setAllAchievements(
          Array.isArray(achievementsData)
            ? achievementsData.map((a: any, idx: number) => ({
                id: String(a.id ?? a.achievementId ?? idx),
                slug: String(a.slug ?? ""),
                title: String(a.title ?? a.name ?? "Achievement"),
                description: String(a.description ?? ""),
                iconUrl: a.iconUrl,
                category: String(a.category ?? ""),
                requiredValue: Number(a.requiredValue ?? 0),
                xpReward: Number(a.xpReward ?? 0),
                isUnlocked: Boolean(a.isUnlocked ?? a.unlocked),
                unlockedAt: a.unlockedAt,
              }))
            : []
        );
      })
      .catch(() => {});

    const analyticsPromise: Promise<boolean> = getAnalyticsSummary()
      .then((analyticsRes) => {
        if (isCancelled?.()) return true;
        const analyticsData = (analyticsRes as any)?.data?.data ?? (analyticsRes as any)?.data;
        setAnalyticsSummary(normaliseAnalyticsSummary(analyticsData));
        return true;
      })
      .catch(() => false);

    const predictorPromise: Promise<boolean> = getPredictedBand()
      .then((predictedRes) => {
        if (isCancelled?.()) return true;
        setPredictedSummary(normalisePredictedBand(predictedRes));
        return true;
      })
      .catch(() => false);

    const goalPromise = getActiveStudyGoal()
      .then((goalRes) => {
        if (isCancelled?.()) return;
        const goalData = (goalRes as any)?.data?.data ?? (goalRes as any)?.data;
        if (
          goalData &&
          typeof goalData.targetBandScore === "number" &&
          Number.isFinite(goalData.targetBandScore) &&
          goalData.targetDate
        ) {
          setActiveGoal({
            id: goalData.id ? String(goalData.id) : undefined,
            targetBandScore: goalData.targetBandScore,
            targetDate: String(goalData.targetDate),
            focusSkills: Array.isArray(goalData.focusSkills)
              ? goalData.focusSkills
              : ["reading", "listening", "writing", "speaking"],
            studyHoursPerDay: Number(goalData.studyHoursPerDay) || 2,
          });
          setTargetBand(goalData.targetBandScore.toFixed(1));
        }
      })
      .catch(() => {});

    void Promise.all([
      userPromise,
      statsPromise,
      analyticsPromise,
      predictorPromise,
      historyPromise,
      achievementsPromise,
      goalPromise,
    ]).then(([loadedUser, statsOk, analyticsOk, predictorOk]) => {
      if (isCancelled?.()) return;
      if (!loadedUser && !statsOk) {
        setLoadError("Could not load your profile and progress data. Please check your connection and retry.");
      } else if (!predictorOk || !analyticsOk) {
        setDegradedAi(
          "Band predictor or analytics summary is temporarily unavailable — showing your recorded account stats."
        );
      }
      setLoadingStats(false);
    });
  }, [fetchUser]);

  useEffect(() => {
    let cancelled = false;
    loadData(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const userProfile: UserProfile | null = user
    ? {
        id: user.id,
        email: user.email,
        username: user.userName || user.username,
        displayName: user.displayName || user.fullName || user.name || undefined,
        targetBand: user.targetBand,
        currentLevel: user.currentLevel,
        studyFocus: user.studyFocus,
        dailyMinutes: user.dailyMinutes,
        onboardingCompleted: user.onboardingCompleted,
        consentAiMemory: user.consentAiMemory,
        roles: user.roles,
        createdAt: user.createdAt,
      }
    : null;
  const loading = loadingStats && !userProfile && !loadError;

  async function handleCheckin() {
    if (checkinLoading) return;
    setCheckinLoading(true);
    setCheckinResult(null);
    try {
      const res = await dailyCheckin();
      const data = (res as any)?.data?.data ?? (res as any)?.data;

      if (data?.success) {
        setCheckinResult({
          success: true,
          message: "Check-in successful!",
          xpEarned: data.xpEarned,
        });
        loadData();
      } else {
        setCheckinResult({
          success: false,
          message: "You've already checked in today!",
        });
      }
    } catch {
      setCheckinResult({
        success: false,
        message: "Could not check in. Please try again!",
      });
    } finally {
      setCheckinLoading(false);
    }
  }

  const totalXpTarget = stats ? Math.max(1, stats.xpForNextLevel) : 1000;
  const xpProgress = stats
    ? Math.max(0, Math.min(100, (stats.totalXp / totalXpTarget) * 100))
    : 0;

  const level = stats?.level ?? 1;
  const avatarRingClass =
    level >= 20
      ? "ring-[#D97706]"
      : level >= 10
        ? "ring-[#7C3AED]"
        : "ring-[#2563EB]";

  const rawStoredName =
    userProfile?.displayName || userProfile?.username || userProfile?.email || "";
  const baseDisplayName = formatFriendlyName(rawStoredName, userProfile?.email);
  const displayName = formatFriendlyName(
    (displayNameInput ?? baseDisplayName).trim() || baseDisplayName,
    userProfile?.email
  );
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function handleSaveSettings() {
    if (savingSettings) return;
    setSavingSettings(true);
    setSettingsFeedback(null);

    const nextName = (displayNameInput ?? baseDisplayName).trim();
    const parsedBand = Number.parseFloat(targetBand);
    const parsedMinutes = Number.parseInt(dailyMinutes, 10);

    if (nextName.length > 120) {
      setSettingsFeedback({
        type: "error",
        text: "Display name must be 120 characters or fewer.",
      });
      setSavingSettings(false);
      return;
    }

    try {
      const updatedUser = await updateMeProfile({
        displayName: nextName || undefined,
        targetBand: Number.isFinite(parsedBand) ? parsedBand : undefined,
        currentLevel: currentLevel.trim() || undefined,
        studyFocus: studyFocus.trim() || undefined,
        dailyMinutes:
          Number.isFinite(parsedMinutes) && parsedMinutes >= 1 && parsedMinutes <= 1440
            ? parsedMinutes
            : undefined,
      });

      if (updatedUser?.displayName) {
        setDisplayNameInput(updatedUser.displayName);
      }

      const goalDate = formatGoalDateInput(activeGoal?.targetDate);
      if (
        activeGoal &&
        goalDate &&
        Number.isFinite(parsedBand) &&
        parsedBand >= 5 &&
        parsedBand <= 9
      ) {
        const parsedFocus = parseFocusSkillsInput(studyFocus);
        const focusSkills =
          parsedFocus.length > 0
            ? parsedFocus
            : activeGoal.focusSkills.length > 0
              ? activeGoal.focusSkills
              : ["reading", "listening", "writing", "speaking"];
        const studyHoursPerDay = Math.min(
          4,
          Math.max(
            1,
            Number.isFinite(parsedMinutes) && parsedMinutes > 0
              ? Math.round(parsedMinutes / 60) || 1
              : Math.round(activeGoal.studyHoursPerDay || 2)
          )
        );
        await createStudyGoal({
          targetBandScore: parsedBand,
          targetDate: goalDate,
          focusSkills,
          studyHoursPerDay,
        });
        setActiveGoal((prev) =>
          prev
            ? {
                ...prev,
                targetBandScore: parsedBand,
                focusSkills,
                studyHoursPerDay,
              }
            : prev
        );
      }

      setSettingsFeedback({
        type: "success",
        text: "Profile saved to your account.",
      });
    } catch {
      setSettingsFeedback({
        type: "error",
        text: "Failed to save your profile to the server. Please retry.",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  const avgBand =
    predictedSummary?.averageBandScore ||
    analyticsSummary?.averageBandScore ||
    0;

  const skillBandScores = {
    reading:
      predictedSummary?.skillScores?.reading ||
      analyticsSummary?.skillScores?.reading ||
      0,
    listening:
      predictedSummary?.skillScores?.listening ||
      analyticsSummary?.skillScores?.listening ||
      0,
    writing:
      predictedSummary?.skillScores?.writing ||
      analyticsSummary?.skillScores?.writing ||
      0,
    speaking:
      predictedSummary?.skillScores?.speaking ||
      analyticsSummary?.skillScores?.speaking ||
      0,
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonProfile />
      </div>
    );
  }

  if (loadError && !userProfile && !stats) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8">
        <div
          role="alert"
          className="duo-card p-6 sm:p-8 text-center space-y-4"
        >
          <span className="inline-flex items-center rounded-full border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3 py-1 text-xs font-bold text-[#B91C1C]">
            Profile Unavailable
          </span>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">
            Could not load profile
          </h1>
          <p className="text-sm font-medium text-[#475569]">{loadError}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => loadData()}
              className="duo-btn-primary h-11 px-6 text-sm cursor-pointer"
            >
              Retry
            </button>
            <Link
              href="/home"
              className="duo-btn-secondary inline-flex h-11 items-center px-6 text-sm"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const TABS: { key: TabKey; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "achievements", label: "Achievements" },
    { key: "settings", label: "Settings" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {degradedAi && (
        <div
          role="status"
          className="rounded-2xl border-2 border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-bold text-[#92400E]">{degradedAi}</p>
          <button
            type="button"
            onClick={() => loadData()}
            className="rounded-full border-2 border-[#F59E0B] bg-white px-3.5 py-1 text-xs font-bold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* HERO — Player Card */}
      <div className="duo-card overflow-hidden">
        <div className="relative p-6 sm:p-8 flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className="duo-btn-secondary absolute top-5 right-5 h-9 px-3.5 text-sm cursor-pointer"
          >
            Edit
          </button>

          <div className="relative mb-5">
            <div
              className={`w-[88px] h-[88px] rounded-full bg-[#EFF6FF] flex items-center justify-center ring-2 ring-offset-2 ${avatarRingClass}`}
            >
              <span className="text-2xl font-bold text-[#2563EB] leading-none pt-[1px]">
                {initials}
              </span>
            </div>

            <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center justify-center h-6 px-2.5 rounded-full bg-[#2563EB] text-white text-[11px] font-bold leading-none pt-[1px] tabular-nums border-2 border-white shadow-[0_2px_0_#1D4ED8] whitespace-nowrap">
              Lv. {stats?.level ?? 1}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mb-1">
            {displayName}
          </h1>
          {userProfile?.email &&
            userProfile.email.trim().toLowerCase() !== displayName.trim().toLowerCase() && (
              <p className="text-sm font-medium text-[#64748B] mb-2.5 break-all">
                {userProfile.email}
              </p>
            )}

          <div className="flex items-center justify-center gap-2.5 mb-5 flex-wrap">
            <span
              className={`text-xs font-bold px-3 py-0.5 rounded-full border-2 ${
                level >= 20
                  ? "text-[#B45309] bg-[#FFFBEB] border-[#FCD34D]"
                  : level >= 10
                    ? "text-[#7C3AED] bg-[#F5F3FF] border-[#C4B5FD]"
                    : "text-[#1D4ED8] bg-[#EFF6FF] border-[#93C5FD]"
              }`}
            >
              {level >= 20 ? "Master Scholar" : level >= 10 ? "Senior Scholar" : "Scholar"}
            </span>
            {userProfile?.currentLevel && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]">
                Level {userProfile.currentLevel}
              </span>
            )}
            <span className="text-xs font-semibold text-[#64748B]">
              {userProfile?.createdAt
                ? `Joined ${new Date(userProfile.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })}`
                : "IELTS Candidate"}
            </span>
          </div>

          <div className="w-full max-w-sm">
            <div className="flex justify-between text-xs font-bold text-[#64748B] mb-1.5">
              <span>XP to next level</span>
              <span className="tabular-nums text-[#B45309]">
                {stats?.totalXp.toLocaleString("en-US") ?? 0} / {totalXpTarget.toLocaleString("en-US")}
              </span>
            </div>
            <div className="duo-progress-track">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${xpProgress}%` }}
                transition={{ duration: 0.7, ease: "easeOut", delay: 0.2 }}
                className="h-full rounded-full bg-gradient-to-r from-[#FF9600] to-[#FFC800] duo-progress-shine"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3 flex-wrap justify-center">
            <button
              type="button"
              onClick={handleCheckin}
              disabled={checkinLoading}
              className="duo-btn-primary h-10 px-5 text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {checkinLoading ? "Checking in..." : "Daily check-in"}
            </button>
            <AnimatePresence>
              {checkinResult && (
                <motion.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className={`inline-flex items-center text-xs font-bold px-3 py-1 rounded-full border-2 ${
                    checkinResult.success
                      ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02] shadow-[0_2px_0_#86EFAC]"
                      : "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D] shadow-[0_2px_0_#FDE68A]"
                  }`}
                >
                  {checkinResult.message}
                  {checkinResult.xpEarned && (
                    <span className="ml-1 tabular-nums">
                      +{checkinResult.xpEarned} XP
                    </span>
                  )}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* STATS ROW */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total XP", value: stats?.totalXp.toLocaleString("en-US") ?? "0", accent: "text-[#B45309]" },
          { label: "Streak days", value: String(stats?.currentStreak ?? 0), accent: "text-[#C2410C]" },
          { label: "Tests taken", value: String(stats?.totalTestsCompleted ?? 0), accent: "text-[#2563EB]" },
          { label: "Avg band", value: avgBand ? avgBand.toFixed(1) : "—", accent: "text-[#7C3AED]" },
        ].map((stat) => (
          <div key={stat.label} className="duo-card p-5 text-center">
            <div className={`text-2xl sm:text-3xl font-bold tabular-nums mb-1 ${stat.accent}`}>
              {stat.value}
            </div>
            <div className="text-xs font-bold text-[#64748B]">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* TABS */}
      <div>
        <div className="flex flex-wrap gap-2.5 mb-5">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`h-10 px-4 rounded-full font-bold text-sm border-2 transition-all cursor-pointer ${
                activeTab === tab.key
                  ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:translate-y-[2px] active:shadow-[0_1px_0_#38BDF8]"
                  : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:translate-y-[2px] active:shadow-[0_1px_0_#CBD5E1]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          {activeTab === "overview" && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div className="duo-card p-5 sm:p-6">
                <h2 className="text-base font-bold text-[#0F172A] mb-4">
                  Skill Breakdown
                </h2>
                <div className="space-y-4">
                  {(["Reading", "Listening", "Writing", "Speaking"] as const).map(
                    (skill, idx) => (
                      <SkillProgressBar
                        key={skill}
                        skill={skill}
                        score={
                          skillBandScores[
                            skill.toLowerCase() as keyof typeof skillBandScores
                          ]
                        }
                        delay={0.08 * idx}
                      />
                    )
                  )}
                </div>
              </div>

              <div className="duo-card p-5 sm:p-6">
                <h2 className="text-base font-bold text-[#0F172A] mb-4">
                  Recent Activity
                </h2>

                {xpHistory.length > 0 ? (
                  <div className="relative pl-8 border-l-2 border-[#E2E8F0] ml-2 space-y-0">
                    {xpHistory.slice(0, 8).map((item, idx) => (
                      <div key={item.id} className="relative">
                        <div className="absolute -left-[calc(2rem+7px)] top-4 w-3 h-3 rounded-full bg-[#2563EB] ring-4 ring-white" />
                        <div
                          className={`py-3.5 ${
                            idx < Math.min(xpHistory.length, 8) - 1
                              ? "border-b border-[#E2E8F0]"
                              : ""
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-sm font-bold text-[#0F172A]">
                                {formatXpSource(item.source)}
                              </p>
                              <p className="text-xs font-medium tabular-nums text-[#64748B] mt-0.5">
                                {formatDate(item.createdAt)}
                              </p>
                            </div>
                            <span className="inline-flex items-center text-xs font-bold tabular-nums text-[#15803D] bg-[#F0FDF4] px-2.5 py-0.5 rounded-full border-2 border-[#86EFAC] shrink-0">
                              +{item.amount} XP
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-[#64748B]">
                    <p className="text-sm font-medium">No activity yet. Start learning!</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === "achievements" && (
            <motion.div
              key="achievements"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <div className="duo-card p-5 sm:p-6">
                <div className="flex items-center justify-between mb-5">
                  <h2 className="text-base font-bold text-[#0F172A]">Achievements</h2>
                  <button
                    type="button"
                    onClick={() => router.push("/achievements")}
                    className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                  >
                    View all
                  </button>
                </div>

                {allAchievements.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {allAchievements.map((achievement) => (
                      <div
                        key={achievement.id}
                        className={`duo-card-sm flex flex-col items-center gap-2.5 p-4 text-center ${
                          achievement.isUnlocked
                            ? "!border-[#C4B5FD] !bg-[#F5F3FF]/60 !shadow-[0_3px_0_#DDD6FE]"
                            : "!bg-[#F8FAFC]"
                        }`}
                      >
                        <div
                          className={`w-12 h-12 rounded-[14px] flex items-center justify-center border-2 ${
                            achievement.isUnlocked
                              ? "bg-[#FFFBEB] border-[#FCD34D] text-[#B45309] shadow-[0_2px_0_#FDE68A]"
                              : "bg-white border-[#E2E8F0] text-[#64748B]"
                          }`}
                        >
                          {achievement.isUnlocked ? (
                            <TrophyIcon className="w-5 h-5" />
                          ) : (
                            <LockIcon className="w-5 h-5" />
                          )}
                        </div>
                        <span className="text-xs font-bold text-[#0F172A] text-center leading-snug line-clamp-2">
                          {achievement.title || "Achievement"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : stats?.recentAchievements && stats.recentAchievements.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {stats.recentAchievements.map((achievement, idx) => (
                      <div
                        key={achievement.id || idx}
                        className="duo-card-sm flex flex-col items-center gap-2.5 !border-[#C4B5FD] !bg-[#F5F3FF]/60 !shadow-[0_3px_0_#DDD6FE] p-4 text-center"
                      >
                        <div className="w-12 h-12 rounded-[14px] flex items-center justify-center border-2 bg-[#FFFBEB] border-[#FCD34D] text-[#B45309] shadow-[0_2px_0_#FDE68A]">
                          <TrophyIcon className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-[#0F172A] text-center leading-snug line-clamp-2">
                          {achievement.title || (achievement as any).name || "Achievement"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-[#64748B]">
                    <p className="text-sm font-medium">No achievements unlocked yet.</p>
                    <p className="text-xs mt-1">Keep practicing to earn badges!</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === "settings" && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <div className="duo-card p-5 sm:p-6">
                <h2 className="text-base font-bold text-[#0F172A] mb-5">
                  Profile &amp; Goal Settings
                </h2>
                <div className="space-y-4 max-w-lg">
                  <div>
                    <label
                      htmlFor="profile-display-name"
                      className="block text-sm font-bold text-[#334155] mb-1.5"
                    >
                      Display name
                    </label>
                    <input
                      id="profile-display-name"
                      type="text"
                      maxLength={120}
                      value={displayNameInput ?? baseDisplayName}
                      onChange={(e) => {
                        setDisplayNameInput(e.target.value);
                        setSettingsFeedback(null);
                      }}
                      className="duo-input w-full h-11 px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-email"
                      className="block text-sm font-bold text-[#334155] mb-1.5"
                    >
                      Email
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      value={userProfile?.email ?? ""}
                      disabled
                      className="w-full h-11 rounded-[14px] border-2 border-[#E2E8F0] bg-[#F1F5F9] px-3.5 text-sm font-medium text-[#475569] disabled:text-[#475569] disabled:opacity-100 cursor-not-allowed focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="profile-target-band"
                        className="block text-sm font-bold text-[#334155] mb-1.5"
                      >
                        Target band score
                      </label>
                      <div className="relative">
                        <select
                          id="profile-target-band"
                          value={targetBand}
                          onChange={(e) => {
                            setTargetBand(e.target.value);
                            setSettingsFeedback(null);
                          }}
                          className="duo-input w-full h-11 pl-3.5 pr-9 text-sm font-semibold tabular-nums text-[#0F172A] appearance-none cursor-pointer"
                        >
                          {["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"].map(
                            (v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            )
                          )}
                        </select>
                        <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="profile-daily-minutes"
                        className="block text-sm font-bold text-[#334155] mb-1.5"
                      >
                        Daily study target (minutes)
                      </label>
                      <input
                        id="profile-daily-minutes"
                        type="number"
                        min={5}
                        max={480}
                        step={5}
                        value={dailyMinutes}
                        onChange={(e) => {
                          setDailyMinutes(e.target.value);
                          setDailyMinutesHydrated(true);
                          setSettingsFeedback(null);
                        }}
                        className="duo-input w-full h-11 px-3.5 text-sm font-semibold tabular-nums text-[#0F172A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="profile-current-level"
                        className="block text-sm font-bold text-[#334155] mb-1.5"
                      >
                        Current level
                      </label>
                      <input
                        id="profile-current-level"
                        type="text"
                        placeholder="e.g. B2 or Band 6.0"
                        value={currentLevel}
                        onChange={(e) => {
                          setCurrentLevel(e.target.value);
                          setSettingsFeedback(null);
                        }}
                        className="duo-input w-full h-11 px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="profile-study-focus"
                        className="block text-sm font-bold text-[#334155] mb-1.5"
                      >
                        Study focus
                      </label>
                      <input
                        id="profile-study-focus"
                        type="text"
                        placeholder="e.g. Writing & Speaking"
                        value={studyFocus}
                        onChange={(e) => {
                          setStudyFocus(e.target.value);
                          setSettingsFeedback(null);
                        }}
                        className="duo-input w-full h-11 px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleSaveSettings}
                      disabled={savingSettings}
                      className="duo-btn-primary h-10 px-5 text-sm cursor-pointer disabled:cursor-not-allowed"
                    >
                      {savingSettings ? "Saving..." : "Save changes"}
                    </button>
                    {settingsFeedback && (
                      <span
                        role={settingsFeedback.type === "error" ? "alert" : "status"}
                        className={`inline-flex items-center rounded-full border-2 px-3 py-1 text-xs font-bold ${
                          settingsFeedback.type === "error"
                            ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
                            : "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#86EFAC]"
                        }`}
                      >
                        {settingsFeedback.text}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quick links below tabs */}
        <div className="mt-6 duo-card divide-y-2 divide-[#F1F5F9] overflow-hidden">
          <Link
            href="/settings/memory-privacy"
            className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-[#F8FAFC] transition-colors text-left"
          >
            <span className="text-sm font-bold text-[#0F172A]">
              AI Memory &amp; Privacy Controls
            </span>
            <ChevronRightIcon className="text-[#64748B] shrink-0" />
          </Link>
          <Link
            href="/onboarding"
            className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-[#F8FAFC] transition-colors text-left"
          >
            <span className="text-sm font-bold text-[#0F172A]">
              3-Step Goal &amp; Placement Setup
            </span>
            <ChevronRightIcon className="text-[#64748B] shrink-0" />
          </Link>
          <button
            type="button"
            onClick={() => router.push("/leaderboard")}
            className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
          >
            <span className="text-sm font-bold text-[#0F172A]">Leaderboard</span>
            <ChevronRightIcon className="text-[#64748B] shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => router.push("/analytics")}
            className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-[#F8FAFC] transition-colors text-left cursor-pointer"
          >
            <span className="text-sm font-bold text-[#0F172A]">Analytics</span>
            <ChevronRightIcon className="text-[#64748B] shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}
