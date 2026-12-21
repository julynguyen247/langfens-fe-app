"use client";

import { SentenceComparisonTable } from "./SentenceComparisonTable";
import { ReferenceEssayCard } from "./ReferenceEssayCard";
import { BandProgressIndicator } from "./BandProgressIndicator";
import { VocabularySuggestions } from "../grammar/VocabularySuggestions";
import { useWritingCompare } from "@/hooks/useWritingCompare";
import type { ReferenceEssay } from "@/types/writing";

interface Props {
  submissionId: string;
}

function LoadingSkeleton({ caption }: { caption?: string }) {
  return (
    <div className="space-y-4" data-testid="writing-comparative-skeleton">
      <div className="duo-card p-5 sm:p-6 animate-pulse">
        <div className="h-5 w-40 bg-[#E2E8F0] rounded-[6px] mb-4" />
        <div className="h-3.5 rounded-full bg-[#F1F5F9]" />
      </div>
      {[1, 2].map((i) => (
        <div
          key={i}
          className="duo-card p-5 sm:p-6 animate-pulse"
        >
          <div className="h-4 w-3/4 bg-[#E2E8F0] rounded-[6px] mb-2" />
          <div className="h-4 w-1/2 bg-[#F1F5F9] rounded-[6px]" />
        </div>
      ))}
      {caption && (
        <p
          className="text-sm text-[#64748B] text-center"
          data-testid="writing-comparative-polling-caption"
        >
          {caption}
        </p>
      )}
    </div>
  );
}

export function WritingComparativeTab({ submissionId }: Props) {
  const { data, isLoading, isPolling, isError, isTimeout, refetch } =
    useWritingCompare(submissionId);

  if (isLoading) return <LoadingSkeleton />;
  if (isPolling) {
    return <LoadingSkeleton caption="Running comparative analysis, please wait..." />;
  }

  if (isTimeout) {
    return (
      <div
        className="duo-card p-8 text-center"
        data-testid="writing-comparative-timeout"
      >
        <p className="text-sm font-bold text-[#0F172A] mb-1">
          Comparative analysis is taking longer than expected.
        </p>
        <p className="text-sm text-[#64748B] mb-4">
          Please try again in a moment.
        </p>
        <button
          type="button"
          onClick={refetch}
          className="duo-btn-primary h-10 px-5 text-sm cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="duo-card !border-[#FDA4AF] !shadow-[0_4px_0_#FECDD3] p-8 text-center">
        <p className="text-sm font-bold text-[#B91C1C] mb-4">
          Failed to load comparison data.
        </p>
        <button
          type="button"
          onClick={refetch}
          className="duo-btn-primary h-10 px-5 text-sm cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data || data.no_references_found) {
    return (
      <div className="duo-card p-8 text-center">
        <p className="text-sm font-bold text-[#0F172A]">
          No comparative analysis available yet.
        </p>
        <p className="text-sm text-[#64748B] mt-1">
          Check back after your submission has been reviewed.
        </p>
      </div>
    );
  }

  const sentenceComparisons = Array.isArray(data.sentence_comparisons)
    ? data.sentence_comparisons
    : [];
  const references = Array.isArray(data.references) ? data.references : [];
  const hasStructuredData =
    typeof data.student_band === "number" ||
    sentenceComparisons.length > 0 ||
    references.length > 0 ||
    Boolean(data.overall_analysis);

  if (!hasStructuredData) {
    return (
      <div className="duo-card p-8 text-center">
        <p className="text-sm font-bold text-[#0F172A]">
          No comparative analysis available yet.
        </p>
        <p className="text-sm text-[#64748B] mt-1">
          Check back after your submission has been reviewed.
        </p>
      </div>
    );
  }

  const nonVocabComparisons = sentenceComparisons.filter(
    (sc) => sc?.category !== "vocabulary"
  );

  return (
    <div className="space-y-6" data-testid="writing-comparative-tab">
      <BandProgressIndicator
        studentBand={data.student_band}
        stepUpBand={data.step_up_band}
        targetBand={data.target_band}
      />

      {data.overall_analysis && (
        <div className="rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-5 sm:p-6 shadow-[0_4px_0_#BFDBFE]">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#1D4ED8] mb-2">
            Overall Analysis
          </h2>
          <p className="text-sm text-[#1E293B] leading-relaxed">
            {data.overall_analysis}
          </p>
        </div>
      )}

      <VocabularySuggestions
        sentenceComparisons={sentenceComparisons}
        vocabularyFeedback={data.vocabulary_feedback ?? ""}
        keyImprovements={Array.isArray(data.key_improvements) ? data.key_improvements : []}
        studentBand={data.student_band}
        stepUpBand={data.step_up_band}
        targetBand={data.target_band}
      />

      {nonVocabComparisons.length > 0 && (
        <SentenceComparisonTable comparisons={nonVocabComparisons} />
      )}

      {references.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            Reference Essays
          </h2>
          {references.map((ref: ReferenceEssay) => (
            <ReferenceEssayCard key={ref.id} essay={ref} />
          ))}
        </div>
      )}
    </div>
  );
}
