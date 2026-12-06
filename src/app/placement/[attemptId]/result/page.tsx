"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getAttemptResultRaw } from "@/services/attempts";

type CriterionScoreDto = {
  band: number;
  comment: string;
};

type WritingGradeDto = {
  overallBand: number;
  wordCount: number;
  taskResponse?: CriterionScoreDto | null;
  coherenceAndCohesion?: CriterionScoreDto | null;
  lexicalResource?: CriterionScoreDto | null;
  grammaticalRangeAndAccuracy?: CriterionScoreDto | null;
  suggestions?: string[] | null;
  improvedParagraph?: string | null;
};

type SpeakingGradeDto = {
  overallBand: number;
  transcription?: string | null;
  fluencyAndCoherence?: CriterionScoreDto | null;
  lexicalResource?: CriterionScoreDto | null;
  grammaticalRangeAndAccuracy?: CriterionScoreDto | null;
  pronunciation?: CriterionScoreDto | null;
  suggestions?: string[] | null;
  improvedAnswer?: string | null;
};

type PlacementAttemptResult = {
  attemptId: string;
  status: string;
  submittedAt?: string | null;
  gradedAt?: string | null;
  ieltsBand?: number | null;
  placementLevel?: string | null;
  placementBand?: number | null;
  readingCorrect?: number | null;
  listeningCorrect?: number | null;
  writingBand?: number | null;
  speakingBand?: number | null;
  correct?: number;
  total?: number;
  writingGrade?: WritingGradeDto | null;
  speakingGrade?: SpeakingGradeDto | null;
  answers?: Array<{
    questionId: string;
    textAnswer?: string | null;
  }>;
  paperWithAnswers?: {
    sections?: Array<{
      questions?: Array<{ id?: string; skill?: string }>;
      questionGroups?: Array<{ questions?: Array<{ id?: string; skill?: string }> }>;
    }>;
  };
};

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ELAPSED_MS = 135_000;

function hasSubmittedSkill(data: PlacementAttemptResult, skill: "WRITING" | "SPEAKING"): boolean {
  const sections = data.paperWithAnswers?.sections ?? [];
  const skillQIds = new Set<string>();
  for (const sec of sections) {
    for (const q of sec.questions ?? []) {
      if (q.id && String(q.skill).toUpperCase() === skill) skillQIds.add(q.id);
    }
    for (const g of sec.questionGroups ?? []) {
      for (const q of g.questions ?? []) {
        if (q.id && String(q.skill).toUpperCase() === skill) skillQIds.add(q.id);
      }
    }
  }
  if (skillQIds.size === 0) return false;
  return (data.answers ?? []).some(
    (a) => skillQIds.has(a.questionId) && typeof a.textAnswer === "string" && a.textAnswer.trim().length > 0
  );
}

function formatBand(band?: number | null): string {
  if (typeof band !== "number" || !Number.isFinite(band) || band <= 0) return "—";
  return band.toFixed(1);
}

