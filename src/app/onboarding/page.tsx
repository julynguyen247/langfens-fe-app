"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getPlacementStatus, startAttempt } from "@/services/attempts";
import { getPublicExams } from "@/services/exams";
import { isProvisionalPlacementStatus, finalPlacementLevel } from "@/lib/placementStatus";
import { updateMeProfile } from "@/services/auth";
import { createStudyGoal, getActiveStudyGoal } from "@/services/studyPlan";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useUserStore } from "@/stores/userStore";

type PlacementSummary = {
  completed: boolean;
  provisional?: boolean;
  band?: number | null;
  level?: string | null;
  attemptId?: string | null;
  examId?: string | null;
};

const SKILL_OPTIONS = [
  { id: "reading", label: "Reading", hint: "Academic passages & question types" },
  { id: "listening", label: "Listening", hint: "Section 1-4 audio accuracy" },
  { id: "writing", label: "Writing", hint: "Task 1 charts & Task 2 essays" },
  { id: "speaking", label: "Speaking", hint: "Fluency, pronunciation & Part 1-3" },
] as const;

const LEVEL_OPTIONS = [
  { value: "B1", label: "B1 — Foundation (Band 4.5 - 5.5)" },
  { value: "B2", label: "B2 — Upper Intermediate (Band 6.0 - 6.5)" },
  { value: "C1", label: "C1 — Advanced (Band 7.0 - 7.5)" },
  { value: "C2", label: "C2 — Mastery (Band 8.0+)" },
] as const;

const ONBOARDING_STEPS = [
  { id: 1 as const, label: "1. Goal & Pace" },
  { id: 2 as const, label: "2. Level" },
  { id: 3 as const, label: "3. Daily Focus" },
];

function getTodayLocalIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultTargetDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 90);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseLocalIsoDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(y, m - 1, day);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatReadableLocalDate(iso: string): string {
  const parsed = parseLocalIsoDate(iso);
  if (!parsed) return iso;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatDateTimelineHint(iso: string): string | null {
  const target = parseLocalIsoDate(iso);
  if (!target) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) return "This date is in the past — pick a future exam date.";
  if (diffDays === 0) return "Exam day is today.";
  if (diffDays < 14) return `In ${diffDays} ${diffDays === 1 ? "day" : "days"}.`;
  const weeks = Math.round(diffDays / 7);
  return `About ${weeks} ${weeks === 1 ? "week" : "weeks"} away.`;
}

const DAILY_MINUTE_PRESETS = [20, 30, 45, 60, 90, 120, 180, 240] as const;

const VALID_SKILL_IDS = new Set<string>(SKILL_OPTIONS.map((s) => s.id));

