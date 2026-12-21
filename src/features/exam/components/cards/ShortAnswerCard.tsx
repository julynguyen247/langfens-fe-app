"use client";

import { UserAnswerValue } from "../../types";
import { countAnswerWords, extractWordLimit } from "../../questionFormatting";

interface ShortAnswerCardProps {
  questionNumber: number;
  promptMd?: string | null;
  instructionMd?: string | null;
  multiline?: boolean;
  hideNumberBadge?: boolean;
  value?: UserAnswerValue;
  onChange: (val: UserAnswerValue) => void;
}

export function ShortAnswerCard({
  questionNumber,
  promptMd,
  instructionMd,
  multiline = false,
  hideNumberBadge = false,
  value,
  onChange,
}: ShortAnswerCardProps) {
  const userVal = typeof value === "string" ? value : "";
  const wordLimit = extractWordLimit(promptMd) ?? extractWordLimit(instructionMd);
  const words = countAnswerWords(userVal);
  const overLimit = wordLimit !== null && words > wordLimit.maxWords;

  if (multiline) {
    return (
      <div className="space-y-1.5">
        <textarea
          rows={3}
          aria-label={`Answer to question ${questionNumber}`}
          value={userVal}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your revised sentence here..."
          className={`duo-input min-h-[108px] w-full resize-none px-4 py-3 text-[15px] leading-[1.6] text-[#0F172A] placeholder:text-[#64748B] ${
            overLimit
              ? "border-[#FF9600] bg-[#FFFBEB] focus:border-[#D97706]"
              : ""
          }`}
        />
        {overLimit && wordLimit && (
          <p className="text-xs font-bold text-[#B45309]">
            {words}/{wordLimit.maxWords} words ({wordLimit.label})
          </p>
        )}
      </div>
    );
  }

  // Baseline underline input (with optional soft circle badge)
  const widthCh = Math.min(26, Math.max(13, userVal.length + 3));

  if (hideNumberBadge) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[14px]">
        <input
          type="text"
          aria-label={`Answer to question ${questionNumber}`}
          value={userVal}
          onChange={(e) => onChange(e.target.value)}
          placeholder=""
          style={{ width: `${widthCh}ch` }}
          className={`block min-w-[160px] max-w-full border-0 border-b-2 bg-transparent pl-0 pr-1.5 py-0 pb-0 text-[length:inherit] leading-[1.35] font-normal text-[#1E293B] focus:text-[#0F172A] focus:outline-none transition-colors ${
            overLimit
              ? "border-[#FF9600] text-[#B45309]"
              : "border-[#94A3B8] focus:border-[#1CB0F6]"
          }`}
        />
        {overLimit && wordLimit && (
          <span className="text-[11px] font-bold text-[#B45309]">
            ({words}/{wordLimit.maxWords} words)
          </span>
        )}
      </div>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-[14px]">
      <span
        aria-hidden="true"
        className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[11.5px] font-bold leading-none tabular-nums text-[#1D4ED8]"
      >
        {questionNumber}
      </span>
      <input
        type="text"
        aria-label={`Answer to question ${questionNumber}`}
        value={userVal}
        onChange={(e) => onChange(e.target.value)}
        placeholder=""
        style={{ width: `${widthCh}ch` }}
        className={`min-w-[160px] max-w-full border-0 border-b-2 bg-transparent px-1.5 py-0 pb-0 text-[length:inherit] leading-[1.35] font-normal text-[#1E293B] focus:text-[#0F172A] focus:outline-none transition-colors ${
          overLimit
            ? "border-[#FF9600] text-[#B45309]"
            : "border-[#94A3B8] focus:border-[#1CB0F6]"
        }`}
      />
      {overLimit && wordLimit && (
        <span className="text-[11px] font-bold text-[#B45309]">
          ({words}/{wordLimit.maxWords} words)
        </span>
      )}
    </span>
  );
}
