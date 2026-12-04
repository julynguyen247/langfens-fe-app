"use client";

import { useState } from "react";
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

export function StrengthsFocus({
  strengths,
  weaknesses,
}: StrengthsFocusProps) {
  const topStrengths = strengths.slice(0, 5);
  const topWeaknesses = weaknesses.slice(0, 5);
  const hasAny = topStrengths.length > 0 || topWeaknesses.length > 0;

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
                {topStrengths.map((item) => (
                  <Pill
                    key={item.type}
                    item={item}
                    variant="strength"
                    label={formatQuestionType(item.type)}
                  />
                ))}
              </div>
            </div>
          )}

          {topWeaknesses.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[#64748B] mb-2">
                Focus areas
              </p>
              <div className="flex flex-wrap gap-2">
                {topWeaknesses.map((item) => (
                  <Pill
                    key={item.type}
                    item={item}
                    variant="weakness"
                    label={formatQuestionType(item.type)}
                  />
                ))}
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
  const [show, setShow] = useState(false);
  const style = variant === "strength" ? STRENGTH_PILL : WEAKNESS_PILL;
  const accuracy = Math.round(item.accuracy);

  return (
    <div
      className="relative"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
    >
      <button
        type="button"
        className={`inline-flex items-center h-8 px-3 rounded-full text-xs font-bold border-2 cursor-default ${style}`}
      >
        {label}
      </button>

      {show && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-white text-[#0F172A] border-2 border-[#CBD5E1] text-xs font-sans tabular-nums rounded-[12px] shadow-[0_3px_0_#CBD5E1] whitespace-nowrap z-10 pointer-events-none">
          <div className="font-bold">{accuracy}% accuracy</div>
          <div className="text-[#64748B]">
            {item.correctAnswers}/{item.totalQuestions} correct
          </div>
        </div>
      )}
    </div>
  );
}
