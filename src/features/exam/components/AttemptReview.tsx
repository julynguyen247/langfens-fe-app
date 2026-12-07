"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchAttemptResult } from "../resultApi";
import { decodeAnswer, encodeAnswer, hasAnswer, sectionQuestions } from "../contract";
import type { AttemptResultData, InternalDeliveryQuestion, ResultFilterType } from "../types";
import { startAttempt } from "@/services/attempts";
import { useAttemptStore } from "@/stores/useAttemptStore";
import type { RagFeedbackEnvelope } from "@/types/rag";
import QuestionPanel from "./QuestionPanel";
import PassageView from "./PassageView";
import AudioPlayer from "./AudioPlayer";

export function AttemptReview({
  attemptId,
  objectiveOnly = false,
}: {
  attemptId: string;
  objectiveOnly?: boolean;
}) {
  const router = useRouter();
  const setAttempt = useAttemptStore((s) => s.setAttempt);
  const [result, setResult] = useState<AttemptResultData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState(0);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ResultFilterType>("ALL");
  const [mobileTab, setMobileTab] = useState<"passage" | "questions">("questions");
  const [retaking, setRetaking] = useState(false);
  const [retakeError, setRetakeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError(null);
    setActiveSection(0);
    setActiveQuestionId(null);
    setFilter("ALL");
    setMobileTab("questions");
    fetchAttemptResult(attemptId).then(
      (data) => {
        if (!cancelled) {
          // ponytail: when opened from Placement Result (?view=objective), show only Reading/Listening sections
          const filteredSections = objectiveOnly
            ? data.paper.sections.filter((sec) => {
                const qs = sectionQuestions(sec);
                return qs.length === 0 || qs.some((q) => q.skill !== "WRITING" && q.skill !== "SPEAKING");
              })
            : data.paper.sections;
          const nextData =
            filteredSections.length > 0 && filteredSections.length !== data.paper.sections.length
              ? { ...data, paper: { ...data.paper, sections: filteredSections } }
              : data;
          setResult(nextData);
          const firstSection = nextData.paper.sections[0];
          const firstQuestion = firstSection ? sectionQuestions(firstSection)[0] : undefined;
          setActiveQuestionId(firstQuestion?.id ?? null);
        }
      },
      () => {
        if (!cancelled) setError("Could not load the attempt review. Please try again.");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  const questions = useMemo(() => result?.paper.sections.flatMap(sectionQuestions) ?? [], [result]);
  const byId = useMemo(() => new Map((result?.answers ?? []).map((a) => [a.questionId, a])), [result]);
  const initialAnswers = useMemo(
    () =>
      Object.fromEntries(
        questions
          .filter((q) => q.id)
          .map((q) => [q.id!, encodeAnswer(decodeAnswer(byId.get(q.id!), q))])
      ),
    [questions, byId]
  );
  const reviewData = useMemo(
    () =>
      questions
        .filter((q) => q.id)
        .map((q) => {
          const answer = byId.get(q.id!);
          return {
            questionId: q.id!,
            isCorrect: answer?.isCorrect ?? null,
            correctAnswer: answer?.correctAnswerText ?? undefined,
            explanation: q.explanationMd ?? undefined,
            ragFeedback: answer?.ragFeedback as RagFeedbackEnvelope | undefined,
          };
        }),
    [questions, byId]
  );

  const status = (q?: InternalDeliveryQuestion) => {
    const answer = q?.id ? byId.get(q.id) : undefined;
    if (answer?.isCorrect === true) return "CORRECT";
    if (!hasAnswer(answer, q)) return "UNANSWERED";
    return answer?.isCorrect === false ? "INCORRECT" : "NOT_GRADED";
  };

  const section = result?.paper.sections[activeSection];
  const currentSectionQuestions = useMemo(
    () => (section ? sectionQuestions(section) : []),
    [section]
  );
  const visibleQuestions = currentSectionQuestions.filter(
    (q) => filter === "ALL" || status(q) === filter
  );

  const handleSelectSection = (index: number) => {
    setActiveSection(index);
    const sec = result?.paper.sections[index];
    const firstQ = sec ? sectionQuestions(sec)[0] : undefined;
    setActiveQuestionId(firstQ?.id ?? null);
  };

  const retake = async () => {
    if (!result?.examId || retaking) return;
    const skill = questions
      .find((q) => ["READING", "LISTENING", "WRITING", "SPEAKING"].includes(q.skill))
      ?.skill.toLowerCase();
    if (!skill) {
      setRetakeError("Could not determine this exam's skill.");
      return;
    }
    setRetaking(true);
    setRetakeError(null);
    try {
      const response = await startAttempt(result.examId);
      const payload = response.data?.data;
      const id = payload?.attemptId ?? payload?.id;
      if (!id) throw new Error("Attempt ID missing");
      setAttempt({ ...payload, attemptId: id });
      router.replace(`/do-test/${skill}/${id}`);
    } catch {
      setRetakeError("Could not start the exam. Please try again.");
    } finally {
      setRetaking(false);
    }
  };

  const selectQuestion = (id?: string) => {
    if (!id) return;
    setActiveQuestionId(id);
    const index =
      result?.paper.sections.findIndex((sec) =>
        sectionQuestions(sec).some((q) => q.id === id)
      ) ?? -1;
    if (index >= 0) setActiveSection(index);
    setFilter("ALL");
    setMobileTab("questions");
    const q = questions.find((item) => item.id === id);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document
          .getElementById(`q-${q?.displayIdx ?? q?.idx}`)
          ?.scrollIntoView({ block: "center" })
      )
    );
  };

  if (error) {
    return (
      <div className="px-4 py-8">
        <div
          role="alert"
          className="duo-card max-w-md mx-auto mt-12 p-6 text-center space-y-4"
        >
          <p className="text-sm font-bold text-[#0F172A]">{error}</p>
          <button
            type="button"
            className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
            onClick={() => router.push("/history")}
          >
            Back to History
          </button>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="px-4 py-8">
        <div
          role="status"
          className="duo-card max-w-md mx-auto mt-12 p-6 text-center"
        >
          <div className="w-8 h-8 border-2 border-[#E2E8F0] border-t-[#2563EB] rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-[#64748B]">Loading attempt review...</p>
        </div>
      </div>
    );
  }

  if (!section) {
    return (
      <div className="px-4 py-8">
        <div className="duo-card max-w-md mx-auto mt-12 p-6 text-center space-y-4">
          <p className="text-sm font-semibold text-[#64748B]">No questions in this attempt.</p>
          <button
            type="button"
            className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
            onClick={() => router.push("/history")}
          >
            Back to History
          </button>
        </div>
      </div>
    );
  }

  const isGrammar = result.paper.category === "GRAMMAR";
  const inferredSkill = questions
    .find((q) => ["READING", "LISTENING", "WRITING", "SPEAKING"].includes(q.skill))
    ?.skill.toLowerCase();
  const practiceHref = isGrammar
    ? "/grammar"
    : inferredSkill
      ? `/practice/${inferredSkill}`
      : "/practice";
  const isListeningSection =
    Boolean(section.audioUrl) ||
    currentSectionQuestions.some((q) => String(q.skill).toUpperCase() === "LISTENING");
  const transcriptContent = section.transcriptMd?.trim() ?? "";
  const leftPaneContent = isListeningSection
    ? transcriptContent || section.instructionsMd || section.passageMd || ""
    : section.passageMd || section.instructionsMd || "";
  const leftPaneTitle =
    isListeningSection && transcriptContent
      ? `${section.title} — Transcript`
      : section.title;
  const hasPassage = Boolean(
    section.passageMd?.trim() ||
      transcriptContent ||
      section.audioUrl ||
      (!isGrammar && result.paper.imageUrl)
  );
  const filters: Array<[ResultFilterType, string]> = [
    ["ALL", "All"],
    ["CORRECT", "Correct"],
    ["INCORRECT", "Wrong"],
    ["UNANSWERED", "Unanswered"],
  ];
  const activeFilterLabel =
    filters.find(([key]) => key === filter)?.[1] ?? "selected";

  return (
    <div className="academic-ui fixed inset-0 z-50 flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top bar aligned with do-test h-[56px] on desktop, compact 2-row stack on mobile */}
      <header className="shrink-0 border-b-2 border-[#E2E8F0] bg-white px-3 py-2 md:h-[56px] md:px-4 md:py-0">
        <div className="flex flex-col gap-2 md:h-full md:flex-row md:items-center md:justify-between md:gap-3">
          <div className="flex items-center gap-2 md:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => router.push("/history")}
              className="inline-flex items-center gap-1.5 h-8 rounded-[12px] border-2 border-[#E2E8F0] bg-white px-2.5 sm:px-3 text-xs font-bold text-[#334155] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none shrink-0"
            >
              <svg
                width={14}
                height={14}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.1}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
              History
            </button>
            <button
              type="button"
              onClick={() => router.push(practiceHref)}
              className="inline-flex items-center h-8 rounded-[12px] border-2 border-[#E2E8F0] bg-white px-2.5 sm:px-3 text-xs font-bold text-[#334155] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none shrink-0"
            >
              Practice
            </button>
            <h1 className="text-sm md:text-[15px] font-bold text-[#0F172A] truncate min-w-0">
              {result.paper.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 md:flex-nowrap md:justify-end md:shrink-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="inline-flex items-center rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 sm:px-3 py-1 text-xs font-bold tabular-nums text-[#334155] shadow-[0_2px_0_#E2E8F0] whitespace-nowrap">
                Score: {result.correctCount} / {result.totalQuestion}
              </span>
              {!isGrammar && result.ieltsBand != null && Number.isFinite(result.ieltsBand) && (
                <span className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 sm:px-3 py-1 text-xs font-bold tabular-nums text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE] whitespace-nowrap">
                  Band: {result.ieltsBand.toFixed(1)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void retake()}
              disabled={retaking}
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#334155] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none disabled:translate-y-0 disabled:shadow-none disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:opacity-100 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {retaking ? "Starting..." : "Retake exam"}
            </button>
          </div>
        </div>
      </header>

      {/* Dismissible Retake Error Banner */}
      {retakeError && (
        <div
          role="alert"
          className="shrink-0 flex items-center justify-between gap-3 border-b-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2 text-xs font-bold text-[#B91C1C]"
        >
          <span>{retakeError}</span>
          <button
            type="button"
            onClick={() => setRetakeError(null)}
            aria-label="Dismiss error"
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#B91C1C] hover:bg-[#FFE4E6] transition-colors shrink-0"
          >
            <svg
              width={14}
              height={14}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.1}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Section tabs */}
      {result.paper.sections.length > 1 && (
        <nav
          aria-label="Exam sections"
          className="exam-scroll flex shrink-0 items-center gap-2 overflow-x-auto border-b-2 border-[#E2E8F0] bg-white px-4 py-2.5"
        >
          {result.paper.sections.map((sec, index) => {
            const rawTitle = (sec.title ?? "").trim();
            const tabLabel = !rawTitle
              ? `Part ${index + 1}`
              : /^(?:part|passage|section)\s+\d+/i.test(rawTitle)
                ? rawTitle
                : `Part ${index + 1}: ${rawTitle}`;
            return (
              <button
                key={sec.id ?? index}
                type="button"
                title={tabLabel}
                aria-current={activeSection === index ? "page" : undefined}
                onClick={() => handleSelectSection(index)}
                className={`inline-flex h-8 max-w-[260px] shrink-0 items-center rounded-full border-2 px-3.5 text-xs font-bold transition-all active:translate-y-[1px] active:shadow-none ${
                  activeSection === index
                    ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD] hover:bg-[#F8FAFC]"
                }`}
              >
                <span className="truncate">{tabLabel}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Mobile Passage/Transcript vs Questions tab toggle */}
      {hasPassage && (
        <div
          role="group"
          aria-label="Review view"
          className="flex shrink-0 gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 lg:hidden"
        >
          <button
            type="button"
            onClick={() => setMobileTab("passage")}
            aria-pressed={mobileTab === "passage"}
            className={`inline-flex h-9 flex-1 items-center justify-center rounded-[12px] border-2 px-3 text-sm font-bold transition-all active:translate-y-[1px] active:shadow-none ${
              mobileTab === "passage"
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
            }`}
          >
            {isListeningSection ? "Transcript" : "Passage"}
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("questions")}
            aria-pressed={mobileTab === "questions"}
            className={`inline-flex h-9 flex-1 items-center justify-center rounded-[12px] border-2 px-3 text-sm font-bold tabular-nums transition-all active:translate-y-[1px] active:shadow-none ${
              mobileTab === "questions"
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
            }`}
          >
            Questions ({currentSectionQuestions.length})
          </button>
        </div>
      )}

      {/* Split body */}
      <div
        className={`flex-1 min-h-0 overflow-hidden grid grid-cols-1 ${
          hasPassage ? "lg:grid-cols-2" : ""
        }`}
      >
        {hasPassage && (
          <div
            data-review-pane="passage"
            className={`min-h-0 flex-col overflow-hidden bg-white focus:outline-none focus-visible:outline-none lg:border-r-2 lg:border-[#E2E8F0] ${
              mobileTab === "passage" ? "flex" : "hidden lg:flex"
            }`}
          >
            {section.audioUrl && (
              <div className="shrink-0 border-b-2 border-[#E2E8F0] p-3 sm:p-4">
                <AudioPlayer src={section.audioUrl} />
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-hidden">
              <PassageView
                passage={{
                  title: leftPaneTitle,
                  content: leftPaneContent,
                }}
                imageUrl={result.paper.imageUrl ?? undefined}
                attemptId={attemptId}
                sectionId={section.id}
              />
            </div>
          </div>
        )}

        <div
          data-review-pane="questions"
          className={`min-h-0 flex-1 flex-col overflow-hidden ${
            hasPassage && mobileTab !== "questions" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Scoped filter pills for active section — aligned h-11 hairline with PassageView toolbar */}
          <div
            className="flex min-h-11 shrink-0 items-center border-b-2 border-[#E2E8F0] bg-white px-3 sm:px-5 py-1.5 lg:h-11 lg:py-0"
            aria-label="Filter questions"
          >
            <div
              className={`exam-scroll flex w-full min-w-0 flex-nowrap items-center gap-2 overflow-x-auto py-0.5 sm:flex-wrap sm:overflow-visible sm:py-0 ${
                hasPassage ? "" : "mx-auto max-w-3xl"
              }`}
            >
              {filters.map(([key, label]) => {
                const count =
                  key === "ALL"
                    ? currentSectionQuestions.length
                    : currentSectionQuestions.filter((q) => status(q) === key).length;
                const activeTone =
                  key === "CORRECT"
                    ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#86EFAC]"
                    : key === "INCORRECT"
                      ? "border-[#FF4B4B] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
                      : "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]";
                return (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                    className={`inline-flex h-8 shrink-0 whitespace-nowrap items-center rounded-full border-2 px-3 text-xs font-bold tabular-nums transition-all active:translate-y-[1px] active:shadow-none ${
                      filter === key
                        ? activeTone
                        : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="exam-scroll flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 focus:outline-none focus-visible:outline-none">
            <div className={hasPassage ? "" : "mx-auto w-full max-w-3xl"}>
              {visibleQuestions.length === 0 && currentSectionQuestions.length > 0 ? (
                <div className="mx-auto my-8 max-w-md rounded-[18px] border-2 border-[#E2E8F0] bg-white p-6 text-center shadow-[0_3px_0_#E2E8F0] space-y-3">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]">
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                      />
                    </svg>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#0F172A]">
                      No {activeFilterLabel.toLowerCase()} questions in this section
                    </p>
                    <p className="text-xs leading-relaxed text-[#64748B]">
                      There are no questions matching the &ldquo;{activeFilterLabel}&rdquo; filter in this section.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilter("ALL")}
                    className="duo-btn-secondary inline-flex h-9 items-center justify-center px-4 text-xs font-bold cursor-pointer"
                  >
                    Show all questions
                  </button>
                </div>
              ) : (
                <QuestionPanel
                  attemptId={attemptId}
                  questions={visibleQuestions}
                  initialAnswers={initialAnswers}
                  isReviewMode
                  reviewData={reviewData}
                  questionGroups={section.questionGroups}
                  sectionInstructions={section.instructionsMd}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Footer navigator h-[60px] */}
      <nav
        aria-label="Question navigator"
        className="exam-scroll shrink-0 h-[60px] flex items-center gap-1.5 overflow-x-auto border-t-2 border-[#E2E8F0] bg-white pl-3 pr-5 sm:px-4 focus:outline-none focus-visible:outline-none"
      >
        {questions.map((q) => {
          const st = status(q);
          const isActive = activeQuestionId === q.id;
          return (
            <button
              key={q.id}
              type="button"
              onClick={() => selectQuestion(q.id)}
              aria-label={`Question ${q.displayIdx}: ${st.toLowerCase().replace(/_/g, " ")}`}
              className={`shrink-0 inline-flex items-center justify-center h-8 min-w-8 px-1.5 pt-[1px] rounded-full border-2 text-xs font-bold leading-none tabular-nums transition-all active:translate-y-[1px] active:shadow-none ${
                st === "CORRECT"
                  ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#86EFAC]"
                  : st === "INCORRECT"
                    ? "border-[#FF4B4B] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
                    : "border-[#CBD5E1] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0]"
              } ${isActive ? "ring-2 ring-[#2563EB] ring-offset-1" : ""}`}
            >
              {q.displayIdx}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
