"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import BookmarkButton from "@/components/BookmarkButton";
import Modal from "@/components/Modal";
import { RagFeedbackCard } from "@/components/rag/RagFeedbackCard";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { GrammarExplainerCard } from "@/app/attempts/[attemptId]/components/grammar/GrammarExplainerCard";
import { WordDiff } from "@/app/attempts/[attemptId]/components/WordDiff";
import {
  COMPLETION_ANSWER_TYPES,
  MATCHING_ANSWER_TYPES,
  decodeAnswer,
  encodeAnswer,
  getBlankKeys,
  hasAnswer,
  normalizeExamPaper,
  sectionQuestions,
} from "@/features/exam/contract";
import {
  hasInlineCompletionPrompt,
  parseGrammarPrompt,
  parseOptionLabel,
} from "@/features/exam/questionFormatting";
import QuestionPanel from "@/features/exam/components/QuestionPanel";
import { QuestionRenderer } from "@/features/exam/components/QuestionRenderer";
import { fetchAttemptResult } from "@/features/exam/resultApi";
import type {
  AttemptResultData,
  InternalDeliveryExam,
  InternalDeliveryQuestion,
  ResultFilterType,
} from "@/features/exam/types";
import { useExamSession } from "@/features/exam/useExamSession";
import { getAttemptDetail, startAttempt } from "@/services/attempts";
import { type AttemptStartData, useAttemptStore } from "@/stores/useAttemptStore";
import type { RagFeedbackEnvelope } from "@/types/rag";
import type { GrammarExplainResponse } from "@/types/writing";
import { apisAi } from "@/utils/api.customize";
import { GRAMMAR_EXPLAIN_SEED_KEY, stripMarkdown } from "../../_lib/grammarData";

type PracticePhase = "loading" | "practice" | "result" | "error";
type LayoutMode = "focus" | "all";

interface AiExplainState {
  loading: boolean;
  error: boolean;
  data?: GrammarExplainResponse;
}

const normalizeMarkdown = (text: string) => text.replace(/\\n/g, "\n").trim();

