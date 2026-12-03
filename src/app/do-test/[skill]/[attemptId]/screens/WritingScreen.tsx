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
    if (!answer.trim()) {
      alert("You haven't written anything yet.");
      return;
    }
    setConfirmOpen(true);
  };

  const doSubmit = async () => {
    if (!answer.trim()) {
      alert("You haven't written anything yet.");
      return;
    }

    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      setGrading(true);
      setLoading(true);

      const res = await gradeWriting(exam?.id ?? examId, answer, seconds);
      const payload = res.data?.data;
      const submissionId =
        payload?.submissionId ?? (payload as any)?.submissionId;

      if (submissionId) router.push(`/attempts/${submissionId}?source=writing`);
      else alert("Grading complete but submissionId not found.");
    } catch (e) {
      console.error(e);
      alert("Grading failed!");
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
      <div className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-[4px] border-[var(--border)] border-t-[var(--primary)]" />
        <p className="text-sm text-[var(--text-muted)] font-bold">Loading writing test...</p>
      </div>
    );
  }

  if (errorExam) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
        <p className="text-sm text-[var(--destructive)] font-bold">{errorExam}</p>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
        <p className="text-sm text-[var(--text-muted)] font-bold">
          Writing test not found. Go back and try again.
        </p>
      </div>
    );
  }

  const examTitle: string = exam?.title ?? "Writing Task";
  const writingPrompt: string =
    exam?.taskText ??
    "Write an essay of at least 150 words on the following topic:\n\nDo you think technology improves the quality of life? Why or why not?";

  // Heuristic: Task 2 essays require 250 words; Task 1 requires 150.
  const isTaskTwo = /task\s*2|task2/i.test(examTitle);
  const wordTarget = isTaskTwo ? 250 : 150;
  const wordProgress = Math.min(100, Math.round((wordCount / wordTarget) * 100));
  const reachedTarget = wordCount >= wordTarget;

  const formatTimeLeft = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <>
      <div className="flex flex-col h-full w-full overflow-hidden bg-[var(--background)]">
        {/* Mobile / Tablet switcher */}
        <div className="lg:hidden flex shrink-0 border-b-[2px] border-[var(--border)] bg-white">
          <button
            type="button"
            onClick={() => setMobileTab("prompt")}
            aria-pressed={mobileTab === "prompt"}
            className={`flex-1 px-4 py-3 font-bold text-sm transition-colors ${
              mobileTab === "prompt"
                ? "text-[var(--primary)] border-b-[2px] border-[var(--primary)] bg-[var(--primary-light)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            Prompt
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("editor")}
            aria-pressed={mobileTab === "editor"}
            className={`flex-1 px-4 py-3 font-bold text-sm transition-colors ${
              mobileTab === "editor"
                ? "text-[var(--primary)] border-b-[2px] border-[var(--primary)] bg-[var(--primary-light)]"
                : "text-[var(--text-muted)]"
            }`}
          >
            Your Response ({wordCount})
          </button>
        </div>

        <div className="flex flex-col lg:flex-row flex-1 min-h-0 overflow-hidden">
          {/* LEFT: PROMPT */}
          <div className={`w-full lg:w-1/2 flex-1 lg:flex-none overflow-y-auto p-4 sm:p-6 ${mobileTab === "prompt" ? "block" : "hidden lg:block"}`}>
            {/* Accent strip */}
            <div className="mx-auto max-w-xl">
              <div className="flex items-center justify-between mb-4">
                <span
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--primary-light)] text-[var(--primary-dark)] text-xs font-bold px-4 py-1.5 border-[2px] border-blue-200"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />
                  Step 1 of 1
                </span>
                <span
                  className="text-xs font-bold text-[var(--text-muted)]"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  Target: {wordTarget} words
                </span>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="bg-white border-[3px] border-[var(--border)] rounded-[2rem] p-5 sm:p-8"
              >
                {/* Task badge */}
                <span
                  className="inline-block rounded-full bg-[var(--primary)] text-white text-xs font-bold px-4 py-1.5 mb-5 border-[2px] border-[var(--primary-dark)]"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  {examTitle}
                </span>

                {/* Prompt heading */}
                <h2
                  className="text-2xl font-bold text-[var(--foreground)] mb-3 leading-tight"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  Your task
                </h2>

                {/* Prompt body */}
                <p className="text-base sm:text-lg leading-[1.85] text-[var(--text-body)] whitespace-pre-line">
                  {writingPrompt}
                </p>

              {/* Task image */}
              {(exam as any)?.imageUrl && (
                <div className="mt-6">
                  <Image
                    src={(exam as any).imageUrl}
                    alt={`${examTitle} chart`}
                    width={800}
                    height={500}
                    className="w-full h-auto rounded-2xl border-[3px] border-[var(--border)]"
                  />
                </div>
              )}

              {/* Tips footer */}
              <div className="mt-8 pt-6 border-t-[2px] border-dashed border-[var(--border)]">
                <p
                  className="text-sm font-bold text-[var(--primary-dark)] mb-3 flex items-center gap-2"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  <span className="w-1.5 h-5 rounded-full bg-[var(--primary)] inline-block" />
                  Quick tips
                </p>
                <ul className="text-sm text-[var(--text-body)] space-y-2">
                  <li className="flex gap-2">
                    <span className="text-[var(--primary)] font-bold">1.</span>
                    <span>Write at least <strong>{wordTarget} words</strong> for a strong response.</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--primary)] font-bold">2.</span>
                    <span>Plan your structure: intro, body, conclusion.</span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[var(--primary)] font-bold">3.</span>
                    <span>Check spelling and grammar before submitting.</span>
                  </li>
                </ul>
              </div>
            </motion.div>
          </div>
        </div>

          {/* RIGHT: EDITOR */}
          <div className={`w-full lg:w-1/2 flex-1 lg:flex-none flex flex-col bg-white relative lg:border-l-[3px] border-[var(--border)] min-h-0 ${mobileTab === "editor" ? "flex" : "hidden lg:flex"}`}>

          {/* Editor header */}
          <div className="shrink-0 h-14 border-b-[2px] border-[var(--border)] bg-[var(--primary-light)] flex items-center justify-between px-5">
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-lg bg-white border-[2px] border-blue-200 flex items-center justify-center">
                <span className="text-[var(--primary)] font-bold text-sm" style={{ fontFamily: "var(--font-heading)" }}>W</span>
              </span>
              <div>
                <p
                  className="text-sm font-bold text-[var(--foreground)] leading-tight"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  Your response
                </p>
                <p
                  className="text-[11px] text-[var(--text-muted)] font-bold leading-tight"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  Type directly in the box below
                </p>
              </div>
            </div>

            {/* Word target ring + assist toggle */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setAssistMounted(true);
                  setAssistOpen((v) => !v);
                }}
                title="Open dictionary & translate"
                className={`h-10 px-3 rounded-full font-bold text-xs border-[2px] transition-all flex items-center gap-1.5 ${
                  assistOpen
                    ? "bg-[var(--primary)] text-white border-[var(--primary-dark)]"
                    : "bg-white text-[var(--primary)] border-blue-200 hover:border-[var(--primary)]"
                }`}
                style={{ fontFamily: "var(--font-heading)" }}
              >
                <span
                  className="w-5 h-5 rounded-md bg-[var(--primary-light)] border-[2px] border-blue-200 flex items-center justify-center text-[10px]"
                  style={{ color: "var(--primary)" }}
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
                    stroke="var(--border)"
                    strokeWidth="4"
                  />
                  <motion.circle
                    cx="18"
                    cy="18"
                    r="15"
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="94.2"
                    initial={{ strokeDashoffset: 94.2 }}
                    animate={{ strokeDashoffset: 94.2 - (94.2 * wordProgress) / 100 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                  />
                </svg>
                <span
                  className={`absolute inset-0 flex items-center justify-center text-[10px] font-bold ${reachedTarget ? "text-[var(--primary)]" : "text-[var(--text-muted)]"}`}
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {wordProgress}%
                </span>
              </div>
            </div>
          </div>

          {/* Word count progress bar */}
          <div className="shrink-0 px-5 pt-3 pb-1">
            <div className="flex items-center justify-between mb-1.5">
              <span
                className="text-[11px] font-bold text-[var(--text-muted)]"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                {reachedTarget
                  ? "Target reached"
                  : `${wordTarget - wordCount} words to go`}
              </span>
              <span
                className={`text-[11px] font-bold ${reachedTarget ? "text-[var(--primary)]" : "text-[var(--text-muted)]"}`}
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {wordCount} / {wordTarget}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--background)] overflow-hidden border-[2px] border-[var(--border)]">
              <motion.div
                className="h-full rounded-full bg-[var(--primary)]"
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
              className="w-full h-full p-4 sm:p-8 resize-none outline-none text-base sm:text-lg text-[var(--foreground)] leading-[1.85] selection:bg-[var(--primary-light)] bg-white placeholder:text-[var(--text-muted)] placeholder:italic"
              placeholder="Start typing your answer here. Tip: outline 2 to 3 main ideas before you begin writing. Double-click a word to look it up."
              spellCheck={false}
              autoFocus
            />
          </div>

          {/* Status bar */}
          <div className="shrink-0 min-h-18 border-t-[2px] border-[var(--border)] bg-[var(--background)] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 z-10">

            {/* Stats */}
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="flex flex-col">
                <span
                  className="text-[11px] font-bold text-[var(--text-muted)] tracking-wide"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  Words
                </span>
                <span
                  className={`text-xl sm:text-2xl font-bold leading-none mt-0.5 ${reachedTarget ? "text-[var(--primary)]" : "text-[var(--foreground)]"}`}
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {wordCount}
                </span>
              </div>
              <div className="w-px h-10 bg-[var(--border)]" />
              <div className="flex flex-col">
                <span
                  className="text-[11px] font-bold text-[var(--text-muted)] tracking-wide"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  Time
                </span>
                <span
                  className="text-xl sm:text-2xl font-bold text-[var(--foreground)] leading-none mt-0.5"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {formatTimeLeft(seconds)}
                </span>
              </div>
            </div>

            {/* Submit */}
            <motion.button
              onClick={handleOpenConfirmSubmit}
              disabled={grading}
              whileTap={grading ? undefined : { scale: 0.97 }}
              className={`font-bold py-2.5 sm:py-3 px-5 sm:px-8 rounded-full text-sm transition-all duration-150 ${
                grading
                  ? "bg-[var(--border)] text-[var(--text-muted)] cursor-not-allowed border-[2px] border-[var(--border)]"
                  : "bg-[var(--primary)] text-white border-[2px] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)]"
              }`}
              style={{ fontFamily: "var(--font-heading)" }}
            >
              {grading ? "Grading..." : "Submit Answer"}
            </motion.button>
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
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="px-5 py-2.5 rounded-full border-[2px] border-[var(--border)] text-[var(--text-body)] font-bold text-sm hover:border-[var(--primary)] transition-all duration-150"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSubmit}
              className="px-5 py-2.5 rounded-full bg-[var(--primary)] text-white font-bold text-sm border-[2px] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)] transition-all duration-150"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Submit
            </button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-body)]">
          Are you sure you want to submit your writing for grading?
          <br />
          <span className="text-[var(--text-muted)]">Word count: <strong>{wordCount}</strong> -- Time: <strong>{formatTimeLeft(seconds)}</strong></span>
        </p>
      </Modal>
    </>
  );
}
