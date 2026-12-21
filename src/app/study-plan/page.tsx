"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createStudyGoal, getStudyProgress, deleteStudyGoal } from "@/services/studyPlan";
import { getRecentAnalyticsActivity } from "@/services/analytics";
import { formatBand, scaledPercentToIeltsBand } from "@/lib/attemptDisplay";
import Modal from "@/components/Modal";

type StudyGoal = {
  id: string;
  targetBandScore: number;
  targetDate: string;
  focusSkills: string[];
  studyHoursPerDay: number;
  isActive: boolean;
  createdAt: string;
};

type Progress = {
  goal: StudyGoal;
  current: {
    avgScore: number;
    testsCompleted: number;
    studyTimeHours: number;
  };
  progress: {
    scoreProgress: number;
    timeProgress: number;
    status: "ON_TRACK" | "BEHIND" | "AHEAD";
    adherencePercent?: number;
    completedTasks?: number;
    plannedTasks?: number;
  };
};

type HeatmapDay = {
  key: string;
  label: string;
  count: number;
};

const SKILLS = [
  { id: "reading", label: "Reading" },
  { id: "listening", label: "Listening" },
  { id: "writing", label: "Writing" },
  { id: "speaking", label: "Speaking" },
];

const SKILL_META: Record<string, { label: string; description: string }> = {
  reading: {
    label: "Reading",
    description: "Timed passages, skimming, scanning, and academic comprehension.",
  },
  listening: {
    label: "Listening",
    description: "Multi-speaker conversations, lectures, and detail tracking.",
  },
  writing: {
    label: "Writing",
    description: "Task 1 data summaries and Task 2 structured academic essays.",
  },
  speaking: {
    label: "Speaking",
    description: "Fluency, lexical range, and timed cue-card monologue practice.",
  },
};

const BAND_TICKS = ["5.0", "6.0", "7.0", "8.0", "9.0"];

const SKILL_BADGE_STYLES: Record<string, string> = {
  reading: "bg-[var(--skill-reading-light)] text-[var(--skill-reading)] border-[var(--skill-reading-border)]",
  listening: "bg-[var(--skill-listening-light)] text-[var(--skill-listening)] border-[var(--skill-listening-border)]",
  writing: "bg-[var(--skill-writing-light)] text-[var(--skill-writing)] border-[var(--skill-writing-border)]",
  speaking: "bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] border-[var(--skill-speaking-border)]",
};

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateInput(raw?: string): string {
  if (!raw) return "";
  const isoMatch = /^\d{4}-\d{2}-\d{2}/.exec(raw);
  if (isoMatch) return isoMatch[0];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";
  return toLocalDateKey(parsed);
}

function extractDailyCounts(res: unknown): Record<string, number> {
  const counts: Record<string, number> = {};
  if (!res || typeof res !== "object") return counts;
  const outer = res as { data?: { data?: unknown } & Record<string, unknown> };
  const payload = outer.data?.data ?? outer.data;

  let list: unknown[] = [];
  if (Array.isArray(payload)) {
    list = payload;
  } else if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.activities)) list = obj.activities;
    else if (Array.isArray(obj.days)) list = obj.days;
    else if (Array.isArray(obj.activity)) list = obj.activity;
  }

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const rawDate = record.date ?? record.submittedAt ?? record.createdAt;
    if (typeof rawDate !== "string" || !rawDate.trim()) continue;
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toLocalDateKey(parsed);
    const increment =
      typeof record.count === "number" && Number.isFinite(record.count)
        ? Math.max(0, record.count)
        : 1;
    counts[key] = (counts[key] ?? 0) + increment;
  }

  return counts;
}

