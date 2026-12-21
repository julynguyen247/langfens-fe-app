"use client";

import dynamic from "next/dynamic";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";
import Modal from "@/components/Modal";
import {
  getWritingExamById,
  getWritingHistoryById,
  getWritingJob,
  gradeWritingAsync,
  type WritingGradingJobStatus,
} from "@/services/writing";
import { autoSaveAttempt } from "@/services/attempts";
import { motion } from "framer-motion";
import { formatTime } from "./shared";

interface WritingDraft {
  answer: string;
  deadlineMs: number;
  durationSec: number;
  parentSubmissionId?: string;
  jobId?: string;
}

function readWritingDraft(key: string): WritingDraft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WritingDraft>;
    if (typeof parsed !== "object" || !parsed) return null;
    return {
      answer: typeof parsed.answer === "string" ? parsed.answer : "",
      deadlineMs:
        typeof parsed.deadlineMs === "number" && Number.isFinite(parsed.deadlineMs)
          ? parsed.deadlineMs
          : 0,
      durationSec:
        typeof parsed.durationSec === "number" && Number.isFinite(parsed.durationSec)
          ? parsed.durationSec
          : 0,
      parentSubmissionId:
        typeof parsed.parentSubmissionId === "string"
          ? parsed.parentSubmissionId
          : undefined,
      jobId: typeof parsed.jobId === "string" ? parsed.jobId : undefined,
    };
  } catch {
    return null;
  }
}

function writeWritingDraft(key: string, draft: WritingDraft) {
  try {
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // ignore quota / private mode
  }
}

function clearWritingDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function resolveWordTarget(examObj: Record<string, unknown> | null, title: string): number {
  const minWords = Number(examObj?.minWords);
  if (Number.isFinite(minWords) && minWords > 0) return minWords;
  const rawType = examObj?.examType ?? examObj?.taskType;
  if (rawType === 2) return 250;
  if (rawType === 1) return 150;
  if (typeof rawType === "string" && rawType.trim()) {
    const norm = rawType.trim();
    if (/^(?:2|task[\s_-]*2|writing[\s_-]*task[\s_-]*2)$/i.test(norm) || /task[\s_-]*2/i.test(norm)) {
      return 250;
    }
    if (/^(?:1|task[\s_-]*1|writing[\s_-]*task[\s_-]*1)$/i.test(norm) || /task[\s_-]*1/i.test(norm)) {
      return 150;
    }
  }
  const partNumber = Number(examObj?.partNumber);
  if (partNumber === 2) return 250;
  if (partNumber === 1) return 150;

  const metaHay = [examObj?.unitLabel, examObj?.slug, examObj?.tag, examObj?.tags, title]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ");
  if (/task[\s_-]*2/i.test(metaHay)) return 250;
  if (/task[\s_-]*1/i.test(metaHay)) return 150;

  if (typeof examObj?.taskText === "string") {
    const promptMatch = examObj.taskText.match(
      /(?:at\s+least|minimum(?:\s+of)?)\s+(\d{2,3})\s+words?/i
    );
    if (promptMatch) {
      const parsed = Number(promptMatch[1]);
      if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 500) return parsed;
    }
  }

  return /task\s*2|task2/i.test(title) ? 250 : 150;
}

const WritingAssistRail = dynamic(
  () => import("../components/writing/WritingAssistRail"),
  { ssr: false }
);

