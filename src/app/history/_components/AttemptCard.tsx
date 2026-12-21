"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ATTEMPT_SKILL_LABEL,
  bandDescriptor,
  cefrForBand,
  effectiveBand,
  examTypeLabel,
  formatAttemptDate,
  formatBand,
  formatDuration,
  normaliseStatus,
  type AttemptRecord,
  type AttemptSkillKey,
} from "@/lib/attemptDisplay";
import { relativeAttemptTime } from "../_lib/filters";

export interface AttemptCardProps {
  attempt: AttemptRecord;
  source: AttemptSkillKey;
  index: number;
}

const SKILL_PILL: Record<AttemptSkillKey, string> = {
  reading: "bg-[var(--skill-reading-light)] text-[var(--skill-reading)] border-[var(--skill-reading-border)]",
  listening: "bg-[var(--skill-listening-light)] text-[var(--skill-listening)] border-[var(--skill-listening-border)]",
  writing: "bg-[var(--skill-writing-light)] text-[var(--skill-writing)] border-[var(--skill-writing-border)]",
  speaking: "bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] border-[var(--skill-speaking-border)]",
  placement: "bg-[#EEF2FF] text-[#4338CA] border-[#A5B4FC]",
};

const STATUS_STYLE: Record<string, string> = {
  graded: "bg-[#F0FDF4] text-[#15803D] border-[#86EFAC]",
  submitted: "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]",
  in_progress: "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]",
  expired: "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]",
  unknown: "bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]",
};

export function AttemptCard({ attempt, source, index }: AttemptCardProps) {
  const router = useRouter();
  const status = normaliseStatus(attempt.status);
  const band = effectiveBand(attempt);
  const pillStyle = SKILL_PILL[source] ?? SKILL_PILL.reading;
  const statusStyle = STATUS_STYLE[status.key] ?? STATUS_STYLE.unknown;
  const cefr =
    source === "placement" && attempt.placementLevel
      ? attempt.placementLevel
      : cefrForBand(band);
  const descriptor = bandDescriptor(band);
  const examType = examTypeLabel(attempt.examType, source);

  const href =
    source === "placement"
      ? `/placement/${attempt.id}/result`
      : source === "reading"
        ? `/attempts/${attempt.id}`
        : source === "listening"
          ? `/attempts/${attempt.id}?source=attempt`
          : `/attempts/${attempt.id}?source=${source}`;

  const handleClick = () => {
    if (status.key === "in_progress") {
      if (source === "placement" || attempt.skill === "placement") {
        router.push(`/placement/${attempt.id}`);
        return;
      }
      router.push(`/do-test/${attempt.skill ?? "reading"}/${attempt.id}`);
      return;
    }
    router.push(href);
  };

  const showAccuracy =
    (source === "reading" || source === "listening") &&
    typeof attempt.correctCount === "number" &&
    typeof attempt.totalQuestions === "number" &&
    attempt.totalQuestions > 0;

  const displayDate = attempt.finishedAt ?? attempt.startedAt;
  const relLabel = relativeAttemptTime(displayDate);
  const datePrefix = !attempt.finishedAt && attempt.startedAt ? "Started " : "";

  const stagger = Math.min(index * 0.03, 0.3);

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: stagger, ease: "easeOut" }}
      className="duo-card-interactive w-full text-left p-5 cursor-pointer"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Left cluster */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className={`inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-bold border-2 ${pillStyle}`}
            >
              {ATTEMPT_SKILL_LABEL[source]}
            </span>
            <span
              className={`inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-bold border-2 ${statusStyle}`}
            >
              {status.label}
            </span>
            {band != null && cefr !== "—" && (
              <span className="inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-bold border-2 bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]">
                CEFR {cefr}
              </span>
            )}
            {examType && (
              <span className="inline-flex items-center h-6 px-2.5 rounded-full text-[11px] font-bold border-2 bg-white text-[#64748B] border-[#E2E8F0]">
                {examType}
              </span>
            )}
          </div>

          <h3 className="text-base font-bold text-[#0F172A] truncate">
            {attempt.examTitle || "Untitled attempt"}
          </h3>

          <div className="mt-1 flex items-center gap-2 text-xs text-[#64748B] tabular-nums">
            <span>
              {datePrefix}
              {formatAttemptDate(displayDate)}
            </span>
            {relLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{relLabel}</span>
              </>
            )}
          </div>
        </div>

        {/* Middle: accuracy / duration */}
        <div className="flex items-center gap-5 sm:gap-6">
          {showAccuracy && (
            <div className="text-left sm:text-right">
              <p className="text-base font-bold tabular-nums text-[#0F172A]">
                {attempt.correctCount}/{attempt.totalQuestions}
              </p>
              <p className="text-xs text-[#64748B]">Correct</p>
            </div>
          )}

          {typeof attempt.timeSpentSeconds === "number" &&
            attempt.timeSpentSeconds > 0 && (
              <div className="text-left sm:text-right">
                <p className="text-base font-bold tabular-nums text-[#0F172A]">
                  {formatDuration(attempt.timeSpentSeconds)}
                </p>
                <p className="text-xs text-[#64748B]">Time</p>
              </div>
            )}
        </div>

        {/* Far right: band chip */}
        <div className="sm:w-[132px] shrink-0">
          {band != null ? (
            <div className="flex sm:flex-col items-baseline sm:items-end gap-2 sm:gap-0.5">
              <p className="text-3xl font-bold tabular-nums text-[#2563EB] leading-none">
                {formatBand(band)}
              </p>
              <p className="text-xs text-[#64748B] sm:text-right">
                {descriptor}
              </p>
            </div>
          ) : (
            <div className="text-left sm:text-right">
              <p className="text-xl font-bold tabular-nums text-[#64748B]">—</p>
              <p className="text-xs text-[#64748B]">Not graded</p>
            </div>
          )}
        </div>
      </div>
    </motion.button>
  );
}
