"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getPlacementStatus } from "@/services/attempts";
import { updateMeProfile } from "@/services/auth";
import { createStudyGoal, getActiveStudyGoal } from "@/services/studyPlan";
import { useUserStore } from "@/stores/userStore";

type PlacementSummary = {
  completed: boolean;
  band?: number | null;
  level?: string | null;
  attemptId?: string | null;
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

function defaultTargetDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 90);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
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
      setPlacement({
        completed: isDone,
        band: typeof p?.band === "number" ? p.band : null,
        level: typeof p?.level === "string" ? p.level : null,
        attemptId: typeof p?.attemptId === "string" ? p.attemptId : null,
      });
      if (isDone && typeof p?.level === "string" && p.level) {
        setCurrentLevel(p.level);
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

  const handleFinish = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    const parsedBand = Number.parseFloat(targetBand);
    const hoursPerDay = Math.min(4, Math.max(1, Math.round(dailyMinutes / 60) || 1));

    try {
      await Promise.all([
        updateMeProfile({
          targetBand: Number.isFinite(parsedBand) ? parsedBand : 7.0,
          currentLevel:
            levelMode === "placement" && placement.level
              ? placement.level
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

  if (completed) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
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
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {levelMode === "placement" && !placement.completed ? (
              <Link
                href="/placement"
                className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[var(--primary-hover)] bg-[var(--primary)] px-6 text-sm font-bold text-white"
              >
                Start Placement Test
              </Link>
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
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6">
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
            className="text-xs sm:text-sm font-bold text-[var(--text-muted)] hover:text-[var(--primary)]"
          >
            Skip for now
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2" aria-label="Onboarding steps">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-2.5 rounded-full transition-colors ${
                s <= step ? "bg-[var(--primary)]" : "bg-[var(--border)]"
              }`}
            />
          ))}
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
                We use this to calibrate weekly test targets and study plan adherence.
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
                    onClick={() => setTargetBand(band)}
                    className={`h-11 rounded-full border-2 text-sm font-bold tabular-nums cursor-pointer transition-colors ${
                      targetBand === band
                        ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[var(--border)] bg-white text-[#334155] hover:border-[#93C5FD]"
                    }`}
                  >
                    Band {band}
                  </button>
                ))}
              </div>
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
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="duo-input h-11 w-full px-3.5 text-sm font-semibold text-[#0F172A]"
                />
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
                onClick={() => setLevelMode("placement")}
                className={`rounded-2xl border-2 p-4 text-left transition-colors cursor-pointer ${
                  levelMode === "placement"
                    ? "border-[#2563EB] bg-[#EFF6FF]"
                    : "border-[var(--border)] bg-white hover:border-[#93C5FD]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--foreground)]">
                    4-Skill Placement Diagnostic
                  </span>
                  <span className="rounded-full border border-[#93C5FD] bg-white px-2.5 py-0.5 text-xs font-bold text-[#1D4ED8]">
                    {placement.completed
                      ? `Completed${placement.band ? ` (Band ${placement.band})` : ""}`
                      : "Recommended"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-body)]">
                  {placement.completed
                    ? `Detected level: ${placement.level || "Assessed"}. We will align your study plan to this baseline.`
                    : "Finish onboarding, then launch the timed 4-skill diagnostic immediately."}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setLevelMode("self")}
                className={`rounded-2xl border-2 p-4 text-left transition-colors cursor-pointer ${
                  levelMode === "self"
                    ? "border-[#2563EB] bg-[#EFF6FF]"
                    : "border-[var(--border)] bg-white hover:border-[#93C5FD]"
                }`}
              >
                <div className="text-sm font-bold text-[var(--foreground)]">
                  Select my current level manually
                </div>
                <p className="mt-1 text-xs text-[var(--text-body)]">
                  Start practicing right away using your estimated IELTS band.
                </p>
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
                    className={`rounded-2xl border-2 p-4 text-left transition-colors cursor-pointer ${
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

            <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--background)] p-4 space-y-1 text-xs sm:text-sm text-[var(--text-body)]">
              <p className="font-bold text-[var(--foreground)]">Summary</p>
              <p>
                Target Band <span className="font-bold">{targetBand}</span> by{" "}
                <span className="font-bold">{targetDate}</span> ·{" "}
                <span className="font-bold">{dailyMinutes} min/day</span> · Focus:{" "}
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
