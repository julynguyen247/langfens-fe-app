"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ScoreCounter } from "@/components/ui/ScoreCounter";
import { ConfettiTrigger } from "./ConfettiTrigger";
import { CriterionCard } from "./CriterionCard";
import { useGrammarAnalysis } from "@/hooks/useGrammarAnalysis";
import type { AttemptResult, WritingDetail } from "../types";

const TabPanelFallback = () => (
  <div className="duo-card p-6 animate-pulse space-y-3">
    <div className="h-5 w-48 rounded-[6px] bg-[#E2E8F0]" />
    <div className="h-4 w-full rounded-[6px] bg-[#F1F5F9]" />
    <div className="h-4 w-2/3 rounded-[6px] bg-[#F1F5F9]" />
  </div>
);

const WritingComparativeTab = dynamic(
  () => import("./writing/WritingComparativeTab").then((m) => m.WritingComparativeTab),
  { ssr: false, loading: TabPanelFallback }
);

const GrammarBatchView = dynamic(
  () => import("./grammar/GrammarBatchView").then((m) => m.GrammarBatchView),
  { ssr: false, loading: TabPanelFallback }
);

type Props = {
  attemptData: AttemptResult;
  writingDetail: WritingDetail;
  attemptId: string;
};

const BAR_COLORS: Record<string, string> = {
  WRITING: "bg-[var(--skill-writing)]",
  READING: "bg-[var(--skill-reading)]",
  LISTENING: "bg-[var(--skill-listening)]",
  SPEAKING: "bg-[var(--skill-speaking)]",
};