function parseFocusSkillsFromString(raw?: string | null): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,&/]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => VALID_SKILL_IDS.has(s))
    )
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const user = useUserStore((s) => s.user);
  const fetchUser = useUserStore((s) => s.fetchUser);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [placementDegraded, setPlacementDegraded] = useState<string | null>(null);

  const [targetBand, setTargetBand] = useState<string>("7.0");
  const [targetDate, setTargetDate] = useState<string>(() => defaultTargetDate());
  const [dailyMinutes, setDailyMinutes] = useState<number>(45);

  const [placement, setPlacement] = useState<PlacementSummary>({ completed: false });
  const [levelMode, setLevelMode] = useState<"placement" | "self">("self");
  const [currentLevel, setCurrentLevel] = useState<string>("B2");

  const [focusSkills, setFocusSkills] = useState<string[]>([
    "reading",
    "listening",
    "writing",
    "speaking",
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [startingPlacement, setStartingPlacement] = useState(false);
  const [placementStartError, setPlacementStartError] = useState<string | null>(null);
  const setAttempt = useAttemptStore((s) => s.setAttempt);

  const loadOnboardingState = useCallback(async () => {
    setLoadingInit(true);
    setInitError(null);
    setPlacementDegraded(null);

    const [userRes, goalRes, placementRes] = await Promise.allSettled([
      fetchUser(true),
      getActiveStudyGoal(),
      getPlacementStatus(),
    ]);

    const loadedUser = userRes.status === "fulfilled" ? userRes.value : null;
    let hasUserDailyMinutes = false;
    let hasGoalFocusSkills = false;

    if (loadedUser) {
      if (typeof loadedUser.targetBand === "number" && loadedUser.targetBand >= 5) {
        setTargetBand(loadedUser.targetBand.toFixed(1));
      }
      if (loadedUser.currentLevel) {
        setCurrentLevel(loadedUser.currentLevel);
      }
      if (typeof loadedUser.dailyMinutes === "number" && loadedUser.dailyMinutes > 0) {
        setDailyMinutes(loadedUser.dailyMinutes);
        hasUserDailyMinutes = true;
      }
    }

    if (goalRes.status === "fulfilled") {
      const g = (goalRes.value as any)?.data?.data ?? (goalRes.value as any)?.data;
      if (g && typeof g.targetBandScore === "number") {
        setTargetBand(g.targetBandScore.toFixed(1));
      }
      if (g?.targetDate) {
        const match = /^\d{4}-\d{2}-\d{2}/.exec(String(g.targetDate));
        if (match) setTargetDate(match[0]);
      }
      if (
        !hasUserDailyMinutes &&
        typeof g?.studyHoursPerDay === "number" &&
        Number.isFinite(g.studyHoursPerDay) &&
        g.studyHoursPerDay > 0
      ) {
        setDailyMinutes(Math.round(g.studyHoursPerDay * 60));
      }
      if (Array.isArray(g?.focusSkills) && g.focusSkills.length > 0) {
        const normalized: string[] = Array.from(
          new Set<string>(
            (g.focusSkills as unknown[])
              .map((s) => String(s).trim().toLowerCase())
              .filter((s) => VALID_SKILL_IDS.has(s))
          )
        );
        if (normalized.length > 0) {
          setFocusSkills(normalized);
          hasGoalFocusSkills = true;
        }
      }
    }

    if (!hasGoalFocusSkills && loadedUser?.studyFocus) {
      const parsed = parseFocusSkillsFromString(loadedUser.studyFocus);
      if (parsed.length > 0) {
        setFocusSkills(parsed);
      }
    }

    if (placementRes.status === "fulfilled") {
      const p = (placementRes.value as any)?.data?.data ?? (placementRes.value as any)?.data;
      const isDone = Boolean(
        p?.hasCompletedPlacement ?? p?.completed ?? p?.isCompleted ?? p?.band
      );
      const provisional = isProvisionalPlacementStatus(p);
      setPlacement({
        completed: isDone,
        provisional,
        band: typeof p?.band === "number" ? p.band : null,
        level: typeof p?.level === "string" ? p.level : null,
        attemptId: typeof p?.attemptId === "string" ? p.attemptId : null,
        examId: typeof p?.examId === "string" ? p.examId : null,
      });
      if (isDone) {
        const assessedLevel = finalPlacementLevel(p);
        if (assessedLevel) setCurrentLevel(assessedLevel);
        setLevelMode("placement");
      }
    } else {
      setPlacementDegraded(
        "Placement status check is unavailable right now — you can select your current level manually or run Placement later."
      );
    }

    if (userRes.status === "rejected" && goalRes.status === "rejected") {
      setInitError("Could not load your account preferences. Please retry.");
    }

    setLoadingInit(false);
  }, [fetchUser]);

  useEffect(() => {
    void loadOnboardingState();
  }, [loadOnboardingState]);

  const toggleSkill = (skillId: string) => {
    setFocusSkills((prev) => {
      if (prev.includes(skillId)) {
        return prev.length > 1 ? prev.filter((s) => s !== skillId) : prev;
      }
      return [...prev, skillId];
    });
  };

  const studyFocusSummary = useMemo(
    () =>
      focusSkills
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(", "),
    [focusSkills]
  );

  const todayIso = useMemo(() => getTodayLocalIso(), []);
  const dateTimelineHint = useMemo(() => formatDateTimelineHint(targetDate), [targetDate]);
  const formattedTargetDate = useMemo(
    () => formatReadableLocalDate(targetDate),
    [targetDate]
  );
  const levelSummaryLabel = useMemo(() => {
    if (levelMode === "placement") {
      if (placement.completed && placement.level) {
        return `${placement.level} (Placement${placement.provisional ? ", provisional" : ""})`;
      }
      return "Placement diagnostic";
    }
    return currentLevel;
  }, [levelMode, placement.completed, placement.level, placement.provisional, currentLevel]);

  const handleFinish = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    const parsedBand = Number.parseFloat(targetBand);
    const hoursPerDay = Math.min(4, Math.max(1, Math.round(dailyMinutes / 60) || 1));

    try {
      // The page may have loaded before a late grading response. Only persist a
      // finalized placement-derived level; retain the user's existing/self-selected
      // level when the diagnostic result remains provisional.
      let finalizedLevel = placement.provisional ? null : placement.level;
      if (levelMode === "placement" && placement.completed) {
        try {
          const latest = await getPlacementStatus();
          const raw = (latest as any)?.data?.data ?? (latest as any)?.data;
          finalizedLevel = finalPlacementLevel(raw);
        } catch { /* retain the latest previously verified final level */ }
      }
      await Promise.all([
        updateMeProfile({
          targetBand: Number.isFinite(parsedBand) ? parsedBand : 7.0,
          currentLevel:
            levelMode === "placement" && finalizedLevel
              ? finalizedLevel
              : currentLevel,
          studyFocus: studyFocusSummary,
          dailyMinutes,
          onboardingCompleted: true,
        }),
        createStudyGoal({
          targetBandScore: Number.isFinite(parsedBand) ? parsedBand : 7.0,
          targetDate,
          focusSkills,
          studyHoursPerDay: hoursPerDay,
        }),
      ]);
      setCompleted(true);
    } catch {
      setSubmitError(
        "Could not save your onboarding setup to the server. Your inputs are preserved — please retry."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInit) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 animate-pulse space-y-6">
        <div className="h-8 w-60 rounded-xl bg-[var(--border)]" />
        <div className="h-80 rounded-[2rem] border-[3px] border-[var(--border)] bg-white" />
      </div>
    );
  }

  if (initError && !user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div
          role="alert"
          className="rounded-[2rem] border-[3px] border-[#FDA4AF] bg-white p-7 text-center space-y-4"
        >
          <h1 className="text-2xl font-extrabold text-[var(--foreground)]">
            Setup temporarily unavailable
          </h1>
          <p className="text-sm text-[var(--text-body)]">{initError}</p>
          <button
            type="button"
            onClick={() => void loadOnboardingState()}
            className="inline-flex h-11 items-center rounded-full border-2 border-[var(--primary-hover)] bg-[var(--primary)] px-6 text-sm font-bold text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const handleStartPlacement = async () => {
    if (startingPlacement) return;
    setStartingPlacement(true);
    setPlacementStartError(null);
    try {
      let examId = placement.examId ?? null;
      if (!examId) {
        const examsRes = await getPublicExams(1, 50, { category: "PLACEMENT" });
        const raw = (examsRes as any)?.data?.data ?? (examsRes as any)?.data ?? examsRes;
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
        const match = list.find(
          (e: any) =>
            String(e?.category ?? "").toUpperCase() === "PLACEMENT" ||
            String(e?.slug ?? "").toLowerCase().includes("placement")
        );
        examId = match?.id ?? null;
      }
      if (!examId) {
        router.push("/home");
        return;
      }
      const res = await startAttempt(examId);
      const payload = (res as any)?.data?.data ?? (res as any)?.data ?? res;
      const attemptId = payload?.attemptId ?? payload?.id;
      if (!attemptId) throw new Error("Missing attemptId");
      setAttempt(payload);
      router.push(`/placement/${attemptId}`);
    } catch {
      setPlacementStartError("Unable to start the placement test right now. Please try again.");
    } finally {
      setStartingPlacement(false);
    }
  };

  if (completed) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-8 pb-24 sm:px-6 sm:py-12">
        <div className="rounded-[2rem] border-[3px] border-[#93C5FD] bg-white p-8 text-center space-y-5">
          <span className="inline-flex items-center rounded-full border-2 border-[#86EFAC] bg-[#F0FDF4] px-3.5 py-1 text-xs font-bold text-[#15803D]">
            Setup Complete
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--foreground)]">
            Your IELTS Study Plan is ready
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-body)]">
            Target Band <span className="font-bold text-[var(--primary)]">{targetBand}</span> ·{" "}
            {dailyMinutes} min/day · Focus: <span className="font-bold">{studyFocusSummary}</span>
          </p>
          {placementStartError && (
            <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
              {placementStartError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {levelMode === "placement" && !placement.completed ? (
              <button
                type="button"
                disabled={startingPlacement}
                onClick={() => void handleStartPlacement()}
                className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[var(--primary-hover)] bg-[var(--primary)] px-6 text-sm font-bold text-white cursor-pointer disabled:opacity-60"
              >
                {startingPlacement ? "Starting Placement..." : "Start Placement Test"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/home")}
                className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[var(--primary-hover)] bg-[var(--primary)] px-6 text-sm font-bold text-white cursor-pointer"
              >
                Go to Dashboard
              </button>
            )}
            <Link
              href="/study-plan"
              className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[var(--border)] bg-white px-6 text-sm font-bold text-[var(--foreground)]"
            >
              View Study Plan
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6 pb-24 sm:px-6 sm:py-10 space-y-6">
      {/* Header & Step Progress */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-[var(--primary)]">
              Step {step} of 3
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--foreground)]">
              Personalize your IELTS path
            </h1>
          </div>
          <Link
            href="/home"
            className="whitespace-nowrap shrink-0 inline-flex min-h-[36px] items-center rounded-full px-2 text-xs sm:text-sm font-bold text-[var(--text-muted)] hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
          >
            Skip for now
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2" aria-label="Onboarding steps">
          {ONBOARDING_STEPS.map((s) => {
            const isCurrent = s.id === step;
            const isCompleted = s.id < step;
            const bar = (
              <span
                aria-hidden="true"
                className={`block h-2.5 w-full rounded-full transition-colors ${
                  s.id <= step ? "bg-[var(--primary)]" : "bg-[var(--border)]"
                }`}
              />
            );
            if (isCompleted) {
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep(s.id)}
                  className="group flex flex-col gap-1.5 rounded-xl p-1 -m-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/50 disabled:cursor-not-allowed"
                >
                  {bar}
                  <span className="text-[11px] sm:text-xs font-bold text-[var(--primary)] group-hover:underline truncate">
                    {s.label}
                  </span>
                </button>
              );
            }
            return (
              <div
                key={s.id}
                aria-current={isCurrent ? "step" : undefined}
                className="flex flex-col gap-1.5 p-1 -m-1"
              >
                {bar}
                <span
                  className={`text-[11px] sm:text-xs truncate ${
                    isCurrent
                      ? "font-bold text-[var(--foreground)]"
                      : "font-semibold text-[var(--text-muted)]"
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 sm:p-8 space-y-6">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-[var(--foreground)]">
                1. Set your target band &amp; schedule
              </h2>
              <p className="mt-1 text-sm text-[var(--text-body)]">
                Pick your goal band and daily pace — you can change these anytime.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-bold text-[#334155]">
                Target IELTS Band
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {["5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"].map((band) => (
                  <button
                    key={band}
                    type="button"
                    aria-pressed={targetBand === band}
                    onClick={() => setTargetBand(band)}
                    className={`h-11 rounded-full border-2 text-sm font-bold tabular-nums cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/50 ${
                      targetBand === band
                        ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[var(--border)] bg-white text-[#334155] hover:border-[#93C5FD]"
                    }`}
                  >
                    Band {band}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Not sure yet? Band 6.5–7.0 is the most common target for study or work.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="onboarding-target-date"
                  className="block text-sm font-bold text-[#334155] mb-1.5"
                >
                  Target exam date
                </label>
                <input
                  id="onboarding-target-date"
                  type="date"
                  min={todayIso}
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="duo-input h-11 w-full px-3.5 text-sm font-semibold text-[#0F172A]"
                />
                {dateTimelineHint && (
                  <p className="mt-1.5 text-xs font-medium text-[var(--text-muted)]">
                    {dateTimelineHint}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="onboarding-daily-minutes"
                  className="block text-sm font-bold text-[#334155] mb-1.5"
                >
                  Daily study commitment
                </label>
                <select
                  id="onboarding-daily-minutes"
                  value={dailyMinutes}
                  onChange={(e) => setDailyMinutes(Number(e.target.value))}
                  className="duo-input h-11 w-full px-3.5 text-sm font-semibold text-[#0F172A]"
                >
                  {Array.from(new Set([...DAILY_MINUTE_PRESETS, dailyMinutes]))
                    .sort((a, b) => a - b)
                    .map((mins) => (
                      <option key={mins} value={mins}>
                        {mins} min / day
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-[var(--foreground)]">
                2. Current level &amp; placement check
              </h2>
              <p className="mt-1 text-sm text-[var(--text-body)]">
                Take our 4-skill placement diagnostic or select your current approximate level.
              </p>
            </div>

            {placementDegraded && (
              <div
                role="status"
                className="rounded-2xl border-2 border-[#FCD34D] bg-[#FFFBEB] p-4 flex flex-wrap items-center justify-between gap-2"
              >
                <p className="text-xs font-bold text-[#92400E]">{placementDegraded}</p>
                <button
                  type="button"
                  onClick={() => void loadOnboardingState()}
                  className="rounded-full border-2 border-[#F59E0B] bg-white px-3 py-1 text-xs font-bold text-[#92400E] cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                aria-pressed={levelMode === "placement"}
                onClick={() => setLevelMode("placement")}
                className={`rounded-2xl border-2 p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/50 ${
                  levelMode === "placement"
                    ? "border-[#2563EB] bg-[#EFF6FF]"
                    : "border-[var(--border)] bg-white hover:border-[#93C5FD]"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      levelMode === "placement"
                        ? "border-[#2563EB] bg-white"
                        : "border-[#CBD5E1] bg-white"
                    }`}
                  >
                    {levelMode === "placement" && (
                      <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[var(--foreground)]">
                        4-Skill Placement Diagnostic
                      </span>
                      <span className="rounded-full border border-[#93C5FD] bg-white px-2.5 py-0.5 text-xs font-bold text-[#1D4ED8]">
                        {placement.completed
                          ? `${placement.provisional ? "Provisional" : "Completed"}${placement.band ? ` (Band ${placement.band})` : ""}`
                          : "Recommended"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-body)]">
                      {placement.completed
                        ? placement.provisional
                          ? "Your submitted Placement is still being graded. The study plan will use updated results; provisional level is not saved as final."
                          : `Detected level: ${placement.level || "Assessed"}. We will align your study plan to this baseline.`
                        : "Quick ~10–15 min 4-skill check right after setup to personalize your starting level."}
                    </p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={levelMode === "self"}
                onClick={() => setLevelMode("self")}
                className={`rounded-2xl border-2 p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/50 ${
                  levelMode === "self"
                    ? "border-[#2563EB] bg-[#EFF6FF]"
                    : "border-[var(--border)] bg-white hover:border-[#93C5FD]"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      levelMode === "self"
                        ? "border-[#2563EB] bg-white"
                        : "border-[#CBD5E1] bg-white"
                    }`}
                  >
                    {levelMode === "self" && (
                      <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[var(--foreground)]">
                      Select my current level manually
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-body)]">
                      Start practicing right away using your estimated IELTS band.
                    </p>
                  </div>
                </div>
              </button>
            </div>

            {levelMode === "self" && (
              <div className="space-y-2 pt-1">
                <label
                  htmlFor="onboarding-level"
                  className="block text-sm font-bold text-[#334155]"
                >
                  Estimated current level
                </label>
                <select
                  id="onboarding-level"
                  value={currentLevel}
                  onChange={(e) => setCurrentLevel(e.target.value)}
                  className="duo-input h-11 w-full px-3.5 text-sm font-semibold text-[#0F172A]"
                >
                  {LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-xl font-bold text-[var(--foreground)]">
                3. Choose your daily study focus
              </h2>
              <p className="mt-1 text-sm text-[var(--text-body)]">
                Select at least one IELTS skill to prioritize in your daily tasks.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SKILL_OPTIONS.map((skill) => {
                const selected = focusSkills.includes(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSkill(skill.id)}
                    className={`rounded-2xl border-2 p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/50 ${
                      selected
                        ? "border-[#2563EB] bg-[#EFF6FF]"
                        : "border-[var(--border)] bg-white hover:border-[#93C5FD]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[var(--foreground)]">
                        {skill.label}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          selected ? "text-[#1D4ED8]" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {selected ? "Selected" : "Tap to add"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-body)]">{skill.hint}</p>
                  </button>
                );
              })}
            </div>

            {focusSkills.length === 1 && (
              <p className="text-xs font-medium text-[var(--text-muted)]">
                Keep at least 1 skill selected for your daily plan.
              </p>
            )}

            <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--background)] p-4 space-y-1 text-xs sm:text-sm text-[var(--text-body)]">
              <p className="font-bold text-[var(--foreground)]">Summary</p>
              <p>
                Target Band <span className="font-bold">{targetBand}</span> by{" "}
                <span className="font-bold">{formattedTargetDate}</span> ·{" "}
                <span className="font-bold">{dailyMinutes} min/day</span> · Level:{" "}
                <span className="font-bold">{levelSummaryLabel}</span> · Focus:{" "}
                <span className="font-bold">{studyFocusSummary}</span>
              </p>
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-xs sm:text-sm font-bold text-[#B91C1C]"
              >
                {submitError}
              </div>
            )}
          </div>
        )}

        {/* Step Navigation */}
        <div className="flex items-center justify-between gap-3 pt-4 border-t-2 border-[var(--border-light)]">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              disabled={submitting}
              className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[var(--border)] bg-white px-6 text-sm font-bold text-[#334155] hover:border-[var(--primary)] hover:text-[var(--primary)] cursor-pointer"
            >
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-7 text-sm font-bold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleFinish()}
              disabled={submitting || focusSkills.length === 0}
              className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-7 text-sm font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? "Saving setup..." : "Complete Setup"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
