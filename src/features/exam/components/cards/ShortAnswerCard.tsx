"use client";

import { UserAnswerValue } from "../../types";

interface ShortAnswerCardProps {
  questionNumber: number;
  value?: UserAnswerValue;
  onChange: (val: UserAnswerValue) => void;
}

export function ShortAnswerCard({
  questionNumber,
  value,
  onChange,
}: ShortAnswerCardProps) {
  const userVal = typeof value === "string" ? value : "";

  return (
    <div className="space-y-2">
      <div className="relative">
        <input
          type="text"
          aria-label={`Answer to question ${questionNumber}`}
          value={userVal}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your short answer here..."
          className="w-full rounded-2xl border-[2px] px-4 py-3 text-xs sm:text-sm border-[var(--border)] bg-white text-[var(--foreground)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none transition-all"
        />
      </div>
    </div>
  );
}