export default function PlacementResultPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [data, setData] = useState<PlacementAttemptResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [pollTrigger, setPollTrigger] = useState(0);
  const pollStartRef = useRef<number>(Date.now());

  const fetchOnce = useCallback(async (): Promise<PlacementAttemptResult> => {
    const res = await getAttemptResultRaw(attemptId);
    const payload = (res.data?.data ?? res.data) as PlacementAttemptResult | null;
    if (!payload || res.data?.isSuccess === false) {
      throw new Error("Unable to load placement results.");
    }
    return payload;
  }, [attemptId]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    pollStartRef.current = Date.now();
    setTimedOut(false);
    setError(null);
    setLoading(true);

    async function runPoll() {
      try {
        const result = await fetchOnce();
        if (cancelled) return;
        setData(result);
        setLoading(false);

        const isPending = String(result.status).toUpperCase() === "SUBMITTED";
        if (isPending) {
          if (Date.now() - pollStartRef.current >= MAX_POLL_ELAPSED_MS) {
            setTimedOut(true);
            return;
          }
          timer = setTimeout(() => {
            if (!cancelled) void runPoll();
          }, POLL_INTERVAL_MS);
        }
      } catch {
        if (cancelled) return;
        setLoading(false);
        setError("Could not load your placement result. Please try again.");
      }
    }

    void runPoll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [fetchOnce, pollTrigger]);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div role="status" className="duo-card p-8 text-center space-y-3">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#DBEAFE] border-t-[#2563EB]" />
          <p className="text-sm font-bold text-[#64748B]">
            Loading your placement assessment...
          </p>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 lg:px-8">
        <div role="alert" className="duo-card border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center space-y-4">
          <h1 className="text-lg font-extrabold text-[#B91C1C]">
            Placement result unavailable
          </h1>
          <p className="text-sm font-medium text-[#7F1D1D]">{error}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setPollTrigger((n) => n + 1)}
              className="duo-btn-primary h-10 px-5 text-sm"
            >
              Retry
            </button>
            <Link href="/history" className="duo-btn-secondary inline-flex items-center h-10 px-5 text-sm">
              Back to History
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="duo-card p-8 text-center space-y-4">
          <p className="text-sm font-bold text-[#0F172A]">No placement result found.</p>
          <Link href="/history" className="duo-btn-secondary inline-flex items-center h-10 px-5 text-sm">
            Back to History
          </Link>
        </div>
      </div>
    );
  }

  const isStillGrading = String(data.status).toUpperCase() === "SUBMITTED";
  const writingSubmitted = hasSubmittedSkill(data, "WRITING");
  const speakingSubmitted = hasSubmittedSkill(data, "SPEAKING");
  const writingPending = isStillGrading && writingSubmitted && data.writingBand == null;
  const speakingPending = isStillGrading && speakingSubmitted && data.speakingBand == null;

  const overallBand = data.placementBand ?? data.ieltsBand;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Placement Assessment Result
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Your initial CEFR level and 4-skill IELTS baseline.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/study-plan" className="duo-btn-primary inline-flex items-center h-10 px-4 text-sm">
            Build Study Plan
          </Link>
          <Link href="/home" className="duo-btn-secondary inline-flex items-center h-10 px-4 text-sm">
            Dashboard
          </Link>
        </div>
      </div>

      {/* Async grading status banner (never partial false-complete) */}
      {isStillGrading && !timedOut && (
        <div
          role="status"
          className="rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="h-6 w-6 shrink-0 animate-spin rounded-full border-2 border-[#BFDBFE] border-t-[#2563EB]" />
            <div>
              <p className="text-sm font-extrabold text-[#1D4ED8]">
                Evaluating Writing &amp; Speaking responses...
              </p>
              <p className="text-xs font-medium text-[#334155] mt-0.5">
                Reading and Listening scores are ready. Your final placement level will update automatically once AI grading finishes.
              </p>
            </div>
          </div>
          <span className="rounded-full border-2 border-[#93C5FD] bg-white px-3 py-1 text-xs font-bold text-[#1D4ED8] shrink-0">
            In progress
          </span>
        </div>
      )}

      {timedOut && (
        <div
          role="alert"
          className="rounded-[20px] border-2 border-[#FCD34D] bg-[#FFFBEB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div>
            <p className="text-sm font-extrabold text-[#B45309]">
              AI grading is taking longer than expected
            </p>
            <p className="text-xs font-medium text-[#78350F] mt-0.5">
              Objective Reading and Listening results are saved. Check again shortly to view your finalized Writing and Speaking bands.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPollTrigger((n) => n + 1)}
            className="duo-btn-secondary h-9 px-4 text-xs shrink-0"
          >
            Refresh Result
          </button>
        </div>
      )}

      {/* Overall Placement Summary */}
      <section className="duo-card p-6 sm:p-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center items-center">
          <div>
            <p className="text-xs font-bold text-[#64748B]">Estimated CEFR Level</p>
            <p className="mt-1 text-3xl sm:text-4xl font-extrabold text-[#0F172A]">
              {isStillGrading ? "Pending" : data.placementLevel || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold text-[#64748B]">Overall Band</p>
            <p className="mt-1 text-4xl sm:text-5xl font-extrabold tabular-nums text-[#2563EB]">
              {isStillGrading ? "—" : formatBand(overallBand)}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold text-[#64748B]">Objective Score</p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#15803D]">
              {typeof data.correct === "number" && typeof data.total === "number"
                ? `${data.correct} / ${data.total}`
                : "—"}
            </p>
          </div>
        </div>
      </section>

      {/* 4-Skill Breakdown */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="duo-card-sm p-5">
          <p className="text-xs font-bold text-[#64748B]">Reading</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#2563EB]">
            {typeof data.readingCorrect === "number" ? `${data.readingCorrect} correct` : "—"}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#15803D]">Ready</p>
        </div>

        <div className="duo-card-sm p-5">
          <p className="text-xs font-bold text-[#64748B]">Listening</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#1D4ED8]">
            {typeof data.listeningCorrect === "number" ? `${data.listeningCorrect} correct` : "—"}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#15803D]">Ready</p>
        </div>

        <div className="duo-card-sm p-5">
          <p className="text-xs font-bold text-[#64748B]">Writing</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#1E40AF]">
            {writingPending ? "Grading..." : formatBand(data.writingBand)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#64748B]">
            {writingPending
              ? "Async AI grading"
              : data.writingBand != null
                ? "Graded"
                : writingSubmitted
                  ? "Unavailable"
                  : "Not submitted"}
          </p>
        </div>

        <div className="duo-card-sm p-5">
          <p className="text-xs font-bold text-[#64748B]">Speaking</p>
          <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#0369A1]">
            {speakingPending ? "Grading..." : formatBand(data.speakingBand)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#64748B]">
            {speakingPending
              ? "Async AI grading"
              : data.speakingBand != null
                ? "Graded"
                : speakingSubmitted
                  ? "Unavailable"
                  : "Not submitted"}
          </p>
        </div>
      </section>

      {/* Writing & Speaking Qualitative Feedback */}
      {data.writingGrade && (
        <section className="duo-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#0F172A]">Writing Evaluation</h2>
            <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
              Band {formatBand(data.writingGrade.overallBand)} ({data.writingGrade.wordCount} words)
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { label: "Task Response", c: data.writingGrade.taskResponse },
              { label: "Coherence & Cohesion", c: data.writingGrade.coherenceAndCohesion },
              { label: "Lexical Resource", c: data.writingGrade.lexicalResource },
              { label: "Grammar", c: data.writingGrade.grammaticalRangeAndAccuracy },
            ].map(
              (item) =>
                item.c && (
                  <div key={item.label} className="duo-card-sm bg-[#F8FAFC] p-4 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#0F172A]">{item.label}</span>
                      <span className="text-[#2563EB] tabular-nums">{formatBand(item.c.band)}</span>
                    </div>
                    <p className="text-xs text-[#475569] leading-relaxed">{item.c.comment}</p>
                  </div>
                )
            )}
          </div>
        </section>
      )}

      {data.speakingGrade && (
        <section className="duo-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#0F172A]">Speaking Evaluation</h2>
            <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
              Band {formatBand(data.speakingGrade.overallBand)}
            </span>
          </div>
          {data.speakingGrade.transcription && (
            <div className="duo-card-sm bg-[#F8FAFC] p-4">
              <p className="text-xs font-bold text-[#64748B] mb-1">Transcript</p>
              <p className="text-sm text-[#334155] leading-relaxed">{data.speakingGrade.transcription}</p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { label: "Fluency & Coherence", c: data.speakingGrade.fluencyAndCoherence },
              { label: "Lexical Resource", c: data.speakingGrade.lexicalResource },
              { label: "Grammar", c: data.speakingGrade.grammaticalRangeAndAccuracy },
              { label: "Pronunciation", c: data.speakingGrade.pronunciation },
            ].map(
              (item) =>
                item.c && (
                  <div key={item.label} className="duo-card-sm bg-[#F8FAFC] p-4 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#0F172A]">{item.label}</span>
                      <span className="text-[#0369A1] tabular-nums">{formatBand(item.c.band)}</span>
                    </div>
                    <p className="text-xs text-[#475569] leading-relaxed">{item.c.comment}</p>
                  </div>
                )
            )}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Link href={`/attempts/${attemptId}?view=objective`} className="duo-btn-secondary inline-flex items-center h-10 px-4 text-sm">
          Review Reading &amp; Listening Answers
        </Link>
        <Link href="/history" className="text-sm font-bold text-[#2563EB] hover:underline">
          View Attempt History
        </Link>
      </div>
    </div>
  );
}