function formatQuestionPrompt(q: InternalDeliveryQuestion): string {
  const number = q.displayIdx ?? q.idx;
  let prompt = normalizeMarkdown(q.promptMd ?? "");
  if (!MATCHING_ANSWER_TYPES.has(q.type)) {
    prompt = prompt.replace(new RegExp(`^${number}[.)][ \\t]+`), "");
  }
  const blankKeys = COMPLETION_ANSWER_TYPES.has(q.type) ? getBlankKeys(q) : [];
  if (blankKeys.length === 1 && blankKeys[0] === "1") {
    prompt = prompt.replace(/\[1\]/g, "______");
  }
  return prompt;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveUserAnswerText(
  q: InternalDeliveryQuestion,
  encodedValue: string
): string {
  const value = decodeAnswer({ textAnswer: encodedValue }, q);
  const resolveOption = (optionId: string) => {
    const match = q.options?.find(
      (o) => o.id?.toLowerCase() === optionId.toLowerCase()
    );
    if (match?.contentMd) return match.contentMd;
    return UUID_PATTERN.test(optionId.trim()) ? "Selected option" : optionId;
  };
  const resolveStepLabel = (stepKey: string) =>
    q.flowChartNodes?.find((n) => n.key === stepKey)?.label || stepKey;

  if (Array.isArray(value)) {
    return q.type === "FLOW_CHART"
      ? value.map(resolveStepLabel).join(" → ")
      : value.map(resolveOption).join(", ");
  }
  if (typeof value === "string") {
    return resolveOption(value);
  }
  if (
    value &&
    typeof value === "object" &&
    "labels" in value &&
    value.labels &&
    typeof value.labels === "object"
  ) {
    const entries = Object.entries(value.labels as Record<string, unknown>)
      .filter(([, v]) => typeof v === "string" && v.trim().length > 0)
      .sort(([a], [b]) => {
        const na = Number(a);
        const nb = Number(b);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
        return a.localeCompare(b);
      });
    const blankKeys = getBlankKeys(q);
    if (
      entries.length > 0 ||
      Object.keys(value.labels as Record<string, unknown>).length > 0 ||
      blankKeys.length > 0
    ) {
      if (entries.length === 1 && blankKeys.length <= 1 && entries[0][0] === "1") {
        return String(entries[0][1]).trim();
      }
      return entries.map(([k, v]) => `[${k}]: ${String(v).trim()}`).join(", ");
    }
  }
  if (
    value &&
    typeof value === "object" &&
    "steps" in value &&
    Array.isArray((value as { steps?: unknown }).steps)
  ) {
    return (value as { steps: string[] }).steps.map(resolveStepLabel).join(" → ");
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    if (entries.length === 1 && getBlankKeys(q).length <= 1 && entries[0][0] === "1") {
      const v = entries[0][1];
      return typeof v === "string" ? v.trim() : JSON.stringify(v);
    }
    return entries
      .map(([k, v]) => `[${k}]: ${typeof v === "string" ? v : JSON.stringify(v)}`)
      .join(", ");
  }
  return "";
}

export default function GrammarPracticePage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const router = useRouter();
  const cachedAttempt = useAttemptStore((s) => s.byId[attemptId]);
  const setAttempt = useAttemptStore((s) => s.setAttempt);

  const [phase, setPhase] = useState<PracticePhase>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rawPaper, setRawPaper] = useState<InternalDeliveryExam | null>(
    () => (cachedAttempt?.paper as unknown as InternalDeliveryExam) ?? null
  );
  const [resultData, setResultData] = useState<AttemptResultData | null>(null);

  const [layoutMode, setLayoutMode] = useState<LayoutMode>("focus");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [contextOpen, setContextOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [retaking, setRetaking] = useState(false);

  const [reviewFilter, setReviewFilter] = useState<ResultFilterType>("ALL");
  const [aiExplainByQ, setAiExplainByQ] = useState<Record<string, AiExplainState>>({});

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      setPhase("loading");
      setLoadError(null);
      try {
        const res = await getAttemptDetail(attemptId);
        if (cancelled) return;
        const payload =
          (res as { data?: { data?: Record<string, unknown> } })?.data?.data ??
          (res as { data?: Record<string, unknown> })?.data;
        const status =
          typeof payload?.status === "string" ? payload.status.toUpperCase() : "";
        const paperFromApi =
          (payload?.paper as InternalDeliveryExam | undefined) ?? rawPaper;

        if (payload?.paper) {
          setAttempt({ ...(payload as unknown as AttemptStartData), attemptId });
        }

        if (status === "SUBMITTED" || status === "COMPLETED" || status === "GRADED") {
          const result = await fetchAttemptResult(attemptId);
          if (cancelled) return;
          setRawPaper(result.paper);
          setResultData(result);
          setPhase("result");
          return;
        }

        if (!paperFromApi?.sections) {
          setLoadError("This grammar practice session could not be loaded.");
          setPhase("error");
          return;
        }

        setRawPaper(paperFromApi);
        setPhase("practice");
      } catch {
        if (cancelled) return;
        setLoadError("Could not load this grammar practice session. Please try again.");
        setPhase("error");
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [attemptId, setAttempt]);

  const paper = useMemo(
    () => (rawPaper ? normalizeExamPaper(rawPaper) : null),
    [rawPaper]
  );

  const questions = useMemo(
    () => paper?.sections.flatMap(sectionQuestions) ?? [],
    [paper]
  );

  const session = useExamSession(
    attemptId,
    questions,
    phase === "practice" && questions.length > 0
  );

  const sectionById = useMemo(
    () => new Map((paper?.sections ?? []).map((s) => [s.id, s])),
    [paper]
  );

  const groupInstructionByQuestionId = useMemo(() => {
    const map = new Map<string, string>();
    for (const sec of paper?.sections ?? []) {
      for (const grp of sec.questionGroups ?? []) {
        const text = normalizeMarkdown(grp.instructionMd ?? "");
        if (!text) continue;
        for (const q of grp.questions ?? []) {
          if (q.id) map.set(q.id, text);
        }
      }
    }
    return map;
  }, [paper]);

  const answeredCount = useMemo(() => {
    return questions.filter((q) => {
      if (!q.id) return false;
      const ans = session.answers[q.id] ?? "";
      return hasAnswer({ textAnswer: ans }, q);
    }).length;
  }, [questions, session.answers]);

  const progressPct = questions.length
    ? Math.round((answeredCount / questions.length) * 100)
    : 0;

  const currentQ = questions[currentIndex];
  const currentSection = currentQ?.sectionId
    ? sectionById.get(currentQ.sectionId)
    : paper?.sections[0];
  const currentContextText = useMemo(() => {
    const parts = [
      normalizeMarkdown(currentSection?.instructionsMd ?? ""),
      normalizeMarkdown(currentSection?.passageMd ?? ""),
      currentQ?.id ? groupInstructionByQuestionId.get(currentQ.id) ?? "" : "",
    ].filter(Boolean);
    return Array.from(new Set(parts)).join("\n\n");
  }, [currentSection, currentQ?.id, groupInstructionByQuestionId]);

  // Keyboard shortcuts in Focus Mode (ArrowLeft / ArrowRight & 1-4 for MCQ)
  useEffect(() => {
    if (phase !== "practice" || layoutMode !== "focus" || !session.ready || !currentQ) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        confirmOpen
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
        return;
      }
      if (
        currentQ.type === "MULTIPLE_CHOICE_SINGLE" &&
        currentQ.id &&
        currentQ.options?.length &&
        /^[1-4]$/.test(e.key)
      ) {
        const idx = Number(e.key) - 1;
        const opt = currentQ.options[idx];
        if (opt) {
          e.preventDefault();
          session.changeAnswers({
            ...session.answers,
            [currentQ.id]: encodeAnswer(opt.id || opt.contentMd),
          });
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, layoutMode, session, currentQ, questions.length, confirmOpen]);

  const handleSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await session.submit();
      const result = await fetchAttemptResult(attemptId);
      setResultData(result);
      setRawPaper(result.paper);
      setConfirmOpen(false);
      setPhase("result");
    } catch {
      setConfirmOpen(false);
      setSubmitError(
        "Could not submit your answers. Your draft is preserved locally."
      );
    } finally {
      setSubmitting(false);
    }
  }, [attemptId, session, submitting]);

  const handleRetake = async () => {
    const examId = resultData?.examId ?? paper?.id;
    if (!examId || retaking) return;
    setRetaking(true);
    try {
      const res = await startAttempt(examId);
      const payload =
        (res as { data?: { data?: Record<string, unknown> } })?.data?.data ??
        (res as { data?: Record<string, unknown> })?.data;
      const newAttemptId =
        (typeof payload?.attemptId === "string" && payload.attemptId) ||
        (typeof payload?.id === "string" && payload.id) ||
        "";
      if (!newAttemptId) {
        setSubmitError("Could not restart this drill. Please try again.");
        return;
      }
      if (payload?.paper) {
        setAttempt({
          ...(payload as unknown as AttemptStartData),
          attemptId: newAttemptId,
        });
      }
      router.replace(`/grammar/practice/${newAttemptId}`);
    } catch {
      setSubmitError("Could not restart this drill. Please try again.");
    } finally {
      setRetaking(false);
    }
  };

  // Result phase data
  const resultQuestions = useMemo(
    () => resultData?.paper.sections.flatMap(sectionQuestions) ?? [],
    [resultData]
  );
  const resultAnswerById = useMemo(
    () => new Map((resultData?.answers ?? []).map((a) => [a.questionId, a])),
    [resultData]
  );

  const getQuestionStatus = useCallback(
    (q: InternalDeliveryQuestion): ResultFilterType => {
      const ans = q.id ? resultAnswerById.get(q.id) : undefined;
      if (ans?.isCorrect === true) return "CORRECT";
      if (!hasAnswer(ans, q)) return "UNANSWERED";
      return "INCORRECT";
    },
    [resultAnswerById]
  );

  const taskBreakdown = useMemo(() => {
    const map = new Map<string, { label: string; correct: number; total: number }>();
    for (const q of resultQuestions) {
      const parsed = parseGrammarPrompt(q);
      const entry = map.get(parsed.kind) ?? {
        label: parsed.badge,
        correct: 0,
        total: 0,
      };
      entry.total += 1;
      if (getQuestionStatus(q) === "CORRECT") entry.correct += 1;
      map.set(parsed.kind, entry);
    }
    return Array.from(map.values());
  }, [resultQuestions, getQuestionStatus]);

  const filteredResultQuestions = useMemo(
    () =>
      resultQuestions.filter(
        (q) => reviewFilter === "ALL" || getQuestionStatus(q) === reviewFilter
      ),
    [resultQuestions, reviewFilter, getQuestionStatus]
  );

  const handleExplainQuestion = async (
    q: InternalDeliveryQuestion,
    userAnswerText: string,
    correctAnswerText: string
  ) => {
    const qid = q.id;
    if (!qid) return;
    setAiExplainByQ((prev) => ({
      ...prev,
      [qid]: { loading: true, error: false },
    }));

    const contextPrompt = stripMarkdown(q.promptMd ?? "");
    try {
      const res = await apisAi.post<GrammarExplainResponse>("/v1/grammar/explain", {
        error_text: userAnswerText || contextPrompt,
        context: contextPrompt,
        correct_form: correctAnswerText || contextPrompt,
      });
      setAiExplainByQ((prev) => ({
        ...prev,
        [qid]: { loading: false, error: false, data: res.data },
      }));
    } catch {
      setAiExplainByQ((prev) => ({
        ...prev,
        [qid]: { loading: false, error: true },
      }));
    }
  };

  const handleAnalyzeMistakesInChecker = () => {
    const wrongSnippets = resultQuestions
      .filter((q) => getQuestionStatus(q) === "INCORRECT")
      .slice(0, 6)
      .map((q) => {
        const ans = q.id ? resultAnswerById.get(q.id) : undefined;
        const userText = resolveUserAnswerText(q, encodeAnswer(decodeAnswer(ans, q)));
        const promptText = stripMarkdown(q.promptMd ?? "");
        return userText ? `${promptText} → ${userText}` : promptText;
      })
      .filter(Boolean);

    if (wrongSnippets.length > 0) {
      try {
        sessionStorage.setItem(GRAMMAR_EXPLAIN_SEED_KEY, wrongSnippets.join("\n"));
      } catch {
        /* ignore storage error */
      }
    }
    router.push("/grammar/explainer");
  };

  if (phase === "loading") {
    return (
      <div className="academic-ui px-4 py-12">
        <div className="duo-card mx-auto max-w-3xl p-8 text-center">
          <p role="status" className="text-sm font-bold text-[#64748B]">
            Loading grammar practice...
          </p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="academic-ui px-4 py-12">
        <div
          role="alert"
          className="mx-auto max-w-xl rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center shadow-[0_4px_0_#FECDD3]"
        >
          <h1 className="text-xl font-extrabold text-[#0F172A]">
            Could not open grammar practice
          </h1>
          <p className="mt-2 text-sm font-semibold text-[#B91C1C]">{loadError}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/grammar"
              className="duo-btn-primary inline-flex h-10 items-center px-5 text-[13.5px]"
            >
              Back to Grammar Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // RESULT PHASE
  if (phase === "result" && resultData) {
    const accuracyPct = resultData.totalQuestion
      ? Math.round((resultData.correctCount / resultData.totalQuestion) * 100)
      : 0;
    const filterTabs: Array<{ key: ResultFilterType; label: string; count: number }> = [
      { key: "ALL", label: "All", count: resultQuestions.length },
      {
        key: "INCORRECT",
        label: "Wrong",
        count: resultQuestions.filter((q) => getQuestionStatus(q) === "INCORRECT").length,
      },
      {
        key: "CORRECT",
        label: "Correct",
        count: resultQuestions.filter((q) => getQuestionStatus(q) === "CORRECT").length,
      },
      {
        key: "UNANSWERED",
        label: "Unanswered",
        count: resultQuestions.filter((q) => getQuestionStatus(q) === "UNANSWERED").length,
      },
    ];

    return (
      <div className="academic-ui pb-24">
        <header className="sticky top-0 z-30 border-b-2 border-[#E2E8F0] bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:h-[64px] sm:flex-nowrap sm:px-6 sm:py-0">
            <Link
              href="/grammar"
              className="duo-btn-secondary order-1 inline-flex h-9 shrink-0 items-center px-3 text-[13px] sm:px-4 sm:text-[13.5px]"
            >
              <span>
                &larr; <span className="hidden sm:inline">Back to </span>Grammar
              </span>
            </Link>

            <h1 className="order-3 w-full min-w-0 max-sm:line-clamp-2 text-[15px] font-extrabold leading-snug text-[#0F172A] sm:order-2 sm:w-auto sm:flex-1 sm:truncate sm:text-base">
              {resultData.paper.title}
            </h1>

            <button
              type="button"
              onClick={() => void handleRetake()}
              disabled={retaking}
              className="duo-btn-primary order-2 inline-flex h-9 shrink-0 items-center px-3.5 text-[13px] sm:order-3 sm:px-4 sm:text-[13.5px]"
            >
              {retaking ? "Starting..." : "Practice again"}
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
          {/* Score Summary Card */}
          <section className="duo-card p-5 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="inline-flex items-center rounded-full border-2 border-[#86EFAC] bg-[#F0FDF4] px-3 py-0.5 text-[11.5px] font-bold text-[#15803D]">
                  Grammar drill complete
                </span>
                <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-[#0F172A]">
                  {resultData.correctCount} of {resultData.totalQuestion} correct
                </h2>
                <p className="mt-1 text-sm font-medium text-[#475569]">
                  Inspect each rule below or generate an AI explanation for any item you missed.
                </p>
              </div>

              <div className="flex items-center gap-4">
                <ProgressRing
                  progress={accuracyPct}
                  size={96}
                  strokeWidth={8}
                  color={accuracyPct >= 70 ? "#58CC02" : "#2563EB"}
                >
                  <div className="text-center">
                    <div className="text-xl font-extrabold tabular-nums text-[#1D4ED8]">
                      {accuracyPct}%
                    </div>
                    <div className="text-[11px] font-bold text-[#64748B]">
                      Accuracy
                    </div>
                  </div>
                </ProgressRing>
              </div>
            </div>

            {/* Per-task breakdown strip */}
            {taskBreakdown.length > 1 && (
              <div className="mt-5 flex flex-wrap gap-2 border-t-2 border-[#F1F5F9] pt-4">
                {taskBreakdown.map((tb) => {
                  const perfect = tb.correct === tb.total;
                  return (
                    <span
                      key={tb.label}
                      className={`inline-flex items-center gap-2 rounded-full border-2 px-3 py-1 text-xs font-bold tabular-nums ${
                        perfect
                          ? "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]"
                      }`}
                    >
                      <span>{tb.label}</span>
                      <span>
                        {tb.correct}/{tb.total}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#F1F5F9] pt-4">
              <div className="flex flex-wrap gap-2">
                {filterTabs.map((item) => {
                  const active = reviewFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setReviewFilter(item.key)}
                      aria-pressed={active}
                      className={`inline-flex h-9 items-center rounded-[12px] border-2 px-4 text-[13px] font-bold tabular-nums transition-all active:translate-y-[1px] ${
                        active
                          ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8]"
                          : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:text-[#1D4ED8]"
                      }`}
                    >
                      {item.label} ({item.count})
                    </button>
                  );
                })}
              </div>

              {filterTabs[1].count > 0 && (
                <button
                  type="button"
                  onClick={handleAnalyzeMistakesInChecker}
                  className="duo-btn-secondary inline-flex h-9 items-center border-[#93C5FD] bg-[#EFF6FF] px-4 text-[13px] text-[#1D4ED8] shadow-[0_3px_0_#BFDBFE]"
                >
                  Open mistakes in AI checker
                </button>
              )}
            </div>
          </section>

          {/* Review Items */}
          <div className="mt-6 space-y-5">
            {filteredResultQuestions.map((q) => {
              const qid = q.id ?? String(q.idx);
              const number = q.displayIdx ?? q.idx;
              const status = getQuestionStatus(q);
              const rawAns = q.id ? resultAnswerById.get(q.id) : undefined;
              const decodedValue = decodeAnswer(rawAns, q);
              const userText = resolveUserAnswerText(q, encodeAnswer(decodedValue));
              const blankKeys = getBlankKeys(q);
              const rawCorrectText = rawAns?.correctAnswerText ?? "";
              const correctText =
                blankKeys.length === 1 && blankKeys[0] === "1"
                  ? rawCorrectText.replace(/^\[?1\]?:\s*/, "")
                  : rawCorrectText;
              const explainState = q.id ? aiExplainByQ[q.id] : undefined;
              const grammarMeta = parseGrammarPrompt(q);
              const inlineCompletion = hasInlineCompletionPrompt(q);
              const showDiff =
                status === "INCORRECT" &&
                Boolean(userText) &&
                Boolean(correctText) &&
                (q.type === "SHORT_ANSWER" || COMPLETION_ANSWER_TYPES.has(q.type));

              return (
                <article
                  key={qid}
                  className={`space-y-4 rounded-[20px] border-2 bg-white p-5 sm:p-6 ${
                    status === "CORRECT"
                      ? "border-[#58CC02] shadow-[0_4px_0_#86EFAC]"
                      : status === "INCORRECT"
                        ? "border-[#FDA4AF] shadow-[0_4px_0_#FECDD3]"
                        : "border-[#E2E8F0] shadow-[0_4px_0_#E2E8F0]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold tabular-nums text-[#0F172A]">
                        Question {number}
                      </span>
                      <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-bold text-[#475569]">
                        {grammarMeta.badge}
                      </span>
                    </div>
                    <span
                      className={`rounded-full border-2 px-3 py-0.5 text-[11.5px] font-bold ${
                        status === "CORRECT"
                          ? "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]"
                          : status === "INCORRECT"
                            ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                      }`}
                    >
                      {status === "CORRECT"
                        ? "Correct"
                        : status === "INCORRECT"
                          ? "Wrong"
                          : "Unanswered"}
                    </span>
                  </div>

                  {!inlineCompletion && (
                    <div className="prose prose-sm max-w-none text-[#0F172A]">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {formatQuestionPrompt(q)}
                      </ReactMarkdown>
                    </div>
                  )}

                  <div className="[&_.completion-prose]:text-[15.5px]">
                    <QuestionRenderer
                      question={q}
                      value={decodedValue}
                      readOnly
                      onChange={() => {}}
                    />
                  </div>

                  <div className="grid gap-3 border-t-2 border-[#F1F5F9] pt-4 sm:grid-cols-2">
                    <div
                      className={`rounded-[14px] border-2 p-3.5 text-sm ${
                        status === "CORRECT"
                          ? "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]"
                          : status === "INCORRECT"
                            ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                      }`}
                    >
                      <span className="font-bold">Your answer: </span>
                      <span className="font-semibold">{userText || "Empty"}</span>
                    </div>
                    {correctText && (
                      <div className="rounded-[14px] border-2 border-[#86EFAC] bg-[#F0FDF4] p-3.5 text-sm text-[#15803D]">
                        <span className="font-bold">Correct answer: </span>
                        <span className="font-semibold">{correctText}</span>
                      </div>
                    )}
                  </div>

                  {showDiff && (
                    <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm">
                      <span className="mr-2 text-xs font-extrabold uppercase tracking-wide text-[#64748B]">
                        Changes:
                      </span>
                      <WordDiff
                        original={userText}
                        improved={correctText}
                        side="inline"
                      />
                    </div>
                  )}

                  {q.explanationMd && (
                    <div className="rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-4 text-sm text-[#334155]">
                      <p className="mb-1 text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                        Rule note
                      </p>
                      <div className="prose prose-sm max-w-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {normalizeMarkdown(q.explanationMd)}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}

                  {rawAns?.ragFeedback != null && (
                    <RagFeedbackCard envelope={rawAns.ragFeedback as RagFeedbackEnvelope} />
                  )}

                  {q.id && status !== "CORRECT" && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => void handleExplainQuestion(q, userText, correctText)}
                        disabled={explainState?.loading}
                        className="duo-btn-secondary inline-flex h-9 items-center px-4 text-[13px] text-[#1D4ED8]"
                      >
                        {explainState?.loading
                          ? "Explaining rule..."
                          : explainState?.data
                            ? "Refresh AI rule breakdown"
                            : "Explain rule with AI"}
                      </button>

                      {explainState?.error && (
                        <p className="mt-2 text-xs font-bold text-[#B91C1C]">
                          Could not fetch AI grammar breakdown right now.
                        </p>
                      )}

                      {explainState?.data && (
                        <div className="mt-4">
                          <GrammarExplainerCard
                            data={explainState.data}
                            errorText={userText || stripMarkdown(q.promptMd ?? "")}
                            defaultExpanded
                          />
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // PRACTICE PHASE
  const allGroups = paper?.sections.flatMap((s) => s.questionGroups ?? []) ?? [];
  const canStepPrev = currentIndex > 0;
  const canStepNext = currentIndex < questions.length - 1;
  const currentGrammar = currentQ ? parseGrammarPrompt(currentQ) : null;
  const currentInlineCompletion = currentQ ? hasInlineCompletionPrompt(currentQ) : false;
  const currentDecoded = currentQ?.id
    ? decodeAnswer({ textAnswer: session.answers[currentQ.id] ?? "" }, currentQ)
    : "";
  const currentSelectedMcqText =
    currentQ &&
    currentGrammar?.kind === "MULTIPLE_CHOICE" &&
    currentQ.id &&
    session.answers[currentQ.id]
      ? resolveUserAnswerText(currentQ, session.answers[currentQ.id])
      : "";
  const showSentencePreview =
    Boolean(currentSelectedMcqText) &&
    currentGrammar?.kind === "MULTIPLE_CHOICE" &&
    /_{3,}/.test(currentQ?.promptMd ?? "");
  const isRewriteOrCorrection =
    currentGrammar?.kind === "ERROR_CORRECTION" ||
    currentGrammar?.kind === "SENTENCE_TRANSFORMATION";

  const handleCopySentenceToEdit = () => {
    if (!currentQ?.id || !currentGrammar?.sentence) return;
    session.changeAnswers({
      ...session.answers,
      [currentQ.id]: encodeAnswer(currentGrammar.sentence),
    });
  };

  const useDuoMcq =
    Boolean(currentQ?.id) &&
    currentQ?.type === "MULTIPLE_CHOICE_SINGLE" &&
    Boolean(currentQ.options?.length) &&
    !currentQ.options?.some((o) => Boolean(o.imageUrl));
  const useDuoRewriteTextarea =
    Boolean(currentQ?.id) &&
    isRewriteOrCorrection &&
    currentQ?.type === "SHORT_ANSWER";

  return (
    <div className="academic-ui bg-[#F8FAFC] pb-24">
      {/* Duolingo 3D Focused Grammar Lesson Top Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[#E2E8F0] bg-white">
        <div className="mx-auto max-w-5xl px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 md:flex-nowrap md:gap-3">
            <Link
              href="/grammar"
              className="duo-btn-secondary order-1 inline-flex h-9 shrink-0 items-center px-3 text-[13px] sm:px-3.5"
            >
              &larr; Back
            </Link>

            <div className="order-3 w-full min-w-0 md:order-2 md:w-auto md:flex-1">
              <h1 className="max-md:line-clamp-2 text-[15px] font-extrabold leading-snug tracking-[-0.01em] text-[#0F172A] md:truncate md:text-[16px]">
                {paper?.title || "Grammar Practice"}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] font-bold text-[#64748B]">
                <span className="tabular-nums">
                  {answeredCount} / {questions.length} answered
                </span>
                {paper?.level && (
                  <span className="inline-flex h-[20px] items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2 text-[10.5px] font-bold leading-none tabular-nums text-[#1D4ED8]">
                    {paper.level}
                  </span>
                )}
              </div>
            </div>

            {/* Focus vs List toggle */}
            <div className="order-4 flex w-full items-center gap-1 rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-1 sm:inline-flex sm:w-auto md:order-3 md:shrink-0">
              {(
                [
                  { id: "focus", label: "Focus" },
                  { id: "all", label: "All questions" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLayoutMode(m.id)}
                  aria-pressed={layoutMode === m.id}
                  className={`inline-flex h-7 flex-1 items-center justify-center whitespace-nowrap rounded-[10px] border-2 px-3 text-[12px] font-bold transition-all sm:flex-initial ${
                    layoutMode === m.id
                      ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_2px_0_#1D4ED8]"
                      : "border-transparent text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={!session.ready || submitting}
              className="duo-btn-primary order-2 inline-flex h-9 shrink-0 items-center px-3.5 text-[13px] md:order-4 md:px-4"
            >
              {submitting ? "Submitting..." : "Check & submit"}
            </button>
          </div>

          {/* Chunky Duolingo Lesson Progress Bar */}
          <div className="mt-3 flex items-center gap-3">
            <div className="duo-progress-track flex-1">
              <div
                className="duo-progress-shine h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#1CB0F6] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="shrink-0 text-xs font-extrabold tabular-nums text-[#15803D]">
              {progressPct}%
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[760px] px-4 pt-6 sm:px-6">
        {(session.error || submitError) && (
          <div
            role="alert"
            className="mb-4 rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-[13.5px] font-bold text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
          >
            {session.error || submitError}
          </div>
        )}

        {!session.ready && !session.error && (
          <p role="status" className="py-8 text-center text-sm font-bold text-[#64748B]">
            Restoring saved answers...
          </p>
        )}

        {session.ready && layoutMode === "focus" && currentQ && currentGrammar && (
          <div className="space-y-4">
            {/* Numbered 3D Stepper Circles */}
            <nav
              aria-label="Grammar question steps"
              className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 py-1.5"
            >
              {questions.map((q, idx) => {
                const qid = q.id;
                const isActive = idx === currentIndex;
                const answered = qid
                  ? hasAnswer({ textAnswer: session.answers[qid] ?? "" }, q)
                  : false;
                return (
                  <button
                    key={qid ?? idx}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-current={isActive ? "step" : undefined}
                    className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full border-2 px-2 pt-[1px] text-[12.5px] font-bold leading-none tabular-nums transition-all active:translate-y-[1px] ${
                      isActive
                        ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_2px_0_#1D4ED8]"
                        : answered
                          ? "border-[#46A302] bg-[#58CC02] text-white shadow-[0_2px_0_#46A302]"
                          : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#38BDF8] hover:text-[#1D4ED8]"
                    }`}
                  >
                    {q.displayIdx ?? q.idx}
                  </button>
                );
              })}
            </nav>

            {/* Optional Context / Section Notes */}
            {currentContextText && (
              <div className="duo-card-sm min-h-[46px] px-4 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13px] font-bold text-[#334155]">
                    Grammar instructions &amp; context
                  </span>
                  <button
                    type="button"
                    onClick={() => setContextOpen((v) => !v)}
                    className="text-[12.5px] font-bold text-[#2563EB] hover:underline"
                  >
                    {contextOpen ? "Hide notes" : "Show notes"}
                  </button>
                </div>
                {contextOpen && (
                  <div className="prose prose-sm mt-3 max-w-none border-t-2 border-[#F1F5F9] pt-3 text-[13.5px] text-[#334155]">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {currentContextText}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            )}

            {/* Focused Question Card */}
            <section className="duo-card space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#F1F5F9] pb-3.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[13px] font-extrabold tabular-nums text-[#1D4ED8]">
                    Question {currentIndex + 1} of {questions.length}
                  </span>
                  <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-[11.5px] font-bold text-[#1D4ED8]">
                    {currentGrammar.badge}
                  </span>
                </div>
                {currentQ.id && (
                  <BookmarkButton
                    questionId={currentQ.id}
                    attemptId={attemptId}
                    skill="GRAMMAR"
                    questionContent={currentQ.promptMd ?? ""}
                    questionType={currentQ.type}
                    className="-mr-1.5"
                  />
                )}
              </div>

              {/* Specialized Grammar Prompt Rendering */}
              {!currentInlineCompletion && (
                <div className="space-y-3.5">
                  {currentGrammar.cue ? (
                    <>
                      <p className="text-[11.5px] font-extrabold uppercase tracking-[0.04em] text-[#1D4ED8]">
                        {currentGrammar.cue}
                      </p>
                      <div
                        className={`rounded-[16px] border-2 p-4 text-[15.5px] font-medium leading-[1.65] text-[#0F172A] ${
                          currentGrammar.kind === "ERROR_CORRECTION"
                            ? "border-[#FCD34D] bg-[#FFFBEB] shadow-[0_3px_0_#FDE68A]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_3px_0_#E2E8F0]"
                        }`}
                      >
                        <div className="prose max-w-none text-[15.5px] leading-[1.65] text-[#0F172A] [&>p]:text-[#0F172A]">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {currentGrammar.sentence}
                          </ReactMarkdown>
                        </div>

                        {isRewriteOrCorrection && (
                          <div className="mt-3 flex justify-end">
                            <button
                              type="button"
                              onClick={handleCopySentenceToEdit}
                              className="duo-btn-secondary inline-flex h-8 items-center px-3.5 text-[12px] text-[#1D4ED8]"
                            >
                              {currentGrammar.kind === "ERROR_CORRECTION"
                                ? "Copy sentence to edit"
                                : "Copy source sentence"}
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  ) : /_{3,}/.test(formatQuestionPrompt(currentQ)) ? (
                    <p className="text-[16px] font-semibold leading-[1.7] text-[#0F172A]">
                      {formatQuestionPrompt(currentQ)
                        .split(/(_{3,})/)
                        .map((part, pIdx) =>
                          /^_{3,}$/.test(part) ? (
                            <span
                              key={`blank-${pIdx}`}
                              className="relative inline-block h-[1em] w-[96px] border-0 border-b-2 border-[#94A3B8] align-[-0.12em]"
                            >
                              <span className="sr-only">{part}</span>
                            </span>
                          ) : (
                            <span key={`txt-${pIdx}`}>{part}</span>
                          )
                        )}
                    </p>
                  ) : (
                    <div className="prose max-w-none text-[15.5px] leading-[1.65] text-[#0F172A] [&>p]:text-[#0F172A]">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {formatQuestionPrompt(currentQ)}
                      </ReactMarkdown>
                    </div>
                  )}

                  {showSentencePreview && (
                    <div className="relative overflow-hidden rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF]/60 py-3 pl-4 pr-4 text-[14px] leading-[1.9] text-[#334155] shadow-[0_3px_0_#DBEAFE]">
                      <span className="mb-1 block text-[11px] font-extrabold uppercase tracking-[0.05em] text-[#1D4ED8]">
                        Preview
                      </span>
                      <p className="m-0 leading-[1.9]">
                        {currentGrammar.sentence.split(/(_{3,})/).map((part, pIdx) =>
                          /^_{3,}$/.test(part) ? (
                            <span
                              key={`prev-${pIdx}`}
                              className="inline-block rounded-[6px] border border-[#93C5FD] bg-[#DBEAFE] px-1.5 py-[2px] font-bold leading-[1.35] text-[#1D4ED8]"
                            >
                              {currentSelectedMcqText}
                            </span>
                          ) : (
                            <span key={`prev-t-${pIdx}`}>{part}</span>
                          )
                        )}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {currentQ.id && (
                useDuoMcq ? (
                  <fieldset className="m-0 border-0 p-0 space-y-2.5">
                    <legend className="sr-only">Choose the best answer</legend>
                    {currentQ.options!.map((opt, idx) => {
                      const parsed = parseOptionLabel(opt.contentMd, idx);
                      const selectedVal = Array.isArray(currentDecoded)
                        ? currentDecoded.map(String)
                        : typeof currentDecoded === "string" && currentDecoded
                          ? [currentDecoded]
                          : [];
                      const isSelected = selectedVal.some((s) => {
                        const norm = s.trim().toLowerCase();
                        return (
                          (opt.id && norm === opt.id.toLowerCase()) ||
                          (opt.contentMd && norm === opt.contentMd.trim().toLowerCase())
                        );
                      });
                      const keycap = idx < 4 ? String(idx + 1) : parsed.badge;
                      return (
                        <button
                          key={opt.id || opt.idx}
                          type="button"
                          aria-pressed={isSelected}
                          aria-label={opt.contentMd || `Option ${idx + 1}`}
                          onClick={() =>
                            session.changeAnswers({
                              ...session.answers,
                              [currentQ.id!]: encodeAnswer(opt.id || opt.contentMd),
                            })
                          }
                          className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left text-[15px] leading-[1.5] ${
                            isSelected ? "duo-choice-active" : "duo-choice text-[#1E293B]"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border-2 pt-[1px] text-[12px] font-extrabold leading-none tabular-nums ${
                              isSelected
                                ? "border-[#1D4ED8] bg-[#2563EB] text-white"
                                : "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569] shadow-[0_2px_0_#E2E8F0]"
                            }`}
                          >
                            {keycap}
                          </span>
                          <span
                            className={`min-w-0 flex-1 ${
                              isSelected ? "font-bold text-[#0F172A]" : "font-semibold text-[#1E293B]"
                            }`}
                          >
                            {parsed.body || opt.contentMd}
                          </span>
                        </button>
                      );
                    })}
                  </fieldset>
                ) : useDuoRewriteTextarea ? (
                  <fieldset className="m-0 border-0 p-0">
                    <legend className="sr-only">Write your revised sentence</legend>
                    <textarea
                      rows={3}
                      aria-label={`Answer to question ${currentQ.displayIdx ?? currentQ.idx}`}
                      value={typeof currentDecoded === "string" ? currentDecoded : ""}
                      onChange={(e) =>
                        session.changeAnswers({
                          ...session.answers,
                          [currentQ.id!]: encodeAnswer(e.target.value),
                        })
                      }
                      placeholder="Type your revised sentence here..."
                      className="duo-input min-h-[116px] w-full resize-none px-4 py-3 text-[15px] leading-[1.6] text-[#0F172A] placeholder:text-[#64748B]"
                    />
                  </fieldset>
                ) : (
                  <div className="[&_.completion-prose]:text-[15.5px]">
                    <QuestionRenderer
                      question={currentQ}
                      value={currentDecoded}
                      multilineShortAnswer={isRewriteOrCorrection}
                      onChange={(next) =>
                        session.changeAnswers({
                          ...session.answers,
                          [currentQ.id!]: encodeAnswer(next),
                        })
                      }
                    />
                  </div>
                )
              )}
            </section>

            {/* Bottom Step Navigation */}
            <div className="duo-card-sm flex items-center justify-between gap-2 px-3 py-2.5 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-3 sm:px-4 sm:py-3">
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={!canStepPrev}
                className="duo-btn-secondary inline-flex h-10 shrink-0 items-center whitespace-nowrap px-3 text-[13px] sm:justify-self-start sm:px-4 sm:text-[13.5px]"
              >
                &larr; Previous
              </button>

              <div className="shrink-0 text-center">
                <span className="block text-[13px] font-bold tabular-nums text-[#334155]">
                  {currentIndex + 1} / {questions.length}
                </span>
                <span className="hidden sm:block text-[11px] font-medium text-[#64748B]">
                  Keys: &larr;/&rarr; step{currentGrammar.kind === "MULTIPLE_CHOICE" ? " · 1–4 pick option" : ""}
                </span>
              </div>

              {canStepNext ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                  }
                  className="duo-btn-primary inline-flex h-10 shrink-0 items-center whitespace-nowrap px-3 text-[13px] sm:justify-self-end sm:px-4 sm:text-[13.5px]"
                >
                  <span>
                    Next<span className="hidden sm:inline"> question</span> &rarr;
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="duo-btn-primary inline-flex h-10 shrink-0 items-center whitespace-nowrap px-3 text-[13px] sm:justify-self-end sm:px-4 sm:text-[13.5px]"
                >
                  Finish &amp; submit
                </button>
              )}
            </div>
          </div>
        )}

        {session.ready && layoutMode === "all" && (
          <div className="space-y-6">
            <QuestionPanel
              attemptId={attemptId}
              skill="grammar"
              questions={questions}
              questionGroups={allGroups}
              sectionInstructions={paper?.sections
                .map((s) => normalizeMarkdown(s.passageMd ?? s.instructionsMd ?? ""))
                .filter(Boolean)
                .join("\n\n")}
              answers={session.answers}
              onAnswersChange={session.changeAnswers}
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={submitting}
                className="duo-btn-primary inline-flex h-10 items-center px-5 text-[13.5px]"
              >
                {submitting ? "Submitting..." : "Check & submit"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit Grammar Drill?"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="duo-btn-secondary inline-flex h-10 items-center px-4 text-[13.5px]"
            >
              Keep practicing
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="duo-btn-primary inline-flex h-10 items-center px-5 text-[13.5px]"
            >
              {submitting ? "Checking..." : "Submit now"}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[#334155]">
          You have answered{" "}
          <span className="font-bold tabular-nums text-[#1D4ED8]">{answeredCount}</span> of{" "}
          <span className="font-bold tabular-nums text-[#0F172A]">{questions.length}</span> questions.
          {answeredCount < questions.length
            ? ` ${questions.length - answeredCount} ${
                questions.length - answeredCount === 1
                  ? "question is"
                  : "questions are"
              } still unanswered.`
            : " Ready to check your score and rule explanations!"}
        </p>
      </Modal>
    </div>
  );
}
