"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PronunciationAnalysisPanel } from "@/components/result/PronunciationAnalysisPanel";
import { ScoreCounter } from "@/components/ui/ScoreCounter";
import { ConfettiTrigger } from "./ConfettiTrigger";
import { CriterionCard } from "./CriterionCard";
import type { AttemptResult, SpeakingDetail } from "../types";

type Props = {
  attemptData?: AttemptResult;
  speakingDetail: SpeakingDetail | null;
  overallBand: number | undefined;
  headerTitle: string;
};

const BAR_COLORS: Record<string, string> = {
  READING: "bg-[var(--skill-reading)]",
  LISTENING: "bg-[var(--skill-listening)]",
  WRITING: "bg-[var(--skill-writing)]",
  SPEAKING: "bg-[var(--skill-speaking)]",
};

export function SpeakingResultView({
  speakingDetail,
  overallBand,
  headerTitle,
}: Props) {
  const searchParams = useSearchParams();
  const pronunciationId =
    speakingDetail?.pronunciationAnalysisId ??
    searchParams.get("pronunciationId");

  const speakingBandBreakdowns = [
    speakingDetail?.fluencyAndCoherence && {
      skill: "Fluency",
      colorKey: "READING",
      score: speakingDetail.fluencyAndCoherence.band,
    },
    speakingDetail?.pronunciation && {
      skill: "Pronunciation (Est.)",
      colorKey: "LISTENING",
      score: speakingDetail.pronunciation.band,
    },
    speakingDetail?.lexicalResource && {
      skill: "Lexical Resource",
      colorKey: "WRITING",
      score: speakingDetail.lexicalResource.band,
    },
    speakingDetail?.grammaticalRangeAndAccuracy && {
      skill: "Grammar",
      colorKey: "SPEAKING",
      score: speakingDetail.grammaticalRangeAndAccuracy.band,
    },
  ].filter(Boolean) as { skill: string; colorKey: string; score: number }[];

  const gradedDate = speakingDetail?.gradedAt
    ? new Date(speakingDetail.gradedAt)
    : null;
  const formattedDate =
    gradedDate && !Number.isNaN(gradedDate.getTime())
      ? gradedDate.toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";

  const transcriptText =
    speakingDetail?.transcriptNormalized?.trim() ||
    speakingDetail?.transcriptRaw?.trim() ||
    speakingDetail?.transcript?.trim() ||
    "";

  const safeOverallBand =
    typeof overallBand === "number" && Number.isFinite(overallBand)
      ? overallBand
      : undefined;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <ConfettiTrigger
        score={safeOverallBand ?? 0}
        targetScore={6}
      />

      {/* Top Back Navigation */}
      <div>
        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] hover:text-[#0F172A] transition-colors"
        >
          <svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          Back to History
        </Link>
      </div>

      {/* Score Reveal Hero */}
      <div className="duo-card p-6 sm:p-8 text-center">
        <p className="text-xs font-bold uppercase tracking-wide text-[#64748B] mb-1">
          {headerTitle}
        </p>
        <p className="text-xs font-semibold tabular-nums text-[#64748B] mb-4">
          {formattedDate}
        </p>

        {safeOverallBand !== undefined ? (
          <ScoreCounter
            value={safeOverallBand}
            duration={1.2}
            decimals={1}
            className="text-5xl sm:text-6xl font-bold tabular-nums text-[#2563EB]"
          />
        ) : (
          <span className="text-5xl sm:text-6xl font-bold tabular-nums text-[#2563EB]">
            —
          </span>
        )}
        <p className="text-sm font-bold text-[#334155] mt-2">
          Overall Band Score
        </p>
        {typeof speakingDetail?.wordCount === "number" && (
          <p className="text-xs font-semibold tabular-nums text-[#64748B] mt-1">
            {speakingDetail.wordCount} words spoken
          </p>
        )}
      </div>

      {/* Pronunciation Notice + Acoustic Panel */}
      <section
        aria-label="Audio pronunciation analysis"
        className="duo-card p-5 sm:p-6 space-y-2"
      >
        <h2 className="text-base font-bold text-[#0F172A]">
          Pronunciation on your recording
        </h2>
        <p className="text-sm text-[#64748B] leading-relaxed">
          The estimated band and pronunciation score come from the transcript, not a
          sound-by-sound audio diagnosis. Audio-backed findings are shown below
          and do not change that band.
        </p>
        {!pronunciationId && (
          <p className="text-sm text-[#334155]">
            No audio analysis is linked to this older result.
          </p>
        )}
      </section>
      {pronunciationId && (
        <PronunciationAnalysisPanel key={pronunciationId} analysisId={pronunciationId} />
      )}

      {/* Consolidated 4-col Criterion Summary Strip */}
      {speakingBandBreakdowns.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {speakingBandBreakdowns.map((b) => {
            const hasScore = typeof b.score === "number" && Number.isFinite(b.score);
            const pct = hasScore ? Math.max(0, Math.min(100, (b.score / 9) * 100)) : 0;
            return (
              <div
                key={`summary-${b.skill}`}
                className="duo-card-sm p-4"
              >
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <span className="text-xs font-bold text-[#64748B] truncate">
                    {b.skill}
                  </span>
                  <span className="text-2xl font-bold tabular-nums text-[#0F172A]">
                    {hasScore ? b.score.toFixed(1) : "—"}
                  </span>
                </div>
                <div className="duo-progress-track w-full">
                  <div
                    className={`h-full rounded-full transition-all duration-500 duo-progress-shine ${BAR_COLORS[b.colorKey] ?? "bg-[#2563EB]"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Transcript */}
      {transcriptText && (
        <div className="duo-card overflow-hidden">
          <div className="bg-[#F8FAFC] px-5 sm:px-6 py-3.5 border-b-2 border-[#E2E8F0]">
            <h2 className="text-base font-bold text-[#0F172A]">
              Interview Transcript
            </h2>
          </div>
          <div className="p-5 sm:p-6">
            {speakingDetail?.taskText && (
              <div className="mb-5">
                <p className="text-xs font-semibold text-[#64748B] mb-1">
                  Examiner asks:
                </p>
                <p className="text-sm italic text-[#334155] leading-relaxed">
                  &ldquo;{speakingDetail.taskText}&rdquo;
                </p>
              </div>
            )}

            <div className="pl-4 border-l-2 border-[#2563EB]">
              <p className="text-xs font-semibold text-[#64748B] mb-1.5">
                Your Response:
              </p>
              <p className="text-base font-normal text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                {transcriptText}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Feedback Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {speakingDetail?.fluencyAndCoherence && (
          <CriterionCard
            title="Fluency & Coherence"
            criterion={speakingDetail.fluencyAndCoherence}
          />
        )}
        {speakingDetail?.lexicalResource && (
          <CriterionCard
            title="Lexical Resource"
            criterion={speakingDetail.lexicalResource}
          />
        )}
        {speakingDetail?.grammaticalRangeAndAccuracy && (
          <CriterionCard
            title="Grammatical Range & Accuracy"
            criterion={speakingDetail.grammaticalRangeAndAccuracy}
          />
        )}
        {speakingDetail?.pronunciation && (
          <CriterionCard
            title="Pronunciation (from transcript)"
            criterion={speakingDetail.pronunciation}
          />
        )}
      </div>

      {/* Suggestions */}
      {speakingDetail?.suggestions && speakingDetail.suggestions.length > 0 && (
        <div className="duo-card overflow-hidden">
          <div className="bg-[#F8FAFC] px-5 sm:px-6 py-3.5 border-b-2 border-[#E2E8F0]">
            <h2 className="text-base font-bold text-[#0F172A]">
              Improvement Suggestions
            </h2>
          </div>
          <div className="p-5 sm:p-6">
            <ul className="space-y-2.5">
              {speakingDetail.suggestions.map((s, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 text-sm text-[#334155] leading-relaxed"
                >
                  <span className="text-[#2563EB] shrink-0 font-bold tabular-nums">
                    {i + 1}.
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Model Answer */}
      {speakingDetail?.improvedAnswer && (
        <div className="duo-card overflow-hidden">
          <div className="bg-[#F8FAFC] px-5 sm:px-6 py-3.5 border-b-2 border-[#E2E8F0]">
            <h2 className="text-base font-bold text-[#0F172A]">
              Model Answer
            </h2>
          </div>
          <div className="p-5 sm:p-6">
            <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap">
              {speakingDetail.improvedAnswer}
            </p>
          </div>
        </div>
      )}

      <div className="flex justify-center pt-2 pb-6">
        <Link
          href="/history"
          className="duo-btn-primary inline-flex items-center justify-center h-10 px-5 text-sm"
        >
          Back to History
        </Link>
      </div>
    </div>
  );
}
