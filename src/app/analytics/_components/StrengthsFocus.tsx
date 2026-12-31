"use client";

import { useState } from "react";
import Link from "next/link";
import {
  formatQuestionType,
  type QuestionTypeAccuracy,
} from "../_lib/utils";

export interface StrengthsFocusProps {
  strengths: QuestionTypeAccuracy[];
  weaknesses: QuestionTypeAccuracy[];
}

const STRENGTH_PILL =
  "bg-[#F0FDF4] text-[#15803D] border-[#58CC02] shadow-[0_2px_0_#86EFAC]";
const WEAKNESS_PILL =
  "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF] shadow-[0_2px_0_#FECDD3]";

function pillLabel(item: QuestionTypeAccuracy, duplicated: boolean): string {
  const base = formatQuestionType(item.type);
  if (!duplicated || !item.skill) return base;
  const skillTitle =
    item.skill.charAt(0).toUpperCase() + item.skill.slice(1).toLowerCase();
  if (base.toLowerCase().startsWith(skillTitle.toLowerCase())) return base;
  return `${skillTitle} · ${base}`;
}

export function StrengthsFocus({
  strengths,
  weaknesses,
}: StrengthsFocusProps) {
  const topStrengths = strengths.slice(0, 5);
  const topWeaknesses = weaknesses.slice(0, 5);
  const hasAny = topStrengths.length > 0 || topWeaknesses.length > 0;

  const labelCounts = new Map<string, number>();
  for (const it of [...topStrengths, ...topWeaknesses]) {
    const lbl = formatQuestionType(it.type);
    labelCounts.set(lbl, (labelCounts.get(lbl) ?? 0) + 1);
  }

  return (
    <div>
      <h2 className="text-base font-bold text-[#0F172A] mb-4">
        Strengths & focus areas
      </h2>

      {!hasAny ? (
        <p className="text-sm text-[#64748B] py-6 text-center">
          Complete more tests to see your strengths and focus areas.
        </p>
      ) : (
        <div className="space-y-4">
          {topStrengths.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[#64748B] mb-2">
                Strengths
              </p>
              <div className="flex flex-wrap gap-2">
                {topStrengths.map((item, idx) => {
                  const base = formatQuestionType(item.type);
                  return (
                    <Pill
                      key={`${item.skill ?? "ALL"}-${item.type}-${idx}`}
                      item={item}
                      variant="strength"
                      label={pillLabel(item, (labelCounts.get(base) ?? 0) > 1)}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {topWeaknesses.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-semibold text-[#64748B]">
                  Focus areas
                </p>
                <Link
                  href="/error-review"
                  className="text-xs font-bold text-[#1D4ED8] hover:underline rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 shrink-0"
                >
                  Review mistakes &rarr;
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                {topWeaknesses.map((item, idx) => {
                  const base = formatQuestionType(item.type);
                  return (
                    <Pill
                      key={`${item.skill ?? "ALL"}-${item.type}-${idx}`}
                      item={item}
                      variant="weakness"
                      label={pillLabel(item, (labelCounts.get(base) ?? 0) > 1)}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface PillProps {
  item: QuestionTypeAccuracy;
  variant: "strength" | "weakness";
  label: string;
}

function Pill({ item, variant, label }: PillProps) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const show = hovered || pinned;
  const style = variant === "strength" ? STRENGTH_PILL : WEAKNESS_PILL;
  const accuracy = Math.round(item.accuracy);
  const isDiagnostic = item.measurementKind === "diagnostic_mastery";

  return (
    <div
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onBlur={() => {
        setHovered(false);
        setPinned(false);
      }}
    >
      <button
        type="button"
        aria-expanded={show}
        onClick={() => {
          setPinned((prev) => {
            const next = !prev;
            if (!next) setHovered(false);
            return next;
          });
        }}
        className={`inline-flex items-center gap-1.5 min-h-8 py-1 px-3 rounded-full text-xs font-bold border-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${style}`}
      >
        <span>{label}</span>
        <span className="tabular-nums opacity-85">{accuracy}%</span>
      </button>

      {show && (
        <div className="absolute bottom-full left-0 sm:left-1/2 sm:-translate-x-1/2 mb-2 px-3 py-2 bg-white text-[#0F172A] border-2 border-[#CBD5E1] text-xs font-sans tabular-nums rounded-[12px] shadow-[0_3px_0_#CBD5E1] whitespace-nowrap z-10 pointer-events-none">
          <div className="font-bold">{accuracy}% {isDiagnostic ? "diagnostic mastery (estimate)" : "accuracy"}</div>
          <div className="text-[#64748B]">
            {isDiagnostic
              ? `${item.sampleCount ?? 0} diagnostic observation${item.sampleCount === 1 ? "" : "s"} (not question answers)`
              : `${item.correctAnswers ?? 0}/${item.totalQuestions ?? 0} correct`}
          </div>
        </div>
      )}
    </div>
  );
}