export function WritingResultView({
  writingDetail,
  attemptId,
}: Props) {
  const [showModel, setShowModel] = useState(false);
  const [writingTab, setWritingTab] = useState<"comparative" | "grammar">("comparative");
  const { analysis: grammarAnalysis, refetch: retryGrammar } = useGrammarAnalysis(
    writingDetail.essayRaw,
    writingTab === "grammar",
    writingDetail.taskText
  );

  const isFiniteNum = (val: unknown): val is number =>
    typeof val === "number" && Number.isFinite(val);

  const safeOverallBand = isFiniteNum(writingDetail.overallBand)
    ? writingDetail.overallBand
    : undefined;

  const rawExamType = writingDetail.examType;
  const isTaskOne =
    rawExamType === 1 ||
    (typeof rawExamType === "string" &&
      (/^(?:1|task[\s_-]*1|writing[\s_-]*task[\s_-]*1)$/i.test(rawExamType.trim()) ||
        /task[\s_-]*1/i.test(rawExamType))) ||
    (rawExamType == null && Boolean(writingDetail.imageUrl));
  const taskCriterionLabel = isTaskOne ? "Task Achievement" : "Task Response";

  const scoredCriteria = [
    { label: taskCriterionLabel, band: writingDetail.taskResponse?.band },
    {
      label: "Coherence & Cohesion",
      band: writingDetail.coherenceAndCohesion?.band,
    },
    { label: "Lexical Resource", band: writingDetail.lexicalResource?.band },
    {
      label: "Grammatical Range & Accuracy",
      band: writingDetail.grammaticalRangeAndAccuracy?.band,
    },
  ].filter((c): c is { label: string; band: number } => isFiniteNum(c.band));

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  if (scoredCriteria.length > 0) {
    const bands = scoredCriteria.map((c) => c.band);
    const hasSpread = Math.max(...bands) > Math.min(...bands);
    const threshold =
      hasSpread && safeOverallBand !== undefined ? safeOverallBand : 6;
    for (const item of scoredCriteria) {
      if (item.band >= threshold) strengths.push(item.label);
      else weaknesses.push(item.label);
    }
  }

  const writingBandBreakdowns = [
    writingDetail.taskResponse && {
      colorKey: "WRITING",
      score: writingDetail.taskResponse.band,
      label: taskCriterionLabel,
    },
    writingDetail.coherenceAndCohesion && {
      colorKey: "READING",
      score: writingDetail.coherenceAndCohesion.band,
      label: "Coherence & Cohesion",
    },
    writingDetail.lexicalResource && {
      colorKey: "LISTENING",
      score: writingDetail.lexicalResource.band,
      label: "Lexical Resource",
    },
    writingDetail.grammaticalRangeAndAccuracy && {
      colorKey: "SPEAKING",
      score: writingDetail.grammaticalRangeAndAccuracy.band,
      label: "Grammatical Range & Accuracy",
    },
  ].filter(Boolean) as { colorKey: string; score: number; label: string }[];

  const gradedDate = writingDetail.gradedAt
    ? new Date(writingDetail.gradedAt)
    : null;
  const formattedDate =
    gradedDate && !Number.isNaN(gradedDate.getTime())
      ? gradedDate.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "—";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <ConfettiTrigger score={safeOverallBand ?? 0} targetScore={6} />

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
        <p className="text-xs font-bold uppercase tracking-wide text-[#64748B] mb-2">
          Writing Assessment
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
        <p className="text-xs font-semibold tabular-nums text-[#64748B] mt-1">
          {formattedDate}
        </p>
      </div>

      {/* Consolidated 4-col Criterion Summary Strip */}
      {writingBandBreakdowns.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {writingBandBreakdowns.map((b) => {
            const hasScore = isFiniteNum(b.score);
            const pct = hasScore ? Math.max(0, Math.min(100, (b.score / 9) * 100)) : 0;
            return (
              <div
                key={`summary-${b.label}`}
                className="duo-card-sm p-4"
              >
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <span className="text-xs font-bold text-[#64748B] truncate" title={b.label}>
                    {b.label}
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

      {/* Task Prompt */}
      <div className="duo-card p-5 sm:p-6">
        <h2 className="text-base font-bold text-[#0F172A] mb-2">
          Task Prompt
        </h2>
        <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap break-words">
          {writingDetail.taskText || (
            <span className="italic text-[#64748B]">(No task text)</span>
          )}
        </p>
        {writingDetail.imageUrl && (
          <div className="mt-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={writingDetail.imageUrl}
              alt="Writing task chart"
              className="w-full rounded-[14px] border-2 border-[#E2E8F0]"
            />
          </div>
        )}
      </div>

      {/* Feedback Body */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT: The Essay */}
        <div className="lg:col-span-2">
          <div className="duo-card p-5 sm:p-6">
            <h2 className="text-base font-bold text-[#0F172A] mb-4">
              Your Submission
            </h2>
            <div className="text-base leading-relaxed text-[#1E293B] whitespace-pre-wrap break-words">
              {writingDetail.essayRaw || (
                <span className="italic text-[#64748B]">(No essay content)</span>
              )}
            </div>
            <div className="mt-6 pt-4 border-t-2 border-[#F1F5F9] flex justify-between text-xs font-semibold tabular-nums text-[#64748B]">
              <span>{writingDetail.wordCount} words</span>
              <span>{formattedDate}</span>
            </div>
          </div>
        </div>

        {/* RIGHT: Sidebar */}
        <div className="space-y-4">
          {/* Critique */}
          {(strengths.length > 0 || weaknesses.length > 0) && (
            <div className="rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-5 shadow-[0_4px_0_#BFDBFE]">
              <h2 className="text-base font-bold text-[#0F172A] mb-3">
                Examiner&apos;s Critique
              </h2>
              <div className="space-y-3 text-sm text-[#334155] leading-relaxed">
                {strengths.length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-[#15803D] mb-1">
                      Strengths
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-xs text-[#334155]">
                      {strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {weaknesses.length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-[#B45309] mb-1">
                      Areas to Improve
                    </p>
                    <ul className="list-disc list-inside space-y-1 text-xs text-[#334155]">
                      {weaknesses.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Suggestions */}
          {Array.isArray(writingDetail.suggestions) && writingDetail.suggestions.length > 0 && (
            <div className="duo-card p-5">
              <h2 className="text-base font-bold text-[#0F172A] mb-3">Tips</h2>
              <ul className="text-xs text-[#334155] space-y-2 leading-relaxed">
                {writingDetail.suggestions.slice(0, 3).map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-bold tabular-nums text-[#2563EB]">
                      {i + 1}.
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Model Answer Toggle */}
          {writingDetail.improvedParagraph && (
            <div className="duo-card p-5">
              <h2 className="text-base font-bold text-[#0F172A] mb-1">
                Better Version
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                See how an improved version would look.
              </p>
              <button
                type="button"
                onClick={() => setShowModel(!showModel)}
                className="duo-btn-primary w-full h-10 text-sm cursor-pointer"
              >
                {showModel ? "Hide Model Answer" : "View Model Answer"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Model Answer (Expandable) */}
      <AnimatePresence>
        {showModel && writingDetail.improvedParagraph && (
          <motion.div
            className="rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-5 sm:p-6 shadow-[0_4px_0_#BFDBFE] overflow-hidden"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
          >
            <h2 className="text-base font-bold text-[#0F172A] mb-3">
              Improved Version
            </h2>
            <p className="text-base leading-relaxed text-[#1E293B] whitespace-pre-wrap">
              {writingDetail.improvedParagraph}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Detailed Criteria Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {writingDetail.taskResponse && (
          <CriterionCard
            title={taskCriterionLabel}
            criterion={writingDetail.taskResponse}
          />
        )}
        {writingDetail.coherenceAndCohesion && (
          <CriterionCard
            title="Coherence & Cohesion"
            criterion={writingDetail.coherenceAndCohesion}
          />
        )}
        {writingDetail.lexicalResource && (
          <CriterionCard
            title="Lexical Resource"
            criterion={writingDetail.lexicalResource}
          />
        )}
        {writingDetail.grammaticalRangeAndAccuracy && (
          <CriterionCard
            title="Grammatical Range & Accuracy"
            criterion={writingDetail.grammaticalRangeAndAccuracy}
          />
        )}
      </div>

      {/* Writing Analysis Segmented Control */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Writing analysis views"
          className="duo-card-sm inline-flex p-1.5 gap-1.5"
        >
          {(["comparative", "grammar"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={writingTab === tab}
              onClick={() => setWritingTab(tab)}
              className={`h-9 px-4 rounded-[11px] text-sm font-bold border-2 transition-all cursor-pointer ${
                writingTab === tab
                  ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                  : "border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
              }`}
            >
              {tab === "comparative" ? "Comparative Analysis" : "Grammar Analysis"}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {writingTab === "comparative" && (
        <WritingComparativeTab submissionId={attemptId || ""} />
      )}
      {writingTab === "grammar" && (
        <GrammarBatchView
          analysis={grammarAnalysis}
          onRetry={retryGrammar}
          graderComment={writingDetail.grammaticalRangeAndAccuracy?.comment}
          graderBand={
            isFiniteNum(writingDetail.grammaticalRangeAndAccuracy?.band)
              ? writingDetail.grammaticalRangeAndAccuracy.band
              : undefined
          }
          essayErrors={writingDetail.grammarErrors}
        />
      )}

      {/* Footer */}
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
