"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import BookmarkButton from "@/components/BookmarkButton";
import Modal from "@/components/Modal";
import { RagFeedbackCard } from "@/components/rag/RagFeedbackCard";
import { GrammarExplainerCard } from "@/app/attempts/[attemptId]/components/grammar/GrammarExplainerCard";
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

function resolveUserAnswerText(
  q: InternalDeliveryQuestion,
  encodedValue: string
): string {
  const value = decodeAnswer({ textAnswer: encodedValue }, q);
  const resolveOption = (optionId: string) => {
    const match = q.options?.find(
      (o) => o.id?.toLowerCase() === optionId.toLowerCase()
    );
    return match?.contentMd ?? optionId;
  };
  if (Array.isArray(value)) {
    return q.type === "FLOW_CHART"
      ? value.join(" -> ")
      : value.map(resolveOption).join(", ");
  }
  if (typeof value === "string") {
    return resolveOption(value);
  }
  if (value && typeof value === "object" && "steps" in value && Array.isArray((value as { steps?: unknown }).steps)) {
    return ((value as { steps: string[] }).steps).join(" -> ");
  }
  if (value && typeof value === "object") {
    return Object.entries(value)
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
        const payload = (res as { data?: { data?: Record<string, unknown> } })?.data?.data ??
          (res as { data?: Record<string, unknown> })?.data;
        const status = typeof payload?.status === "string" ? payload.status.toUpperCase() : "";
        const paperFromApi = (payload?.paper as InternalDeliveryExam | undefined) ?? rawPaper;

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
          throw new Error("Grammar practice paper is missing.");
        }

        setRawPaper(paperFromApi);
        setPhase("practice");
      } catch (err) {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Could not load this grammar practice session."
        );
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
    } catch (err) {
      setConfirmOpen(false);
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Could not submit your answers. Your draft is preserved locally."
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
      const payload = (res as { data?: { data?: Record<string, unknown> } })?.data?.data ??
        (res as { data?: Record<string, unknown> })?.data;
      const newAttemptId =
        (typeof payload?.attemptId === "string" && payload.attemptId) ||
        (typeof payload?.id === "string" && payload.id) ||
        "";
      if (!newAttemptId) throw new Error("Missing new attempt ID.");
      if (payload?.paper) {
        setAttempt({ ...(payload as unknown as AttemptStartData), attemptId: newAttemptId });
      }
      router.replace(`/grammar/practice/${newAttemptId}`);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not restart this drill."
      );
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
        return userText ? `${promptText} -> ${userText}` : promptText;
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
      <div className="min-h-screen bg-[var(--background)] px-4 py-12">
        <div className="mx-auto max-w-3xl rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-8 text-center">
          <p role="status" className="font-bold text-[var(--text-muted)]">
            Loading grammar practice...
          </p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="min-h-screen bg-[var(--background)] px-4 py-12">
        <div
          role="alert"
          className="mx-auto max-w-xl rounded-[2rem] border-[3px] border-red-200 bg-white p-8 text-center"
        >
          <h1
            className="text-xl font-bold text-[var(--foreground)]"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            Could not open grammar practice
          </h1>
          <p className="mt-2 text-sm text-[var(--destructive)]">{loadError}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/grammar"
              className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-6 py-2.5 text-sm font-bold text-white hover:bg-[var(--primary-hover)]"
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
      <div className="min-h-screen bg-[var(--background)] pb-12">
        <header className="sticky top-0 z-30 border-b-[3px] border-[var(--border)] bg-white px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/grammar"
                className="shrink-0 rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-4 py-2 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] sm:text-sm"
              >
                Back to Grammar
              </Link>
              <h1
                className="truncate text-base font-bold text-[var(--foreground)] sm:text-lg"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                {resultData.paper.title}
              </h1>
            </div>

            <button
              type="button"
              onClick={() => void handleRetake()}
              disabled={retaking}
              className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2 text-xs font-bold text-white hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-60 sm:text-sm"
            >
              {retaking ? "Starting..." : "Practice again"}
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
          {/* Score Summary Card */}
          <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="inline-block rounded-full border-[2px] border-blue-200 bg-[var(--primary-light)] px-3 py-1 text-xs font-bold text-[var(--primary-dark)]">
                  Grammar drill complete
                </span>
                <h2
                  className="mt-3 text-2xl font-extrabold text-[var(--foreground)] sm:text-3xl"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  {resultData.correctCount} of {resultData.totalQuestion} correct
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Inspect each rule below or generate an AI explanation for any item you missed.
                </p>
              </div>

              <div className="flex items-center gap-4">
                <div className="rounded-[1.5rem] border-[3px] border-blue-200 bg-[var(--primary-light)] px-6 py-4 text-center">
                  <div
                    className="text-3xl font-extrabold text-[var(--primary-dark)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {accuracyPct}%
                  </div>
                  <div className="text-xs font-bold text-[var(--primary-dark)]">Accuracy</div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-[2px] border-[var(--border)] pt-5">
              <div className="flex flex-wrap gap-2">
                {filterTabs.map((item) => {
                  const active = reviewFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setReviewFilter(item.key)}
                      aria-pressed={active}
                      className={`rounded-full border-[2px] px-4 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
                        active
                          ? "border-[var(--primary-dark)] bg-[var(--primary)] text-white"
                          : "border-[var(--border)] bg-white text-[var(--text-body)] hover:border-[var(--primary)]"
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
                  className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-4 py-2 text-xs font-bold text-[var(--primary-dark)] hover:border-[var(--primary)] sm:text-sm"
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
              const correctText = rawAns?.correctAnswerText ?? "";
              const explainState = q.id ? aiExplainByQ[q.id] : undefined;

              return (
                <article
                  key={qid}
                  className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="text-sm font-bold text-[var(--foreground)]"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      Question {number}
                    </span>
                    <span
                      className={`rounded-full border-[2px] px-3 py-1 text-xs font-bold ${
                        status === "CORRECT"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : status === "INCORRECT"
                            ? "border-red-200 bg-red-50 text-[var(--destructive)]"
                            : "border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]"
                      }`}
                    >
                      {status === "CORRECT"
                        ? "Correct"
                        : status === "INCORRECT"
                          ? "Wrong"
                          : "Unanswered"}
                    </span>
                  </div>

                  <div className="prose prose-sm max-w-none text-[var(--foreground)]">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {formatQuestionPrompt(q)}
                    </ReactMarkdown>
                  </div>

                  <QuestionRenderer
                    question={q}
                    value={decodedValue}
                    readOnly
                    onChange={() => {}}
                  />

                  <div className="grid gap-3 border-t-[2px] border-[var(--border)] pt-4 sm:grid-cols-2">
                    <div className="rounded-2xl border-[2px] border-[var(--border)] bg-[var(--background)] p-3.5 text-sm">
                      <span className="font-bold text-[var(--text-muted)]">Your answer: </span>
                      <span className="font-semibold text-[var(--foreground)]">
                        {userText || "Empty"}
                      </span>
                    </div>
                    {correctText && (
                      <div className="rounded-2xl border-[2px] border-emerald-200 bg-emerald-50/70 p-3.5 text-sm">
                        <span className="font-bold text-emerald-800">Correct answer: </span>
                        <span className="font-semibold text-emerald-900">{correctText}</span>
                      </div>
                    )}
                  </div>

                  {q.explanationMd && (
                    <div className="rounded-2xl border-[2px] border-blue-200 bg-[var(--primary-light)]/60 p-4 text-sm text-[var(--text-body)]">
                      <p className="mb-1 text-xs font-bold text-[var(--primary-dark)]">
                        Rule note
                      </p>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {normalizeMarkdown(q.explanationMd)}
                      </ReactMarkdown>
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
                        className="rounded-full border-[2px] border-[var(--border)] bg-white px-4 py-2 text-xs font-bold text-[var(--primary)] hover:border-[var(--primary)] active:scale-[0.98] disabled:opacity-60"
                      >
                        {explainState?.loading
                          ? "Explaining rule..."
                          : explainState?.data
                            ? "Refresh AI rule breakdown"
                            : "Explain rule with AI"}
                      </button>

                      {explainState?.error && (
                        <p className="mt-2 text-xs font-semibold text-[var(--destructive)]">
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

  return (
    <div className="min-h-screen bg-[var(--background)] pb-14">
      {/* Focused Grammar Top Bar */}
      <header className="sticky top-0 z-30 border-b-[3px] border-[var(--border)] bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/grammar"
              className="shrink-0 rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-4 py-2 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] sm:text-sm"
            >
              Back
            </Link>
            <div className="min-w-0">
              <h1
                className="truncate text-base font-bold text-[var(--foreground)] sm:text-lg"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                {paper?.title || "Grammar Practice"}
              </h1>
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-muted)]">
                <span style={{ fontFamily: "var(--font-mono)" }}>
                  {answeredCount} / {questions.length} answered
                </span>
                {paper?.level && (
                  <span className="rounded-full border-[2px] border-blue-200 bg-[var(--primary-light)] px-2 py-0.5 text-[10px] text-[var(--primary-dark)]">
                    {paper.level}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Focus vs List toggle */}
            <div className="inline-flex rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] p-0.5">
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
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    layoutMode === m.id
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--foreground)]"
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
              className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2 text-xs font-bold text-white hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-50 sm:text-sm"
            >
              {submitting ? "Submitting..." : "Check & submit"}
            </button>
          </div>
        </div>

        {/* Clean thin progress track */}
        <div className="mx-auto mt-3 h-2 max-w-6xl overflow-hidden rounded-full bg-[var(--background)] border-[2px] border-[var(--border)]">
          <div
            className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        {(session.error || submitError) && (
          <div
            role="alert"
            className="mb-5 rounded-[2rem] border-[3px] border-red-200 bg-red-50 px-5 py-4 text-sm font-bold text-[var(--destructive)]"
          >
            {session.error || submitError}
          </div>
        )}

        {!session.ready && !session.error && (
          <p role="status" className="py-8 text-center font-bold text-[var(--text-muted)]">
            Restoring saved answers...
          </p>
        )}

        {session.ready && layoutMode === "focus" && currentQ && (
          <div className="space-y-5">
            {/* Numbered Step Pills */}
            <nav
              aria-label="Grammar question steps"
              className="flex items-center gap-2 overflow-x-auto py-1"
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
                    className={`h-9 min-w-9 shrink-0 rounded-full border-[2px] px-3 text-xs font-bold transition-all ${
                      isActive
                        ? "border-[var(--primary-dark)] bg-[var(--primary)] text-white"
                        : answered
                          ? "border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary-dark)]"
                          : "border-[var(--border)] bg-white text-[var(--text-body)] hover:border-[var(--primary)]"
                    }`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {q.displayIdx ?? q.idx}
                  </button>
                );
              })}
            </nav>

            {/* Optional Context / Section Notes */}
            {currentContextText && (
              <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-[var(--primary-dark)]">
                    Grammar instructions & context
                  </span>
                  <button
                    type="button"
                    onClick={() => setContextOpen((v) => !v)}
                    className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-3 py-1 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
                  >
                    {contextOpen ? "Hide notes" : "Show notes"}
                  </button>
                </div>
                {contextOpen && (
                  <div className="prose prose-sm mt-4 max-w-none border-t-[2px] border-[var(--border)] pt-4 text-[var(--text-body)]">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {currentContextText}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            )}

            {/* Focused Question Card */}
            <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-[2px] border-[var(--border)] pb-4">
                <span
                  className="text-sm font-bold text-[var(--primary-dark)]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  Question {currentIndex + 1} of {questions.length}
                </span>
                {currentQ.id && (
                  <BookmarkButton
                    questionId={currentQ.id}
                    attemptId={attemptId}
                    skill="GRAMMAR"
                    questionContent={currentQ.promptMd ?? ""}
                    questionType={currentQ.type}
                  />
                )}
              </div>

              <div className="prose max-w-none text-base text-[var(--foreground)] sm:text-lg">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {formatQuestionPrompt(currentQ)}
                </ReactMarkdown>
              </div>

              {currentQ.id && (
                <QuestionRenderer
                  question={currentQ}
                  value={decodeAnswer(
                    { textAnswer: session.answers[currentQ.id] ?? "" },
                    currentQ
                  )}
                  onChange={(next) =>
                    session.changeAnswers({
                      ...session.answers,
                      [currentQ.id!]: encodeAnswer(next),
                    })
                  }
                />
              )}
            </section>

            {/* Bottom Step Navigation */}
            <div className="flex items-center justify-between gap-3 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-4">
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={!canStepPrev}
                className="rounded-full border-[2px] border-[var(--border)] bg-white px-5 py-2.5 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-40"
              >
                Previous
              </button>

              <span
                className="text-xs font-bold text-[var(--text-muted)]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {currentIndex + 1} / {questions.length}
              </span>

              {canStepNext ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                  }
                  className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--primary-hover)] active:scale-[0.98]"
                >
                  Next question
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--primary-hover)] active:scale-[0.98]"
                >
                  Finish & submit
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
                className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-7 py-3 text-sm font-bold text-white hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-50"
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
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="rounded-full border-[2px] border-[var(--border)] bg-white px-5 py-2 text-sm font-bold text-[var(--text-body)] hover:border-[var(--primary)]"
            >
              Keep practicing
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2 text-sm font-bold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              {submitting ? "Checking..." : "Submit now"}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-[var(--text-body)]">
          You have answered{" "}
          <span className="font-bold text-[var(--primary-dark)]">{answeredCount}</span> of{" "}
          <span className="font-bold">{questions.length}</span> questions.
          {answeredCount < questions.length
            ? ` ${questions.length - answeredCount} questions are still unanswered.`
            : " Ready to check your score and rule explanations!"}
        </p>
      </Modal>
    </div>
  );
}
