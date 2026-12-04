"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";
import Modal from "@/components/Modal";
import { getWritingExamById, gradeWriting } from "@/services/writing";
import { motion } from "framer-motion";
import { formatTime } from "./shared";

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
  return /task\s*2|task2/i.test(title) ? 250 : 150;
}

const WritingAssistRail = dynamic(
  () => import("../components/writing/WritingAssistRail"),
  { ssr: false }
);

export function WritingScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const { setLoading } = useLoadingStore();

  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const examId =
    (attempt as any)?.paper?.id ?? (attempt as any)?.examId ?? attemptId;

  const [exam, setExam] = useState<any | null>(null);
  const [loadingExam, setLoadingExam] = useState(true);
  const [errorExam, setErrorExam] = useState<string | null>(null);

  const [answer, setAnswer] = useState("");
  const [wordCount, setWordCount] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [grading, setGrading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [assistOpen, setAssistOpen] = useState(false);
  const [assistMounted, setAssistMounted] = useState(false);
  const [assistWord, setAssistWord] = useState("");
  const [mobileTab, setMobileTab] = useState<"prompt" | "editor">("prompt");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchExam() {
      try {
        setLoadingExam(true);
        setErrorExam(null);

        if (attempt && (attempt as any).taskText) {
          if (!cancelled) setExam(attempt);
          return;
        }

        const res = await getWritingExamById(examId);
        if (cancelled) return;
        setExam(res.data?.data ?? null);
      } catch (e) {
        console.error(e);
        if (!cancelled)
          setErrorExam("Could not load writing test. Please try again.");
      } finally {
        if (!cancelled) setLoadingExam(false);
      }
    }

    fetchExam();
    return () => {
      cancelled = true;
    };
  }, [examId, attempt]);

  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    setAnswer(v);
    setWordCount(v.trim().split(/\s+/).filter(Boolean).length);
    if (submitError) setSubmitError(null);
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

  const doSubmit = async () => {
    if (!exam?.taskText?.trim()) {
      setSubmitError("This writing prompt is currently unavailable, so submission is disabled.");
      return;
    }
    if (!answer.trim()) {
      setSubmitError("Please write your response before submitting.");
      return;
    }

    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitError(null);
    try {
      setGrading(true);
      setLoading(true);

      const res = await gradeWriting(exam?.id ?? examId, answer, seconds);
      const payload = res.data?.data;
      const submissionId = payload?.submissionId ?? payload?.id;

      if (submissionId) {
        router.push(`/attempts/${submissionId}?source=writing`);
      } else {
        setSubmitError(
          "Your essay was graded, but we could not open the results page automatically. Please check your History."
        );
      }
    } catch (e) {
      console.error(e);
      setSubmitError(
        "Could not submit your essay for grading. Your draft is still here—please try again."
      );
    } finally {
      setGrading(false);
      setLoading(false);
      submittingRef.current = false;
    }
  };

  const handleConfirmSubmit = async () => {
    setConfirmOpen(false);
    await doSubmit();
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
      <div className="h-full bg-[#F8FAFC] flex items-center justify-center p-6">
        <p className="text-sm text-[#DC2626] font-semibold">{errorExam}</p>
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
              {(exam as any)?.imageUrl && (
                <div className="mt-5">
                  <Image
                    src={(exam as any).imageUrl}
                    alt={`${examTitle} chart`}
                    width={800}
                    height={500}
                    unoptimized
                    className="w-full h-auto rounded-[14px] border-2 border-[#E2E8F0]"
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
                    <span>Plan your structure: intro, body, conclusion.</span>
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
                  Type directly in the box below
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
                  Time
                </span>
                <span className="text-xl font-bold tabular-nums text-[#0F172A] leading-none mt-1">
                  {formatTime(seconds)}
                </span>
              </div>
            </div>

            {/* Submit */}
            <button
              type="button"
              onClick={handleOpenConfirmSubmit}
              disabled={grading || !hasPrompt}
              className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm"
            >
              {grading ? "Grading..." : "Submit Answer"}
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
        <p className="text-sm text-[#334155]">
          Are you sure you want to submit your writing for grading?
          <br />
          <span className="text-[#64748B] tabular-nums">Word count: <strong className="text-[#0F172A]">{wordCount}</strong> · Time: <strong className="text-[#0F172A]">{formatTime(seconds)}</strong></span>
        </p>
      </Modal>
    </>
  );
}
