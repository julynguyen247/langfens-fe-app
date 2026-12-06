"use client";

import Link from "next/link";
import { normaliseSkill, SKILL_LABEL } from "@/lib/attemptDisplay";
import {
  formatPromptPreview,
  formatUserAnswer,
} from "@/app/error-review/utils";
import {
  formatQuestionType,
  formatShortDate,
  type WrongAnswer,
} from "../_lib/utils";

export interface MistakeReviewProps {
  errors: WrongAnswer[];
  total: number;
  max?: number;
}

const SKILL_PILL: Record<string, string> = {
  READING: "bg-[var(--skill-reading-light)] text-[var(--skill-reading)] border-[var(--skill-reading-border)]",
  LISTENING: "bg-[var(--skill-listening-light)] text-[var(--skill-listening)] border-[var(--skill-listening-border)]",
  WRITING: "bg-[var(--skill-writing-light)] text-[var(--skill-writing)] border-[var(--skill-writing-border)]",
  SPEAKING: "bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] border-[var(--skill-speaking-border)]",
};

function pillForSkill(raw: string): string {
  const upper = raw.toUpperCase();
  return SKILL_PILL[upper] ?? SKILL_PILL.READING;
}

function formatSkillLabel(raw: string): string {
  const key = normaliseSkill(raw);
  if (key) return SKILL_LABEL[key];
  const trimmed = raw.trim();
  if (!trimmed) return "Reading";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuidAnswer(value: string): boolean {
  const parts = value
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 && parts.every((p) => UUID_REGEX.test(p));
}

function formatAnswerText(
  raw: string,
  emptyFallback: string,
  uuidFallback: string
): string {
  const trimmed = raw.trim();
  if (!trimmed) return emptyFallback;
  if (isUuidAnswer(trimmed)) return uuidFallback;
  const formatted = formatUserAnswer(trimmed);
  return formatted === "Not answered" ? emptyFallback : formatted;
}

export function MistakeReview({
  errors,
  total,
  max = 5,
}: MistakeReviewProps) {
  const visible = errors.slice(0, max);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-bold text-[#0F172A]">
            Mistake review
          </h2>
          <p className="text-xs tabular-nums text-[#64748B] mt-0.5">
            {total} {total === 1 ? "error" : "errors"} logged
          </p>
        </div>
        <Link
          href="/error-review"
          className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
        >
          View all
        </Link>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-[16px] border-2 border-[#58CC02] bg-[#F0FDF4] p-4 shadow-[0_3px_0_#86EFAC]">
          <p className="text-sm font-bold text-[#15803D]">
            All clear — no recent mistakes.
          </p>
          <p className="text-xs text-[#334155] mt-1">
            Great work. Keep practising to maintain your streak.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 max-h-72 overflow-y-auto pr-1">
          {visible.map((err) => (
            <div
              key={err.answerId}
              className="duo-card-sm p-3.5 bg-[#F8FAFC]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                    <span
                      className={`text-[11px] px-2 py-0.5 rounded-full font-bold border-2 ${pillForSkill(err.skill)}`}
                    >
                      {formatSkillLabel(err.skill)}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-white text-[#334155] border-2 border-[#E2E8F0]">
                      {formatQuestionType(err.questionType)}
                    </span>
                    {err.attemptDate && (
                      <span className="text-[11px] tabular-nums text-[#64748B]">
                        {formatShortDate(err.attemptDate)}
                      </span>
                    )}
                  </div>
                  <p
                    className="text-sm font-semibold text-[#0F172A] line-clamp-1"
                    title={formatPromptPreview(err.questionContent)}
                  >
                    {formatPromptPreview(err.questionContent) || "Question unavailable"}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs">
                    <span className="text-[#B91C1C] line-through font-bold">
                      {formatAnswerText(
                        err.userAnswer,
                        "Not answered",
                        "Option selected"
                      )}
                    </span>
                    <span className="text-[#64748B]">→</span>
                    <span className="text-[#15803D] font-bold">
                      {formatAnswerText(
                        err.correctAnswer,
                        "—",
                        "Correct option"
                      )}
                    </span>
                  </div>
                </div>
                <Link
                  href={`/attempts/${err.attemptId}`}
                  className="duo-btn-secondary shrink-0 inline-flex items-center h-8 px-3 text-xs"
                >
                  View
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
