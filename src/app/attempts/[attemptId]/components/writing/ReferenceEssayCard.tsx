"use client";

import { useState } from "react";
import type { ReferenceEssay } from "@/types/writing";

interface Props {
  essay: ReferenceEssay;
}

export function ReferenceEssayCard({ essay }: Props) {
  const [expanded, setExpanded] = useState(false);
  const previewLength = 200;
  const needsTruncation = essay.text.length > previewLength;
  const hasBand = typeof essay.band === "number" && Number.isFinite(essay.band);
  const hasRelevance =
    typeof essay.similarity_score === "number" &&
    Number.isFinite(essay.similarity_score);
  const relevanceLabel =
    hasRelevance && essay.similarity_score >= 0.75
      ? "High relevance"
      : "Similar topic";

  return (
    <div
      className="duo-card p-5 sm:p-6"
      data-testid="reference-essay-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <p className="text-xs font-bold uppercase tracking-wide text-[#64748B]">
          Reference Essay
        </p>
        <div className="flex items-center gap-2">
          {hasBand && (
            <span className="inline-flex items-center h-6 px-2.5 rounded-full text-xs font-bold tabular-nums border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]">
              Band {essay.band.toFixed(1)}
            </span>
          )}
          {hasRelevance && (
            <span className="inline-flex items-center h-6 px-2.5 rounded-full text-xs font-bold border-2 border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]">
              {relevanceLabel}
            </span>
          )}
        </div>
      </div>

      <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap break-words">
        {expanded || !needsTruncation
          ? essay.text
          : essay.text.slice(0, previewLength) + "..."}
      </p>

      {needsTruncation && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="mt-3 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline transition-colors"
        >
          {expanded ? "Show less" : "Read full essay"}
        </button>
      )}
    </div>
  );
}