function build35DayHeatmap(dailyCounts: Record<string, number>): {
  days: HeatmapDay[];
  activeDays: number;
  maxCount: number;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days: HeatmapDay[] = [];
  let activeDays = 0;
  let maxCount = 0;

  for (let offset = 34; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toLocalDateKey(d);
    const count = dailyCounts[key] ?? 0;
    if (count > 0) {
      activeDays += 1;
      if (count > maxCount) maxCount = count;
    }
    days.push({
      key,
      label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      count,
    });
  }

  return { days, activeDays, maxCount };
}

export default function StudyPlanPage() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [dailyCounts, setDailyCounts] = useState<Record<string, number>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [targetScore, setTargetScore] = useState(7.0);
  const [targetDate, setTargetDate] = useState("");
  const [focusSkills, setFocusSkills] = useState<string[]>(["reading", "listening", "writing", "speaking"]);
  const [studyHours, setStudyHours] = useState(2);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setLoadError(null);
    try {
      const [res, activityRes] = await Promise.all([
        getStudyProgress(),
        getRecentAnalyticsActivity(50).catch(() => null),
      ]);
      const data = (res as any)?.data?.data ?? (res as any)?.data;
      setDailyCounts(extractDailyCounts(activityRes));
      if (data?.goal) {
        setProgress(data);
      } else {
        setProgress(null);
        setShowCreate(true);
      }
    } catch (e) {
      console.error("Failed to load study plan:", e);
      setLoadError("Could not load your study plan. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenEdit() {
    setSaveError(null);
    if (progress?.goal) {
      setTargetScore(progress.goal.targetBandScore ?? 7.0);
      setTargetDate(formatDateInput(progress.goal.targetDate));
      const normalized = (progress.goal.focusSkills ?? [])
        .map((s) => s.toLowerCase())
        .filter((s) => SKILLS.some((item) => item.id === s));
      setFocusSkills(
        normalized.length > 0
          ? Array.from(new Set(normalized))
          : ["reading", "listening", "writing", "speaking"]
      );
      const hrs = Math.round(progress.goal.studyHoursPerDay ?? 2);
      setStudyHours(Math.min(4, Math.max(1, hrs)));
    }
    setShowCreate(true);
  }

  async function handleCreate() {
    if (!targetDate || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await createStudyGoal({
        targetBandScore: targetScore,
        targetDate: targetDate,
        focusSkills: focusSkills,
        studyHoursPerDay: studyHours,
      });
      setShowCreate(false);
      await loadData();
    } catch (e) {
      console.error("Failed to create goal:", e);
      setSaveError("Could not save study plan. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!progress?.goal?.id || deleting) return;
    setDeleting(true);
    setSaveError(null);
    try {
      await deleteStudyGoal(progress.goal.id);
      setShowDeleteModal(false);
      setProgress(null);
      setShowCreate(true);
    } catch (e) {
      console.error("Failed to delete goal:", e);
      setSaveError("Could not delete study plan. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  function toggleSkill(skill: string) {
    setFocusSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  function getDaysRemaining(date: string) {
    const target = new Date(date);
    const now = new Date();
    const diff = target.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  function formatPlanStatus(status?: string | null): string {
    if (!status) return "In Progress";
    const key = status.trim().toUpperCase();
    switch (key) {
      case "AHEAD":
        return "Ahead";
      case "ON_TRACK":
        return "On Track";
      case "BEHIND":
        return "Behind";
      default:
        return status
          .trim()
          .split(/[_\s-]+/)
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
          .join(" ");
    }
  }

  function getStatusBadgeStyle(status?: string | null) {
    switch ((status ?? "").trim().toUpperCase()) {
      case "AHEAD":
        return "bg-[#F0FDF4] text-[#15803D] border-[#86EFAC]";
      case "ON_TRACK":
        return "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]";
      case "BEHIND":
        return "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]";
      default:
        return "bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]";
    }
  }

  const heatmap = useMemo(() => build35DayHeatmap(dailyCounts), [dailyCounts]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="animate-pulse space-y-5">
          <div className="h-8 w-56 bg-[#E2E8F0] rounded-[10px]" />
          <div className="duo-card h-64" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 lg:px-8">
        <div
          role="alert"
          className="rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center shadow-[0_4px_0_#FECDD3] space-y-4"
        >
          <p className="text-sm font-bold text-[#B91C1C]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="duo-btn-primary h-10 px-5 text-sm"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // CREATE NEW PLAN VIEW
  if (showCreate || !progress) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              {progress ? "Edit Study Plan" : "Create Study Plan"}
            </h1>
            <p className="mt-1 text-sm font-medium text-[#64748B]">
              Set your target band score and daily study pace.
            </p>
          </div>
          {progress && (
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="duo-btn-secondary h-10 px-4 text-[13.5px]"
            >
              Cancel
            </button>
          )}
        </div>

        <div className="duo-card max-w-xl p-6 space-y-5">
          {/* Target Score */}
          <div>
            <label
              htmlFor="target-band-slider"
              className="block text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-2"
            >
              Target Band Score
            </label>
            <div className="flex items-center gap-5">
              <div className="text-4xl font-extrabold tabular-nums text-[#2563EB] w-16 shrink-0">
                {targetScore.toFixed(1)}
              </div>
              <div className="flex-1">
                <input
                  id="target-band-slider"
                  type="range"
                  min="5"
                  max="9"
                  step="0.5"
                  value={targetScore}
                  onChange={(e) => setTargetScore(parseFloat(e.target.value))}
                  className="w-full h-3 bg-[#E2E8F0] rounded-full appearance-none cursor-pointer accent-[#2563EB]"
                />
                <div className="flex justify-between mt-1.5 text-[11px] font-bold tabular-nums text-[#64748B]">
                  {BAND_TICKS.map((tick) => (
                    <span key={tick}>{tick}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Target Date */}
          <div>
            <label
              htmlFor="target-deadline-input"
              className="block text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-2"
            >
              Target Deadline
            </label>
            <input
              id="target-deadline-input"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              min={toLocalDateKey(new Date(Date.now() + 24 * 60 * 60 * 1000))}
              className="duo-input w-full h-11 px-3.5 text-sm font-semibold text-[#0F172A]"
            />
          </div>

          {/* Focus Skills */}
          <div>
            <span className="block text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-2">
              Focus Areas
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {SKILLS.map((skill) => {
                const selected = focusSkills.includes(skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => toggleSkill(skill.id)}
                    aria-pressed={selected}
                    className={`h-11 px-4 text-sm font-bold ${
                      selected
                        ? "duo-choice-active text-[#1D4ED8]"
                        : "duo-choice text-[#334155]"
                    }`}
                  >
                    {skill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daily Commitment */}
          <div>
            <span className="block text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-2">
              Daily Commitment
            </span>
            <div className="grid grid-cols-4 gap-2.5">
              {[1, 2, 3, 4].map((hrs) => {
                const selected = studyHours === hrs;
                return (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setStudyHours(hrs)}
                    aria-pressed={selected}
                    className={`h-11 text-sm font-extrabold tabular-nums ${
                      selected
                        ? "duo-choice-active text-[#1D4ED8]"
                        : "duo-choice text-[#334155]"
                    }`}
                  >
                    {hrs}h
                  </button>
                );
              })}
            </div>
          </div>

          {/* Submit */}
          {saveError && (
            <p role="alert" className="text-xs font-bold text-[#B91C1C]">
              {saveError}
            </p>
          )}
          <button
            type="button"
            onClick={handleCreate}
            disabled={saving || !targetDate}
            className="duo-btn-primary w-full h-11 px-5 text-sm"
          >
            {saving
              ? progress
                ? "Saving..."
                : "Creating..."
              : progress
                ? "Save Plan"
                : "Create Plan"}
          </button>
        </div>
      </div>
    );
  }

  // STUDY PLAN DASHBOARD
  const daysRemaining = getDaysRemaining(progress.goal.targetDate);
  const completedTasks = progress.progress.completedTasks ?? progress.current.testsCompleted ?? 0;
  const plannedTasks = progress.progress.plannedTasks;
  const rawAdherence =
    typeof progress.progress.adherencePercent === "number"
      ? progress.progress.adherencePercent
      : typeof plannedTasks === "number" && plannedTasks > 0
        ? Math.round((completedTasks / plannedTasks) * 100)
        : 0;
  const adherence = Math.min(100, Math.max(0, Math.round(rawAdherence)));
  const rawAvgScore = progress.current?.avgScore;
  const hasRealScore =
    typeof rawAvgScore === "number" && Number.isFinite(rawAvgScore) && rawAvgScore > 0;
  const isPercentScore = hasRealScore && rawAvgScore > 9;
  const currentBand = hasRealScore
    ? isPercentScore
      ? scaledPercentToIeltsBand(rawAvgScore)
      : Math.round(rawAvgScore * 2) / 2
    : null;
  const currentDisplay = currentBand != null ? formatBand(currentBand) : "—";
  const progressPercent =
    currentBand != null && progress.goal.targetBandScore > 0
      ? Math.min(100, Math.max(0, (currentBand / progress.goal.targetBandScore) * 100))
      : 0;
  const planStartLabel = progress.goal.createdAt
    ? new Date(progress.goal.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    : null;
  const activeFocusSkills = Array.from(
    new Set(
      (progress.goal.focusSkills ?? [])
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Study Plan
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Track your band progression, daily study rhythm, and priority focus areas.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenEdit}
            className="duo-btn-secondary h-10 px-4 text-[13.5px]"
          >
            Edit Plan
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteModal(true)}
            disabled={deleting}
            className="h-10 px-4 rounded-[14px] text-[13.5px] font-bold text-[#B91C1C] bg-[#FFF1F2] border-2 border-[#FDA4AF] shadow-[0_3px_0_#FECDD3] hover:bg-[#DC2626] hover:text-white hover:border-[#B91C1C] hover:shadow-[0_3px_0_#B91C1C] active:translate-y-[2px] active:shadow-[0_1px_0_#B91C1C] disabled:translate-y-0 disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:shadow-none disabled:opacity-100 disabled:cursor-not-allowed transition-all"
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="duo-card overflow-hidden">
        {/* HEADER: GAP ANALYSIS */}
        <div className="p-5 sm:p-6 border-b-2 border-[#F1F5F9]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Left: Current vs Target */}
            <div className="flex-1 flex items-center gap-6">
              <div
                className="text-center shrink-0"
                title={
                  isPercentScore
                    ? `Estimated from ${Math.round(rawAvgScore)}% average accuracy`
                    : undefined
                }
              >
                <div className="text-xs font-bold text-[#64748B] mb-1">Current</div>
                <div className="text-4xl font-extrabold tabular-nums text-[#0F172A]">
                  {currentDisplay}
                </div>
              </div>

              <div className="flex-1 pt-6">
                <div className="relative">
                  <span
                    className={`absolute -top-8 left-1/2 -translate-x-1/2 inline-flex items-center h-6 px-3 rounded-full border-2 text-[11px] font-extrabold whitespace-nowrap ${getStatusBadgeStyle(progress.progress.status)}`}
                  >
                    {formatPlanStatus(progress.progress.status)}
                  </span>
                  <div className="duo-progress-track">
                    <div
                      className="duo-progress-shine h-full bg-gradient-to-r from-[#58CC02] to-[#1CB0F6] rounded-full transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="text-center shrink-0">
                <div className="text-xs font-bold text-[#2563EB] mb-1">Target</div>
                <div className="text-4xl font-extrabold tabular-nums text-[#2563EB]">
                  {progress.goal.targetBandScore.toFixed(1)}
                </div>
              </div>
            </div>

            {/* Right: Stats Grid */}
            <div className="grid grid-cols-3 gap-3 lg:border-l-2 lg:border-[#F1F5F9] lg:pl-6">
              <div className="duo-card-sm bg-[#F8FAFC] px-4 py-3 text-center">
                <div
                  className={`text-2xl font-extrabold tabular-nums ${
                    daysRemaining < 7 ? "text-[#B91C1C]" : "text-[#B45309]"
                  }`}
                >
                  {daysRemaining}
                  <span className="text-xs font-bold text-[#64748B] ml-0.5">d</span>
                </div>
                <div className="text-xs font-bold text-[#64748B] mt-0.5">Remaining</div>
              </div>
              <div className="duo-card-sm bg-[#F8FAFC] px-4 py-3 text-center">
                <div className="text-2xl font-extrabold tabular-nums text-[#15803D]">
                  {adherence}%
                </div>
                <div className="text-xs font-bold text-[#64748B] mt-0.5">Adherence</div>
                {typeof plannedTasks === "number" && plannedTasks > 0 && (
                  <div className="text-[11px] font-semibold tabular-nums text-[#64748B] mt-0.5">
                    {completedTasks}/{plannedTasks} tasks
                  </div>
                )}
              </div>
              <div className="duo-card-sm bg-[#F8FAFC] px-4 py-3 text-center">
                <div className="text-2xl font-extrabold tabular-nums text-[#2563EB]">
                  {progress.goal.studyHoursPerDay}h
                </div>
                <div className="text-xs font-bold text-[#64748B] mt-0.5">Daily</div>
              </div>
            </div>
          </div>
        </div>

        {/* BODY CONTENT */}
        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* LEFT: HEATMAP */}
          <div className="md:col-span-5 lg:col-span-4 min-w-0">
            <h2 className="text-base font-extrabold text-[#0F172A] mb-4">
              Study Rhythm
            </h2>
            <div className="duo-card-sm bg-[#F8FAFC] p-4">
              {heatmap.activeDays === 0 ? (
                <div className="py-6 px-3 text-center space-y-3">
                  <p className="text-sm font-bold text-[#334155] leading-relaxed">
                    No study activity recorded yet — complete your first practice test to start tracking your rhythm.
                  </p>
                  <Link
                    href="/practice"
                    className="duo-btn-secondary inline-flex items-center justify-center h-9 px-4 text-xs text-[#1D4ED8]"
                  >
                    Start Practicing
                  </Link>
                </div>
              ) : (
                <div className="mx-auto w-full max-w-[320px]">
                  <div className="grid grid-cols-7 gap-1.5">
                    {heatmap.days.map((day) => {
                      const intensity =
                        day.count === 0 || heatmap.maxCount === 0
                          ? 0
                          : day.count / heatmap.maxCount;
                      const sessionText =
                        day.count === 0
                          ? "No activity"
                          : `${day.count} ${day.count === 1 ? "session" : "sessions"}`;
                      return (
                        <div
                          key={day.key}
                          className={`aspect-square rounded-[6px] ${
                            intensity > 0.7
                              ? "bg-[#58CC02]"
                              : intensity > 0.4
                                ? "bg-[#86EFAC]"
                                : intensity > 0
                                  ? "bg-[#DCFCE7]"
                                  : "bg-white border-2 border-[#E2E8F0]"
                          }`}
                          title={`${day.label}: ${sessionText}`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between mt-4">
                    <p className="text-xs font-bold text-[#64748B]">Last 35 Days</p>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B]">
                      <span>Less</span>
                      <div className="flex items-center gap-1">
                        <span className="w-3 h-3 rounded-[4px] bg-white border-2 border-[#E2E8F0]" />
                        <span className="w-3 h-3 rounded-[4px] bg-[#DCFCE7]" />
                        <span className="w-3 h-3 rounded-[4px] bg-[#86EFAC]" />
                        <span className="w-3 h-3 rounded-[4px] bg-[#58CC02]" />
                      </div>
                      <span>More</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Stats (scoped to current plan window) */}
            <div className="mt-4 space-y-2.5">
              <div className="duo-card-sm flex justify-between items-center gap-3 px-4 py-3 bg-[#F8FAFC]">
                <div>
                  <span className="block text-sm font-bold text-[#334155]">Tests Since Plan Start</span>
                  <span className="block text-[11px] font-semibold text-[#64748B]">
                    {planStartLabel ? `Since ${planStartLabel}` : "Current plan window"}
                  </span>
                </div>
                <span className="text-sm font-extrabold tabular-nums text-[#2563EB] shrink-0">
                  {progress.current.testsCompleted}
                </span>
              </div>
              <div className="duo-card-sm flex justify-between items-center gap-3 px-4 py-3 bg-[#F8FAFC]">
                <div>
                  <span className="block text-sm font-bold text-[#334155]">Study Hours Since Plan Start</span>
                  <span className="block text-[11px] font-semibold text-[#64748B]">
                    {planStartLabel ? `Since ${planStartLabel}` : "Current plan window"}
                  </span>
                </div>
                <span className="text-sm font-extrabold tabular-nums text-[#15803D] shrink-0">
                  {progress.current.studyTimeHours.toFixed(1)}h
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT: FOCUS SKILLS */}
          <div className="md:col-span-7 lg:col-span-8 min-w-0">
            <h2 className="text-base font-extrabold text-[#0F172A] mb-4">
              Focus Skills
            </h2>

            {activeFocusSkills.length > 0 ? (
              <div className="space-y-3">
                {activeFocusSkills.map((skillKey) => {
                  const meta = SKILL_META[skillKey] ?? {
                    label: skillKey.charAt(0).toUpperCase() + skillKey.slice(1),
                    description: "Build fluency and accuracy with targeted IELTS practice.",
                  };
                  const badgeStyle =
                    SKILL_BADGE_STYLES[skillKey] ||
                    "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]";
                  return (
                    <div
                      key={skillKey}
                      className="duo-card-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#F8FAFC]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span
                            className={`inline-flex items-center h-6 px-2.5 text-xs font-extrabold rounded-full border-2 ${badgeStyle}`}
                          >
                            {meta.label}
                          </span>
                          <h3 className="text-sm font-extrabold text-[#0F172A]">
                            IELTS {meta.label} Practice
                          </h3>
                        </div>
                        <p className="text-xs font-medium text-[#64748B] mt-1.5">
                          {meta.description}
                        </p>
                      </div>
                      <Link
                        href={`/practice/${skillKey}`}
                        className="duo-btn-secondary inline-flex items-center justify-center h-9 px-4 text-xs text-[#1D4ED8] shrink-0"
                      >
                        Practice
                      </Link>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="duo-card-sm bg-[#F8FAFC] p-6 text-center space-y-3">
                <p className="text-sm font-bold text-[#334155]">
                  No focus skills selected yet.
                </p>
                <button
                  type="button"
                  onClick={handleOpenEdit}
                  className="duo-btn-secondary h-9 px-4 text-xs text-[#1D4ED8]"
                >
                  Choose Focus Skills
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={showDeleteModal}
        onClose={() => !deleting && setShowDeleteModal(false)}
        title="Delete Study Plan"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              disabled={deleting}
              className="duo-btn-secondary h-10 px-4 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
              className="h-10 px-4 rounded-[14px] text-sm font-bold text-white bg-[#DC2626] border-2 border-[#B91C1C] shadow-[0_3px_0_#991B1B] hover:bg-[#B91C1C] active:translate-y-[2px] active:shadow-[0_1px_0_#991B1B] disabled:opacity-60 transition-all"
            >
              {deleting ? "Deleting..." : "Delete Plan"}
            </button>
          </>
        }
      >
        <p className="text-sm font-medium text-[#475569] leading-relaxed">
          Are you sure you want to delete this study plan? Your completed tests and scores will remain saved.
        </p>
      </Modal>
    </div>
  );
}