export function WritingScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reviseFrom = searchParams.get("reviseFrom") || undefined;
  const { setLoading } = useLoadingStore();

  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const examId =
    (attempt as any)?.paper?.id ?? (attempt as any)?.examId ?? attemptId;
  const draftKey = `writing-draft:${examId}${reviseFrom ? `:${reviseFrom}` : ""}`;

  const [exam, setExam] = useState<any | null>(null);
  const [loadingExam, setLoadingExam] = useState(true);
  const [errorExam, setErrorExam] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [answer, setAnswer] = useState("");
  const [wordCount, setWordCount] = useState(0);
  const [durationSec, setDurationSec] = useState(2400);
  const [deadlineMs, setDeadlineMs] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState(2400);
  const [parentSubmissionId, setParentSubmissionId] = useState<string | undefined>(
    reviseFrom
  );
  const [revisionBaseWordCount, setRevisionBaseWordCount] = useState<number | null>(null);
  const [grading, setGrading] = useState(false);
  const [gradingStatusText, setGradingStatusText] = useState<string>("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [draftSavedNotice, setDraftSavedNotice] = useState<string>("");
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  const hydratedExpiredRef = useRef(false);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const [assistMounted, setAssistMounted] = useState(false);
  const [assistWord, setAssistWord] = useState("");
  const [mobileTab, setMobileTab] = useState<"prompt" | "editor">("prompt");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

  const pollGradingJob = useCallback(
    async (jobId: string, activeDraft: WritingDraft) => {
      const POLL_MS = 2500;
      const MAX_WAIT_MS = 180_000;
      const startedAt = Date.now();

      const step = async () => {
        if (!mountedRef.current) return;
        try {
          const res = await getWritingJob(jobId);
          if (!mountedRef.current) return;
          const job = (res.data?.data ?? res.data) as WritingGradingJobStatus | undefined;
          const status = String(job?.status ?? "").trim().toUpperCase();

          // ponytail: BE WritingGradingJobWorker emits SUCCEEDED; accept COMPLETED too for contract resilience
          if (status === "SUCCEEDED" || status === "COMPLETED") {
            const submissionId = job?.submissionId ?? job?.result?.submissionId;
            clearWritingDraft(draftKey);
            setGrading(false);
            setLoading(false);
            submittingRef.current = false;
            setGradingStatusText("");
            if (submissionId) {
              router.push(`/attempts/${submissionId}?source=writing`);
            } else {
              setSubmitError(
                "Your essay was graded, but we could not open the results page automatically. Please check your History."
              );
            }
            return;
          }

          if (status === "FAILED" || status === "ERROR" || status === "CANCELLED") {
            writeWritingDraft(draftKey, { ...activeDraft, jobId: undefined });
            setGrading(false);
            setLoading(false);
            submittingRef.current = false;
            setGradingStatusText("");
            setSubmitError(
              job?.error ||
                "Grading failed on the AI worker. Your draft is preserved—please retry."
            );
            return;
          }

          setGradingStatusText(
            status === "PROCESSING"
              ? "AI examiner is grading your essay..."
              : "Queued for AI grading..."
          );

          if (Date.now() - startedAt >= MAX_WAIT_MS) {
            writeWritingDraft(draftKey, { ...activeDraft, jobId: undefined });
            setGrading(false);
            setLoading(false);
            submittingRef.current = false;
            setGradingStatusText("");
            setSubmitError(
              "Grading is taking longer than expected. Your draft is preserved—check History or try submitting again."
            );
            return;
          }

          pollTimerRef.current = setTimeout(() => {
            void step();
          }, POLL_MS);
        } catch {
          if (!mountedRef.current) return;
          if (Date.now() - startedAt >= MAX_WAIT_MS) {
            writeWritingDraft(draftKey, { ...activeDraft, jobId: undefined });
            setGrading(false);
            setLoading(false);
            submittingRef.current = false;
            setGradingStatusText("");
            setSubmitError(
              "Lost connection while checking grading status. Your draft is saved—please retry."
            );
            return;
          }
          pollTimerRef.current = setTimeout(() => {
            void step();
          }, POLL_MS);
        }
      };

      await step();
    },
    [draftKey, router, setLoading]
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      if (submittingRef.current) {
        setLoading(false);
        submittingRef.current = false;
      }
    };
  }, [setLoading]);

  useEffect(() => {
    let cancelled = false;

    async function fetchExam() {
      try {
        setLoadingExam(true);
        setErrorExam(null);

        let loadedExam: any = null;
        if (attempt && (attempt as any).taskText) {
          loadedExam = attempt;
        } else {
          const res = await getWritingExamById(examId);
          if (cancelled) return;
          loadedExam = res.data?.data ?? null;
        }
        if (cancelled) return;
        setExam(loadedExam);

        if (!loadedExam) return;

        const targetWords = resolveWordTarget(loadedExam, loadedExam?.title ?? "Writing Task");
        const resolvedDurationSec =
          typeof loadedExam?.durationMin === "number" && loadedExam.durationMin > 0
            ? loadedExam.durationMin * 60
            : typeof (attempt as any)?.durationSec === "number" && (attempt as any).durationSec > 0
              ? (attempt as any).durationSec
              : targetWords >= 250
                ? 40 * 60
                : 20 * 60;
        setDurationSec(resolvedDurationSec);

        const rawDraft = readWritingDraft(draftKey);
        const isStaleExpiredEmptyDraft = Boolean(
          rawDraft &&
            !rawDraft.jobId &&
            rawDraft.deadlineMs > 0 &&
            rawDraft.deadlineMs <= Date.now() &&
            rawDraft.answer.trim().length === 0
        );
        if (isStaleExpiredEmptyDraft) {
          clearWritingDraft(draftKey);
        }
        const existingDraft = isStaleExpiredEmptyDraft ? null : rawDraft;
        let initialAnswer = existingDraft?.answer ?? "";
        const resolvedParentId = reviseFrom ?? existingDraft?.parentSubmissionId;
        if (resolvedParentId) setParentSubmissionId(resolvedParentId);

        if (!initialAnswer && reviseFrom) {
          try {
            const histRes = await getWritingHistoryById(reviseFrom);
            if (cancelled) return;
            const histData = histRes.data?.data ?? histRes.data;
            if (typeof histData?.essayRaw === "string" && histData.essayRaw.trim()) {
              initialAnswer = histData.essayRaw;
              setRevisionBaseWordCount(
                typeof histData.wordCount === "number"
                  ? histData.wordCount
                  : countWords(histData.essayRaw)
              );
            }
          } catch {
            // Allow user to write fresh revision even if v1 fetch fails
          }
        }

        const hasValidExistingDeadline =
          Boolean(existingDraft?.deadlineMs && existingDraft.deadlineMs > 0) &&
          (!existingDraft?.durationSec ||
            existingDraft.durationSec === resolvedDurationSec ||
            Boolean(existingDraft.jobId));
        const resolvedDeadline = hasValidExistingDeadline
          ? existingDraft!.deadlineMs
          : Date.now() + resolvedDurationSec * 1000;
        const isHydratedExpiredDraft = Boolean(
          hasValidExistingDeadline &&
            !existingDraft?.jobId &&
            resolvedDeadline <= Date.now()
        );
        hydratedExpiredRef.current = isHydratedExpiredDraft;

        setAnswer(initialAnswer);
        setWordCount(countWords(initialAnswer));
        setDeadlineMs(resolvedDeadline);
        setSecondsLeft(Math.max(0, Math.ceil((resolvedDeadline - Date.now()) / 1000)));
        if (isHydratedExpiredDraft) {
          setSubmitError(
            "Time expired on your saved draft. Reset the timer or click Submit when ready."
          );
        }

        const hydratedDraft: WritingDraft = {
          answer: initialAnswer,
          deadlineMs: resolvedDeadline,
          durationSec: resolvedDurationSec,
          parentSubmissionId: resolvedParentId,
          jobId: existingDraft?.jobId,
        };
        writeWritingDraft(draftKey, hydratedDraft);

        if (existingDraft?.jobId && !submittingRef.current) {
          submittingRef.current = true;
          setGrading(true);
          setLoading(true);
          setGradingStatusText("Resuming AI grading...");
          void pollGradingJob(existingDraft.jobId, hydratedDraft);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled)
          setErrorExam("Could not load writing test. Please try again.");
      } finally {
        if (!cancelled) setLoadingExam(false);
      }
    }

    void fetchExam();
    return () => {
      cancelled = true;
    };
  }, [examId, attempt, draftKey, reviseFrom, reloadNonce, pollGradingJob, setLoading]);

  const doSubmitRef = useRef<(auto?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    if (!deadlineMs || loadingExam || !exam) return;
    if (hydratedExpiredRef.current) {
      setSecondsLeft(0);
      return;
    }
    let expired = false;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0 && !expired) {
        expired = true;
        void doSubmitRef.current(true);
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [deadlineMs, loadingExam, exam]);

  const handleResetTimer = () => {
    const nextDeadline = Date.now() + durationSec * 1000;
    hydratedExpiredRef.current = false;
    setDeadlineMs(nextDeadline);
    setSecondsLeft(durationSec);
    setSubmitError(null);
    writeWritingDraft(draftKey, {
      answer,
      deadlineMs: nextDeadline,
      durationSec,
      parentSubmissionId,
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    setAnswer(v);
    setWordCount(countWords(v));
    if (submitError) setSubmitError(null);

    const activeDeadline = deadlineMs || Date.now() + durationSec * 1000;
    writeWritingDraft(draftKey, {
      answer: v,
      deadlineMs: activeDeadline,
      durationSec,
      parentSubmissionId,
    });
    setDraftSavedNotice("Saved locally");

    // If backed by an attempt-service attempt paper, also sync server autosave
    const firstSection = (attempt as any)?.paper?.sections?.[0];
    const firstQuestion = firstSection?.questions?.[0] ?? firstSection?.questionGroups?.[0]?.questions?.[0];
    if (attempt && firstSection?.id && firstQuestion?.id && attemptId !== examId) {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        void autoSaveAttempt(attemptId, {
          answers: [
            {
              questionId: firstQuestion.id,
              sectionId: firstSection.id,
              selectedOptionIds: [],
              textAnswer: v,
            },
          ],
          clientRevision: Date.now(),
        })
          .then(() => setDraftSavedNotice("Saved to server"))
          .catch(() => {});
      }, 1200);
    }
  };

  // Capture the word at the caret on double-click so the assist panel can
  // look it up immediately. The native browser selection is what we want
  // (a single token like "education" not the whole sentence).
  const handleTextareaDoubleClick = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const sel = (typeof window !== "undefined"
      ? window.getSelection()
      : null)?.toString();
    const text = (sel && sel.trim()) || answer;
    const match = text.match(/[A-Za-z][A-Za-z'-]*/);
    if (match) {
      setAssistWord(match[0].toLowerCase());
      setAssistMounted(true);
      setAssistOpen(true);
    }
  };

  const handleOpenConfirmSubmit = () => {
    if (!exam?.taskText?.trim()) {
      setSubmitError("This writing prompt is currently unavailable, so submission is disabled.");
      return;
    }
    if (!answer.trim()) {
      setSubmitError("Please write your response before submitting.");
      return;
    }
    setSubmitError(null);
    setConfirmOpen(true);
  };

  const doSubmit = useCallback(async (auto = false) => {
    if (!exam?.taskText?.trim()) {
      if (!auto) {
        setSubmitError("This writing prompt is currently unavailable, so submission is disabled.");
      }
      return;
    }
    if (!answer.trim()) {
      if (auto) {
        setSubmitError("Time expired. Write your response and click Submit when ready.");
      } else {
        setSubmitError("Please write your response before submitting.");
      }
      return;
    }

    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitError(null);
    const timeSpent = Math.max(1, durationSec - secondsLeft);
    const wordTarget = resolveWordTarget(exam, exam?.title ?? "");
    const taskType = wordTarget >= 250 ? "WRITING_TASK2" : "WRITING_TASK1";
    const activeDraft: WritingDraft = {
      answer,
      deadlineMs: deadlineMs || Date.now(),
      durationSec,
      parentSubmissionId,
    };

    try {
      setGrading(true);
      setLoading(true);
      setGradingStatusText("Submitting essay for AI grading...");

      const res = await gradeWritingAsync(exam?.id ?? examId, answer, timeSpent, {
        taskType,
        parentSubmissionId,
      });
      const payload = res.data?.data ?? res.data;
      const jobId: string | undefined = payload?.jobId;
      const directSubmissionId: string | undefined = payload?.submissionId ?? payload?.id;

      if (jobId) {
        const draftWithJob = { ...activeDraft, jobId };
        writeWritingDraft(draftKey, draftWithJob);
        await pollGradingJob(jobId, draftWithJob);
        return;
      }

      if (directSubmissionId) {
        clearWritingDraft(draftKey);
        setGrading(false);
        setLoading(false);
        submittingRef.current = false;
        router.push(`/attempts/${directSubmissionId}?source=writing`);
        return;
      }

      setGrading(false);
      setLoading(false);
      submittingRef.current = false;
      setSubmitError(
        "Your essay was submitted, but we could not track the grading job. Please check your History."
      );
    } catch (e) {
      console.error(e);
      setGrading(false);
      setLoading(false);
      submittingRef.current = false;
      setGradingStatusText("");
      setSubmitError(
        "Could not submit your essay for grading. Your draft is still here—please try again."
      );
    }
  }, [answer, deadlineMs, draftKey, durationSec, exam, examId, parentSubmissionId, pollGradingJob, router, secondsLeft, setLoading]);

  doSubmitRef.current = doSubmit;

  const handleConfirmSubmit = async () => {
    setConfirmOpen(false);
    await doSubmit(false);
  };

  if (loadingExam) {
    return (
      <div className="h-full bg-[#F8FAFC] flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#2563EB]" />
        <p className="text-sm text-[#64748B] font-semibold">Loading writing test...</p>
      </div>
    );
  }

  if (errorExam) {
    return (
      <div className="h-full bg-[#F8FAFC] flex flex-col items-center justify-center p-6 gap-4 text-center">
        <p role="alert" className="text-sm text-[#DC2626] font-semibold">{errorExam}</p>
        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          className="duo-btn-primary h-10 px-5 text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="h-full bg-[#F8FAFC] flex items-center justify-center p-6">
        <p className="text-sm text-[#64748B] font-semibold">
          Writing test not found. Go back and try again.
        </p>
      </div>
    );
  }

  const examTitle: string = exam?.title ?? "Writing Task";
  const writingPrompt: string =
    typeof exam?.taskText === "string" ? exam.taskText.trim() : "";
  const hasPrompt = writingPrompt.length > 0;

  const wordTarget = resolveWordTarget(exam, examTitle);
  const isTask1 = wordTarget < 250;
  const taskImageUrl =
    typeof (exam as any)?.imageUrl === "string" ? (exam as any).imageUrl.trim() : "";
  const wordProgress = Math.min(100, Math.round((wordCount / wordTarget) * 100));
  const reachedTarget = wordCount >= wordTarget;

  return (
    <>
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#F8FAFC]">
        {/* Mobile / Tablet switcher */}
        <div className="lg:hidden flex shrink-0 gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
          <button
            type="button"
            onClick={() => setMobileTab("prompt")}
            aria-pressed={mobileTab === "prompt"}
            className={`inline-flex h-9 flex-1 items-center justify-center rounded-[12px] border-2 px-3 text-sm font-bold transition-all active:translate-y-[1px] active:shadow-none ${
              mobileTab === "prompt"
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
            }`}
          >
            Prompt
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("editor")}
            aria-pressed={mobileTab === "editor"}
            className={`inline-flex h-9 flex-1 items-center justify-center rounded-[12px] border-2 px-3 text-sm font-bold tabular-nums transition-all active:translate-y-[1px] active:shadow-none ${
              mobileTab === "editor"
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
            }`}
          >
            Your Response ({wordCount})
          </button>
        </div>

        <div className="flex flex-col lg:flex-row flex-1 min-h-0 overflow-hidden">
          {/* LEFT: PROMPT */}
          <div className={`w-full lg:w-1/2 flex-1 lg:flex-none overflow-y-auto exam-scroll p-5 sm:p-6 ${mobileTab === "prompt" ? "block" : "hidden lg:block"}`}>
            {/* Accent strip */}
            <div className="mx-auto max-w-xl">
              <div className="flex items-center justify-end mb-4">
                <span className="text-xs font-bold tabular-nums text-[#64748B]">
                  Target: {wordTarget} words
                </span>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="duo-card p-5 sm:p-6"
              >
                {/* Task badge */}
                <span className="inline-block rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] shadow-[0_2px_0_#FDE68A] text-xs font-bold px-3.5 py-1 mb-4">
                  {examTitle}
                </span>

                {/* Prompt heading */}
                <h2 className="text-xl font-bold text-[#0F172A] mb-3 leading-tight">
                  Your task
                </h2>

                {/* Prompt body */}
                {hasPrompt ? (
                  <p className="text-[15px] leading-[1.75] text-[#1E293B] whitespace-pre-line">
                    {writingPrompt}
                  </p>
                ) : (
                  <div
                    role="alert"
                    className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-sm font-semibold text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
                  >
                    The prompt for this writing task is currently unavailable. Please return to Practice and choose another task.
                  </div>
                )}

              {/* Task image */}
              {taskImageUrl && (
                <div className="mt-5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={taskImageUrl}
                    alt={`${examTitle} chart`}
                    className="w-full h-auto rounded-[14px] border-2 border-[#E2E8F0] bg-white"
                  />
                </div>
              )}

              {/* Tips footer */}
              <div className="mt-6 pt-5 border-t-2 border-dashed border-[#E2E8F0]">
                <p className="text-sm font-bold text-[#0F172A] mb-2.5 flex items-center gap-2">
                  <span className="w-1.5 h-4 rounded-full bg-[#1CB0F6] inline-block" />
                  Quick tips
                </p>
                <ul className="text-sm text-[#475569] space-y-2">
                  <li className="flex gap-2">
                    <span className="text-[#2563EB] font-bold tabular-nums">1.</span>
                    <span>Write at least <strong className="text-[#0F172A]">{wordTarget} words</strong> for a strong response.</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[#2563EB] font-bold tabular-nums">2.</span>
                    <span>
                      {isTask1
                        ? "Plan your structure: introduction, overview, and key details."
                        : "Plan your structure: intro, body, conclusion."}
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[#2563EB] font-bold tabular-nums">3.</span>
                    <span>Check spelling and grammar before submitting.</span>
                  </li>
                </ul>
              </div>
            </motion.div>
          </div>
        </div>

          {/* RIGHT: EDITOR */}
          <div className={`w-full lg:w-1/2 flex-1 lg:flex-none flex flex-col bg-white relative lg:border-l-2 border-[#E2E8F0] min-h-0 ${mobileTab === "editor" ? "flex" : "hidden lg:flex"}`}>

          {/* Editor header */}
          <div className="shrink-0 h-14 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between px-5">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-[10px] bg-[#EFF6FF] border-2 border-[#93C5FD] shadow-[0_2px_0_#BFDBFE] inline-flex items-center justify-center leading-none pt-[1px]">
                <span className="text-[#2563EB] font-bold text-sm">W</span>
              </span>
              <div>
                <p className="text-sm font-bold text-[#0F172A] leading-tight">
                  Your response
                </p>
                <p className="text-[11px] text-[#64748B] font-semibold leading-tight">
                  {parentSubmissionId
                    ? `Revision draft${revisionBaseWordCount != null ? ` (previous: ${revisionBaseWordCount} words)` : ""}`
                    : draftSavedNotice || "Type directly in the box below"}
                </p>
              </div>
            </div>

            {/* Word target ring + assist toggle */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAssistMounted(true);
                  setAssistOpen((v) => !v);
                }}
                title="Open dictionary & translate"
                className={`h-9 px-3 rounded-[12px] font-bold text-xs border-2 transition-all active:translate-y-[2px] inline-flex items-center gap-1.5 ${
                  assistOpen
                    ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8] active:shadow-[0_1px_0_#1D4ED8]"
                    : "border-[#CBD5E1] bg-white text-[#1D4ED8] shadow-[0_3px_0_#CBD5E1] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:shadow-[0_3px_0_#BAE6FD] active:shadow-[0_1px_0_#BAE6FD]"
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-[6px] inline-flex items-center justify-center leading-none pt-[1px] text-[10px] font-bold ${
                    assistOpen ? "bg-white/20 text-white" : "bg-[#EFF6FF] text-[#2563EB] border border-[#93C5FD]"
                  }`}
                >
                  A
                </span>
                Assist
              </button>
              <div className="relative w-10 h-10">
                <svg viewBox="0 0 36 36" className="w-10 h-10 -rotate-90">
                  <circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="3.5"
                  />
                  <motion.circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke={reachedTarget ? "#58CC02" : "#2563EB"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray="94.2"
                    initial={{ strokeDashoffset: 94.2 }}
                    animate={{ strokeDashoffset: 94.2 - (94.2 * wordProgress) / 100 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                  />
                </svg>
                <span
                  className={`absolute inset-0 flex items-center justify-center leading-none pt-[1px] text-[10px] font-bold tabular-nums ${reachedTarget ? "text-[#15803D]" : "text-[#64748B]"}`}
                >
                  {wordProgress}%
                </span>
              </div>
            </div>
          </div>

          {/* Word count progress bar */}
          <div className="shrink-0 px-5 pt-3 pb-1.5">
            <div className="flex items-center justify-between mb-1.5">
              <span
                className={`text-xs font-bold ${reachedTarget ? "text-[#15803D]" : "text-[#64748B]"}`}
              >
                {reachedTarget
                  ? "Target reached"
                  : `${wordTarget - wordCount} words to go`}
              </span>
              <span
                className={`text-xs font-bold tabular-nums ${reachedTarget ? "text-[#15803D]" : "text-[#64748B]"}`}
              >
                {wordCount} / {wordTarget}
              </span>
            </div>
            <div className="duo-progress-track w-full">
              <motion.div
                className={`h-full rounded-full duo-progress-shine ${
                  reachedTarget ? "bg-[#58CC02]" : "bg-[#2563EB]"
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${wordProgress}%` }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              />
            </div>
            {wordTarget === 150 && wordCount > 0 && wordCount < 150 && (
              <p role="status" className="mt-1.5 text-xs font-bold text-[#B45309]">
                Task 1 essays under 150 words receive a length penalty. Write {150 - wordCount} more words.
              </p>
            )}
          </div>

          {/* Typing area */}
          <div className="relative flex-1 min-h-0">
            <textarea
              ref={textareaRef}
              value={answer}
              onChange={handleChange}
              onDoubleClick={handleTextareaDoubleClick}
              className="w-full h-full p-5 sm:p-6 resize-none outline-none exam-scroll text-[15px] text-[#0F172A] leading-[1.75] selection:bg-[#EFF6FF] bg-white placeholder:text-[#94A3B8]"
              placeholder="Start typing your answer here. Tip: outline 2 to 3 main ideas before you begin writing. Double-click a word to look it up."
              spellCheck={false}
              autoFocus
            />
          </div>

          {/* Inline submit error banner */}
          {submitError && (
            <div
              role="alert"
              className="shrink-0 mx-5 mb-2 flex items-center justify-between gap-3 rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3.5 py-2.5 text-xs font-bold text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
            >
              <span>{submitError}</span>
              <div className="flex items-center gap-2 shrink-0">
                {secondsLeft === 0 && !grading && (
                  <button
                    type="button"
                    onClick={handleResetTimer}
                    className="inline-flex h-7 items-center justify-center rounded-[10px] border-2 border-[#FDA4AF] bg-white px-2.5 text-[11px] font-bold text-[#B91C1C] transition-colors hover:bg-[#FFE4E6] whitespace-nowrap"
                  >
                    Reset timer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSubmitError(null)}
                  aria-label="Dismiss error"
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#B91C1C] hover:bg-[#FFE4E6]"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Status bar */}
          <div className="shrink-0 min-h-16 border-t-2 border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 flex items-center justify-between gap-3 z-10">

            {/* Stats */}
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="flex flex-col">
                <span className="text-[11px] font-bold text-[#64748B] tracking-wide">
                  Words
                </span>
                <span
                  className={`text-xl font-bold tabular-nums leading-none mt-1 ${reachedTarget ? "text-[#15803D]" : "text-[#0F172A]"}`}
                >
                  {wordCount}
                </span>
              </div>
              <div className="w-[2px] h-9 rounded-full bg-[#E2E8F0]" />
              <div className="flex flex-col">
                <span className="text-[11px] font-bold text-[#64748B] tracking-wide">
                  Time Left
                </span>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`text-xl font-bold tabular-nums leading-none ${secondsLeft <= 120 ? "text-[#DC2626]" : "text-[#0F172A]"}`}>
                    {formatTime(secondsLeft)}
                  </span>
                  {secondsLeft === 0 && !grading && !submitError && (
                    <button
                      type="button"
                      onClick={handleResetTimer}
                      className="inline-flex h-6 items-center justify-center rounded-[8px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-2 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
                    >
                      Reset timer
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Submit */}
            <button
              type="button"
              onClick={handleOpenConfirmSubmit}
              disabled={grading || !hasPrompt}
              className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm"
            >
              {grading ? gradingStatusText || "Grading..." : parentSubmissionId ? "Submit Revision" : "Submit Answer"}
            </button>
          </div>
          </div>
        </div>
      </div>

      {/* Assist rail (dictionary + translate) — loaded on first open */}
      {assistMounted && (
        <WritingAssistRail
          open={assistOpen}
          onClose={() => setAssistOpen(false)}
          initialWord={assistWord}
        />
      )}

      {/* Confirmation Modal */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit Writing Answer"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSubmit}
              className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm"
            >
              Submit
            </button>
          </div>
        }
      >
        <div className="space-y-2 text-sm text-[#334155]">
          <p>
            Are you sure you want to submit your writing for grading?
          </p>
          {wordCount < wordTarget && (
            <p className="rounded-[12px] border-2 border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#B45309]">
              Your essay has {wordCount} words (recommended minimum: {wordTarget} words). Submitting below {wordTarget} words may lower your Task score.
            </p>
          )}
          <span className="block text-[#64748B] tabular-nums">
            Word count: <strong className="text-[#0F172A]">{wordCount}</strong> · Time left: <strong className="text-[#0F172A]">{formatTime(secondsLeft)}</strong>
          </span>
        </div>
      </Modal>
    </>
  );
}
