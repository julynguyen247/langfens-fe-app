"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion } from "framer-motion";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { getAttemptDetail } from "@/services/attempts";
import { uploadFile } from "@/services/speaking";
import { normalizeExamPaper, sectionQuestions, hasAnswer } from "@/features/exam/contract";
import { useExamSession } from "@/features/exam/useExamSession";
import { getAttemptDeadline } from "@/features/exam/deadline";
import type { InternalDeliveryExam } from "@/features/exam/types";
import QuestionPanel from "@/features/exam/components/QuestionPanel";
import PassageView from "@/features/exam/components/PassageView";
import YouTubePlayer from "@/features/exam/components/AudioPlayer";
import { useScopedAudioRecorder } from "@/app/speaking/roleplay/useScopedAudioRecorder";
import { webmToWavFile } from "@/utils/audio";
import { useLoadingStore } from "@/stores/loading";
import { Group, Panel } from "react-resizable-panels";
import { formatTestTime as formatTime } from "@/lib/time";
import Modal from "@/components/Modal";

type QA = Record<string, string>;
type Tab = "reading" | "listening" | "writing" | "speaking";

type SpeakingSource = "none" | "record" | "upload";
type NoticeState = { kind: "error" | "success"; text: string } | null;

function alignQuestionRangeMarkdown(
  md: string | null | undefined,
  startNum?: number,
  endNum?: number,
  options?: { stripLeadingHeading?: boolean }
): string {
  if (!md) return "";
  let text = md.replace(/\\n/g, "\n");
  if (options?.stripLeadingHeading) {
    text = text.replace(
      /^\s*(?:#{1,6}\s*\*{0,2}questions?\s+\d+(?:\s*[–—-]\s*\d+)?\s*:?\*{0,2}\s*(?:\r?\n+|$)|\*\*questions?\s+\d+(?:\s*[–—-]\s*\d+)?\s*:?\*\*\s*(?::\s*|\s*[–—-]\s+|\r?\n+|$))/i,
      ""
    );
  }
  if (
    typeof startNum === "number" &&
    typeof endNum === "number" &&
    Number.isFinite(startNum) &&
    Number.isFinite(endNum) &&
    endNum > startNum
  ) {
    const expectedSpan = endNum - startNum;
    text = text.replace(
      /\b(questions?)\s+(\d+)\s*([–—-])\s*(\d+)\b/gi,
      (match, word: string, rawStart: string, dash: string, rawEnd: string) => {
        const s = Number(rawStart);
        const e = Number(rawEnd);
        if (e - s === expectedSpan && (s !== startNum || e !== endNum)) {
          return `${word} ${startNum}${dash}${endNum}`;
        }
        return match;
      }
    );
  }
  return text.trim();
}

function deriveWritingWordTarget(
  section?: { title?: string; instructionsMd?: string | null } | null,
  question?: { promptMd?: string | null } | null
): number {
  const combined = `${section?.title ?? ""} ${section?.instructionsMd ?? ""} ${question?.promptMd ?? ""}`.replace(
    /[*_`]/g,
    ""
  );
  // Match explicit range like "Write 120–150 words" (use upper target) before broad fallbacks
  const rangeMatch = combined.match(/\b\d{2,3}\s*[–—-]\s*(\d{2,3})\s+words?\b/i);
  if (rangeMatch) {
    const parsed = Number(rangeMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 500) return parsed;
  }
  const explicitMatch = combined.match(
    /(?:at\s+least|minimum(?:\s+of)?|about|around)\s+(\d{2,3})\s+words?/i
  );
  if (explicitMatch) {
    const parsed = Number(explicitMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 500) return parsed;
  }
  if (/\btask\s*2\b/i.test(combined)) return 250;
  if (/\btask\s*1\b/i.test(combined)) return 150;
  if (/\bessay\b/i.test(combined) && !/\bshort\s+essay\b/i.test(combined)) return 250;
  return 150;
}

export default function MultiSkillAttemptPage() {
  const router = useRouter();
  const { attemptId } = useParams() as { attemptId: string };
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const { setLoading } = useLoadingStore();
  const [activeTab, setActiveTab] = useState<Tab>("reading");
  const [readingSecIdx, setReadingSecIdx] = useState(0);
  const [listeningSecIdx, setListeningSecIdx] = useState(0);
  const [writingTaskIdx, setWritingTaskIdx] = useState(0);
  const [speakingTaskIdx, setSpeakingTaskIdx] = useState(0);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isDesktop, setIsDesktop] = useState(true);
  const [readingMobilePane, setReadingMobilePane] = useState<"passage" | "questions">("passage");
  const [listeningInstructionsOpen, setListeningInstructionsOpen] = useState(false);
  const [writingMobilePane, setWritingMobilePane] = useState<"prompt" | "editor">("prompt");
  const lastAnswersRef = useRef<QA>({});

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    setIsDesktop(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  const [speakingSource, setSpeakingSource] = useState<SpeakingSource>("none");
  const initialSecondsLeft = Number.isFinite(attempt?.timeLeft) && (attempt?.timeLeft ?? 0) > 0
    ? (attempt!.timeLeft as number)
    : attempt?.durationSec ?? 3600;
  const [secondsLeft, setSecondsLeft] = useState(initialSecondsLeft);

  const { status, startRecording, stopRecording, mediaBlobUrl, clearBlobUrl, recorderError } =
    useScopedAudioRecorder(true, activeTab === "speaking");

  const [seconds, setSeconds] = useState(0);
  const [uploading, setUploading] = useState(false);

  const isRecording = status === "recording";
  const recordDisabled = uploading || speakingSource === "upload" || status === "acquiring" || status === "stopping";
  const uploadDisabled = uploading || (speakingSource === "record" && status !== "idle");

  const resetSpeaking = () => {
    clearBlobUrl();
    setSeconds(0);
    setSpeakingSource("none");
    setNotice(null);
    if (speakingQuestion) {
      const next = { ...lastAnswersRef.current };
      next[String(speakingQuestion.id)] = "";

      lastAnswersRef.current = next;
      setAnswers(next);
    }
  };

  const sections = useMemo(() => attempt?.paper ? normalizeExamPaper(attempt.paper as unknown as InternalDeliveryExam).sections : [], [attempt?.paper]);
  const allQuestions = useMemo(() => sections.flatMap(sectionQuestions), [sections]);
  const session = useExamSession(attemptId, allQuestions, !!attempt);
  const answers = session.answers;
  const setAnswers = session.changeAnswers;
  lastAnswersRef.current = answers;
  const setAttempt = useAttemptStore(s => s.setAttempt);
  useEffect(() => {
    if (attempt) return;
    let cancelled = false;
    setRestoreError(null);
    getAttemptDetail(attemptId).then(response => {
      if (cancelled) return;
      const data = response.data?.data;
      if (!data?.paper) throw new Error("Snapshot missing");
      setAttempt({ ...data, attemptId, durationSec: data.durationSec ?? data.paper.durationMin * 60, timeLeft: data.timeLeftSec ?? data.timeLeft });
    }).catch(() => { if (!cancelled) setRestoreError("Could not restore this attempt. Please try again or return to history."); });
    return () => { cancelled = true; };
  }, [attempt, attemptId, setAttempt, reloadNonce]);

  const readingQuestionsApi = useMemo(
    () =>
      allQuestions.filter((q) => String(q.skill).toLowerCase() === "reading"),
    [allQuestions]
  );

  const readingSections = useMemo(
    () =>
      sections.filter((s) =>
        sectionQuestions(s).some(
          (q) => String(q.skill).toLowerCase() === "reading"
        )
      ),
    [sections]
  );

  const activeReadingSection =
    readingSections[readingSecIdx] ?? readingSections[0];

  const listeningSections = useMemo(
    () =>
      sections.filter(
        (s) =>
          sectionQuestions(s).some(
            (q) => String(q.skill).toLowerCase() === "listening"
          ) ||
          (Boolean(s.audioUrl) &&
            !sectionQuestions(s).some((q) =>
              ["reading", "writing", "speaking"].includes(
                String(q.skill).toLowerCase()
              )
            ))
      ),
    [sections]
  );

  const activeListeningSection =
    listeningSections[listeningSecIdx] ?? listeningSections[0];

  const listeningQuestionsApi = useMemo(
    () =>
      allQuestions.filter((q) => String(q.skill).toLowerCase() === "listening"),
    [allQuestions]
  );

  const writingTasks = useMemo(
    () =>
      sections.flatMap((section) =>
        sectionQuestions(section)
          .filter((q) => String(q.skill).toLowerCase() === "writing")
          .map((question) => ({ section, question }))
      ),
    [sections]
  );

  const activeWritingTask = writingTasks[writingTaskIdx] ?? writingTasks[0] ?? null;
  const writingSection = activeWritingTask?.section ?? null;
  const writingQuestion = activeWritingTask?.question ?? null;

  const speakingTasks = useMemo(
    () =>
      sections.flatMap((section) =>
        sectionQuestions(section)
          .filter((q) => String(q.skill).toLowerCase() === "speaking")
          .map((question) => ({ section, question }))
      ),
    [sections]
  );

  const activeSpeakingTask =
    speakingTasks[speakingTaskIdx] ?? speakingTasks[0] ?? null;
  const speakingSection = activeSpeakingTask?.section ?? null;
  const speakingQuestion = activeSpeakingTask?.question ?? null;

  const readingUiQuestions = useMemo(() => {
    const source =
      readingSections.length > 1 && activeReadingSection
        ? sectionQuestions(activeReadingSection).filter(
            (q) => String(q.skill).toLowerCase() === "reading"
          )
        : readingQuestionsApi;
    return source
      .slice()
      .sort((a, b) => (a.displayIdx ?? a.idx) - (b.displayIdx ?? b.idx));
  }, [readingSections.length, activeReadingSection, readingQuestionsApi]);

  const readingRange = useMemo(() => {
    if (readingUiQuestions.length === 0) return { start: undefined, end: undefined };
    const first = readingUiQuestions[0];
    const last = readingUiQuestions[readingUiQuestions.length - 1];
    return {
      start: first.displayIdx ?? first.idx,
      end: last.displayIdx ?? last.idx,
    };
  }, [readingUiQuestions]);

  const readingSectionInstructions = useMemo(
    () =>
      alignQuestionRangeMarkdown(
        activeReadingSection?.instructionsMd,
        readingRange.start,
        readingRange.end,
        { stripLeadingHeading: true }
      ),
    [activeReadingSection?.instructionsMd, readingRange.start, readingRange.end]
  );

  const readingQuestionGroups = useMemo(() => {
    const rawGroups =
      readingSections.length > 1 && activeReadingSection
        ? activeReadingSection.questionGroups ?? []
        : sections.flatMap((s) => s.questionGroups ?? []);
    const visibleById = new Map(readingUiQuestions.map((q) => [q.id, q]));
    return rawGroups.map((group) => {
      const groupQs = (group.questions ?? [])
        .map((q) => (q.id ? visibleById.get(q.id) : undefined))
        .filter((q): q is NonNullable<typeof q> => Boolean(q));
      if (groupQs.length === 0 || !group.instructionMd) return group;
      const start = groupQs[0].displayIdx ?? groupQs[0].idx ?? readingRange.start;
      const end =
        groupQs[groupQs.length - 1].displayIdx ??
        groupQs[groupQs.length - 1].idx ??
        readingRange.end;
      return {
        ...group,
        instructionMd: alignQuestionRangeMarkdown(group.instructionMd, start, end, {
          stripLeadingHeading: true,
        }),
      };
    });
  }, [
    readingSections.length,
    activeReadingSection,
    sections,
    readingUiQuestions,
    readingRange.start,
    readingRange.end,
  ]);

  const listeningUiQuestions = useMemo(() => {
    const source =
      listeningSections.length > 1 && activeListeningSection
        ? sectionQuestions(activeListeningSection).filter(
            (q) => String(q.skill).toLowerCase() === "listening"
          )
        : listeningQuestionsApi;
    return source
      .slice()
      .sort((a, b) => (a.displayIdx ?? a.idx) - (b.displayIdx ?? b.idx));
  }, [listeningSections.length, activeListeningSection, listeningQuestionsApi]);

  const listeningRange = useMemo(() => {
    if (listeningUiQuestions.length === 0) return { start: undefined, end: undefined };
    const first = listeningUiQuestions[0];
    const last = listeningUiQuestions[listeningUiQuestions.length - 1];
    return {
      start: first.displayIdx ?? first.idx,
      end: last.displayIdx ?? last.idx,
    };
  }, [listeningUiQuestions]);

  const listeningSectionInstructions = useMemo(
    () =>
      alignQuestionRangeMarkdown(
        activeListeningSection?.instructionsMd,
        listeningRange.start,
        listeningRange.end
      ),
    [activeListeningSection?.instructionsMd, listeningRange.start, listeningRange.end]
  );

  const listeningQuestionGroups = useMemo(() => {
    const rawGroups =
      listeningSections.length > 1 && activeListeningSection
        ? activeListeningSection.questionGroups ?? []
        : sections.flatMap((s) => s.questionGroups ?? []);
    const visibleById = new Map(listeningUiQuestions.map((q) => [q.id, q]));
    return rawGroups.map((group) => {
      const groupQs = (group.questions ?? [])
        .map((q) => (q.id ? visibleById.get(q.id) : undefined))
        .filter((q): q is NonNullable<typeof q> => Boolean(q));
      if (groupQs.length === 0 || !group.instructionMd) return group;
      const start = groupQs[0].displayIdx ?? groupQs[0].idx ?? listeningRange.start;
      const end =
        groupQs[groupQs.length - 1].displayIdx ??
        groupQs[groupQs.length - 1].idx ??
        listeningRange.end;
      return {
        ...group,
        instructionMd: alignQuestionRangeMarkdown(group.instructionMd, start, end, {
          stripLeadingHeading: true,
        }),
      };
    });
  }, [
    listeningSections.length,
    activeListeningSection,
    sections,
    listeningUiQuestions,
    listeningRange.start,
    listeningRange.end,
  ]);

  // Completion is progress, not an estimate of language ability.
  const totalQuestions =
    readingQuestionsApi.length +
    listeningQuestionsApi.length +
    writingTasks.length +
    speakingTasks.length;
  const answeredCount = Object.values(answers).filter(textAnswer => hasAnswer({ textAnswer })).length;

  const readingAnsweredCount = readingQuestionsApi.filter((q) =>
    hasAnswer({ textAnswer: answers[String(q.id)] })
  ).length;
  const listeningAnsweredCount = listeningQuestionsApi.filter((q) =>
    hasAnswer({ textAnswer: answers[String(q.id)] })
  ).length;
  const writingAnsweredCount = writingTasks.filter(({ question }) =>
    hasAnswer({ textAnswer: answers[String(question.id)] })
  ).length;
  const speakingAnsweredCount = speakingTasks.filter(({ question }) =>
    hasAnswer({ textAnswer: answers[String(question.id)] })
  ).length;
  const skillAnsweredMap: Record<Tab, number> = {
    reading: readingAnsweredCount,
    listening: listeningAnsweredCount,
    writing: writingAnsweredCount,
    speaking: speakingAnsweredCount,
  };

  const mergeAndAutoSave = (partial: QA) => session.changeAnswers(partial);

  const submitRef = useRef(handleSubmit);
  submitRef.current = handleSubmit;
  useEffect(() => {
    if (!attempt || !session.ready) return;
    const deadline = getAttemptDeadline(attempt.startedAt, attempt.durationSec, attempt.timeLeft);
    if (deadline === null) return;
    let expired = false;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (Number.isFinite(remaining) && remaining <= 0 && !expired) {
        expired = true;
        void submitRef.current(true);
      }
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [attempt, session.ready]);

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [isRecording]);

  async function handleSubmit(auto = false) {
    if (submitting || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitConfirmOpen(false);
    setExitConfirmOpen(false);
    setNotice(null);
    setLoading(true);
    try {
      setSubmitting(true);
      await session.submit();

      setLoading(false);
      router.replace(`/placement/${attemptId}/result`);
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
      setLoading(false);
      if (!auto) {
        setNotice({
          kind: "error",
          text: "Submission failed. Please try again.",
        });
      }
    }
  }

  const handleStartRecording = () => {
    if (recordDisabled) return;
    setNotice(null);
    setSeconds(0);
    setSpeakingSource("record");
    clearBlobUrl();
    void startRecording();
  };

  const handleStopRecording = () => {
    if (!isRecording) return;
    stopRecording();
  };

  const handleSpeakingChange = (value: string) => {
    if (!speakingQuestion) return;
    mergeAndAutoSave({ [String(speakingQuestion.id)]: value });
  };

  const handleGrade = async () => {
    if (!mediaBlobUrl) {
      setNotice({
        kind: "error",
        text: "No recording available to upload.",
      });
      return;
    }

    try {
      setNotice(null);
      setUploading(true);
      setSpeakingSource("record");

      const file = await webmToWavFile(mediaBlobUrl);
      const res = await uploadFile({ file });
      const serializedAnswer = res.data?.serializedResponse;

      if (!serializedAnswer) {
        setNotice({
          kind: "error",
          text: "Could not save your speaking answer. Please try again.",
        });
        return;
      }

      handleSpeakingChange(serializedAnswer);
      setNotice({
        kind: "success",
        text: "Audio uploaded and speaking answer saved.",
      });
    } catch {
      setNotice({
        kind: "error",
        text: "Audio upload failed. Please try again.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleUploadAudio = async (file: File) => {
    if (!speakingQuestion) return;

    try {
      setNotice(null);
      setUploading(true);
      setSpeakingSource("upload");

      const res = await uploadFile({ file });
      const serializedAnswer = res.data?.serializedResponse;

      if (!serializedAnswer) {
        setNotice({
          kind: "error",
          text: "Could not save your speaking answer. Please try again.",
        });
        return;
      }

      handleSpeakingChange(serializedAnswer);
      setNotice({
        kind: "success",
        text: "Audio uploaded and speaking answer saved.",
      });
    } catch {
      setNotice({
        kind: "error",
        text: "Audio upload failed. Please try again.",
      });
      setSpeakingSource("none");
    } finally {
      setUploading(false);
    }
  };

  const listeningAudioUrl = activeListeningSection?.audioUrl ?? "";
  const writingValue =
    (writingQuestion && answers[String(writingQuestion.id)]) || "";
  const writingWordCount = writingValue.trim().split(/\s+/).filter(Boolean).length;
  const writingWordTarget = deriveWritingWordTarget(writingSection, writingQuestion);

  const handleWritingChange = (value: string) => {
    if (!writingQuestion) return;
    mergeAndAutoSave({ [String(writingQuestion.id)]: value });
  };

  const TAB_ITEMS: { id: Tab; label: string }[] = [
    { id: "reading", label: "Reading" },
    { id: "listening", label: "Listening" },
    { id: "writing", label: "Writing" },
    { id: "speaking", label: "Speaking" },
  ];

  if (session.error || restoreError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] p-6">
        <div role="alert" className="duo-card max-w-md p-6 text-center space-y-4">
          <p className="text-sm font-bold text-[#B91C1C]">{session.error ?? restoreError}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {restoreError && (
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="duo-btn-primary h-10 px-4 text-sm"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push("/history")}
              className="duo-btn-secondary h-10 px-4 text-sm"
            >
              Back to History
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!attempt || !session.ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] p-6">
        <div role="status" className="duo-card max-w-md w-full p-8 text-center space-y-3">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#DBEAFE] border-t-[#2563EB]" />
          <p className="text-sm font-bold text-[#64748B]">
            Loading test and saved answers...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-[var(--background)] overflow-hidden">

      {/* EXAM HEADER */}
      <header className="shrink-0 min-h-16 bg-white border-b-[2px] border-[var(--border)] flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 py-2 z-50">

        {/* Left: Exit + Title + Answered pill */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setExitConfirmOpen(true)}
            disabled={submitting}
            className="duo-btn-secondary h-9 px-3 text-xs shrink-0"
          >
            Exit
          </button>
          <div
            className="font-bold text-[var(--foreground)] flex items-center gap-1.5 text-sm sm:text-base truncate"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            <span className="text-[var(--primary)] font-extrabold">EP</span>
            <span className="hidden sm:inline">English Placement</span>
          </div>
          <span className="rounded-full border-2 border-[var(--border)] px-2.5 sm:px-4 py-1 text-xs sm:text-sm font-bold tabular-nums shrink-0">
            {answeredCount} / {totalQuestions}
          </span>
        </div>

        {/* Center: Section Pills */}
        <nav
          aria-label="Placement test sections"
          className="order-3 lg:order-2 w-full lg:w-auto flex gap-1.5 overflow-x-auto pb-0.5 lg:pb-0"
        >
          {TAB_ITEMS.map((t) => {
            const active = activeTab === t.id;
            const hasSkillProgress = skillAnsweredMap[t.id] > 0;
            return (
              <button
                key={t.id}
                type="button"
                aria-current={active ? "step" : undefined}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 sm:px-5 py-2 text-xs font-bold rounded-full border-[2px] shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1 ${
                  active
                    ? "bg-[var(--primary)] text-white border-[var(--primary-dark)]"
                    : "text-[var(--text-muted)] bg-white border-[var(--border)] hover:border-[var(--primary)]"
                }`}
              >
                {t.label}
                {hasSkillProgress && (
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      active ? "bg-[#86EFAC]" : "bg-[#58CC02]"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Timer & Submit */}
        <div className="order-2 lg:order-3 flex items-center gap-2 sm:gap-3">
          <div
            className="font-extrabold text-xs sm:text-sm text-[var(--foreground)] bg-[var(--primary-light)] px-3 sm:px-4 py-1.5 sm:py-2 rounded-full border-[2px] border-[var(--border)] tabular-nums"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {formatTime(secondsLeft)}
          </div>
          <button
            type="button"
            onClick={() => setSubmitConfirmOpen(true)}
            disabled={submitting}
            className={`min-h-[36px] px-4 sm:px-6 py-2 rounded-full text-xs sm:text-sm font-bold border-[2px] transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1 ${
              submitting
                ? "bg-[var(--border)] text-[var(--text-muted)] cursor-not-allowed border-[var(--border)]"
                : "bg-[var(--primary)] text-white border-[var(--primary-dark)] hover:bg-[var(--primary-hover)]"
            }`}
          >
            {submitting ? "Submitting..." : "Finish Test"}
          </button>
        </div>
      </header>

      {/* INLINE DISMISSIBLE NOTIFICATION BANNER */}
      {notice && (
        <div className="shrink-0 bg-[var(--background)] px-6 pt-3">
          <div
            role={notice.kind === "error" ? "alert" : "status"}
            className={`flex items-center justify-between gap-3 rounded-[16px] border-2 px-4 py-2.5 text-sm font-bold ${
              notice.kind === "error"
                ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
                : "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_3px_0_#BBF7D0]"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className={`shrink-0 rounded-full border-2 bg-white px-3 py-1 text-xs font-extrabold cursor-pointer ${
                notice.kind === "error"
                  ? "border-[#FDA4AF] text-[#B91C1C] hover:bg-[#FFE4E6]"
                  : "border-[#86EFAC] text-[#15803D] hover:bg-[#DCFCE7]"
              }`}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT VIEWPORT */}
      <div className="flex-1 min-h-0 overflow-hidden relative">

        {/* READING SECTION */}
        {activeTab === "reading" && (
          <div className="flex flex-col h-full w-full overflow-hidden">
            {isDesktop ? (
              <Group orientation="horizontal" className="h-full w-full flex-1 min-h-0">
                <Panel defaultSize="55%" minSize="30%" className="overflow-hidden">
                  <div className="h-full flex flex-col border-r-[2px] border-[var(--border)] bg-white overflow-hidden">
                    {readingSections.length > 1 && (
                      <div className="shrink-0 flex flex-wrap items-center gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
                        {readingSections.map((sec, idx) => {
                          const active = idx === readingSecIdx;
                          return (
                            <button
                              key={sec.id || idx}
                              type="button"
                              onClick={() => setReadingSecIdx(idx)}
                              aria-pressed={active}
                              className={`h-8 px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
                                active
                                  ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                                  : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
                              }`}
                            >
                              {sec.title || `Passage ${idx + 1}`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex-1 min-h-0 overflow-hidden bg-white">
                      <PassageView
                        passage={{
                          title: activeReadingSection?.title || "Reading Passage",
                          content: activeReadingSection?.passageMd || "",
                        }}
                        imageUrl={attempt?.paper?.imageUrl}
                        attemptId={attemptId}
                        sectionId={activeReadingSection?.id}
                        disableVocabularyExtractor
                      />
                    </div>
                  </div>
                </Panel>

                <Panel defaultSize="45%" minSize="30%" className="overflow-hidden">
                  <div className="h-full flex flex-col overflow-hidden bg-[var(--background)]">
                    <div className="px-6 py-4 bg-white border-b-[2px] border-[var(--border)] flex-shrink-0">
                      <div className="flex items-center justify-between">
                        <h2
                          className="font-bold text-[var(--foreground)]"
                          style={{ fontFamily: "var(--font-heading)" }}
                        >
                          Questions
                        </h2>
                        <span
                          className="text-sm font-bold tabular-nums text-[var(--text-muted)] bg-[var(--primary-light)] px-3 py-1 rounded-full border-[2px] border-[var(--border)]"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {readingUiQuestions.length} questions
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 overflow-auto p-4 lg:p-6
                      [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent]
                      [&::-webkit-scrollbar]:w-2
                      [&::-webkit-scrollbar-track]:bg-transparent
                      [&::-webkit-scrollbar-thumb]:bg-[var(--border)]
                      [&::-webkit-scrollbar-thumb]:rounded-full
                    ">
                      <QuestionPanel
                        attemptId={attemptId}
                        questions={readingUiQuestions}
                        questionGroups={readingQuestionGroups}
                        sectionInstructions={readingSectionInstructions}
                        answers={session.answers}
                        onAnswersChange={session.changeAnswers}
                      />
                    </div>
                  </div>
                </Panel>
              </Group>
            ) : (
              <div className="flex flex-col flex-1 min-h-0 w-full overflow-hidden">
                <div className="sticky top-0 z-20 shrink-0 bg-white border-b-[2px] border-[var(--border)] px-3 py-2">
                  <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[var(--background)] p-1 border-[2px] border-[var(--border)]">
                    <button
                      type="button"
                      aria-pressed={readingMobilePane === "passage"}
                      onClick={() => setReadingMobilePane("passage")}
                      className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                        readingMobilePane === "passage"
                          ? "bg-[var(--primary)] text-white shadow-sm"
                          : "text-[var(--text-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      Passage
                    </button>
                    <button
                      type="button"
                      aria-pressed={readingMobilePane === "questions"}
                      onClick={() => setReadingMobilePane("questions")}
                      className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                        readingMobilePane === "questions"
                          ? "bg-[var(--primary)] text-white shadow-sm"
                          : "text-[var(--text-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      Questions ({readingUiQuestions.length})
                    </button>
                  </div>
                </div>

                <div
                  className={`flex-1 min-h-0 flex-col bg-white overflow-hidden ${
                    readingMobilePane === "passage" ? "flex" : "hidden"
                  }`}
                >
                  {readingSections.length > 1 && (
                    <div className="shrink-0 flex flex-wrap items-center gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                      {readingSections.map((sec, idx) => {
                        const active = idx === readingSecIdx;
                        return (
                          <button
                            key={sec.id || idx}
                            type="button"
                            onClick={() => setReadingSecIdx(idx)}
                            aria-pressed={active}
                            className={`min-h-[36px] px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
                              active
                                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                                : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
                            }`}
                          >
                            {sec.title || `Passage ${idx + 1}`}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex-1 min-h-0 overflow-hidden bg-white">
                    <PassageView
                      passage={{
                        title: activeReadingSection?.title || "Reading Passage",
                        content: activeReadingSection?.passageMd || "",
                      }}
                      imageUrl={attempt?.paper?.imageUrl}
                      attemptId={attemptId}
                      sectionId={activeReadingSection?.id}
                      disableVocabularyExtractor
                    />
                  </div>
                </div>

                <div
                  className={`flex-1 min-h-0 flex-col bg-[var(--background)] overflow-hidden ${
                    readingMobilePane === "questions" ? "flex" : "hidden"
                  }`}
                >
                  <div className="flex-1 min-h-0 overflow-y-auto p-4">
                    <QuestionPanel
                      attemptId={attemptId}
                      questions={readingUiQuestions}
                      questionGroups={readingQuestionGroups}
                      sectionInstructions={readingSectionInstructions}
                      answers={session.answers}
                      onAnswersChange={session.changeAnswers}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="shrink-0 border-t-[2px] border-[var(--border)] bg-white px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-muted)] tabular-nums truncate">
                Step 1 of 4 · Reading {readingAnsweredCount}/{readingQuestionsApi.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("listening")}
                className="min-h-[36px] shrink-0 rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-4 py-1.5 text-xs font-bold text-white hover:bg-[var(--primary-hover)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1"
              >
                Next: Listening →
              </button>
            </div>
          </div>
        )}

        {/* LISTENING SECTION */}
        {activeTab === "listening" && (
          <div className="flex flex-col h-full w-full max-h-full bg-white overflow-hidden">
            {isDesktop ? (
              /* ponytail: react-resizable-panels v4 treats numeric defaultSize as px (45px crushed <audio> to 0px); use % strings + flex-col wrapper */
              <Group orientation="horizontal" className="h-full w-full flex-1 min-h-0">
                <Panel defaultSize="45%" minSize="25%">
                  <div className="h-full w-full flex flex-col overflow-hidden bg-white">
                    {listeningSections.length > 1 && (
                      <div className="shrink-0 flex flex-wrap items-center gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
                        {listeningSections.map((sec, idx) => {
                          const active = idx === listeningSecIdx;
                          return (
                            <button
                              key={sec.id || idx}
                              type="button"
                              onClick={() => setListeningSecIdx(idx)}
                              aria-pressed={active}
                              className={`h-8 px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
                                active
                                  ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                                  : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
                              }`}
                            >
                              {sec.title || `Part ${idx + 1}`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div
                      className={`shrink-0 w-full overflow-hidden border-b-[2px] border-[var(--border)] bg-[#F8FAFC] relative ${
                        listeningAudioUrl.includes("youtube.com") || listeningAudioUrl.includes("youtu.be")
                          ? "h-[280px]"
                          : "px-6 py-6"
                      }`}
                    >
                      {listeningAudioUrl.includes("youtube.com") || listeningAudioUrl.includes("youtu.be") ? (
                        <YouTubePlayer key={activeListeningSection?.id ?? listeningSecIdx} src={listeningAudioUrl} />
                      ) : listeningAudioUrl ? (
                        <div className="w-full flex flex-col items-stretch justify-center">
                          <audio
                            key={activeListeningSection?.id ?? listeningSecIdx}
                            controls
                            preload="metadata"
                            className="block w-full"
                          >
                            <source src={listeningAudioUrl} />
                          </audio>
                        </div>
                      ) : (
                        <div className="py-8 flex items-center justify-center text-[#64748B] bg-[#F8FAFC]">
                          <span className="text-sm font-bold">Audio unavailable for this section</span>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto p-5">
                      {listeningSectionInstructions && (
                        <div className="p-5 bg-white rounded-[2rem] border-[3px] border-[var(--border)]">
                          <div className="prose prose-sm max-w-none text-[var(--foreground)]">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {listeningSectionInstructions}
                            </ReactMarkdown>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </Panel>

                <Panel defaultSize="55%" minSize="30%">
                  <div className="h-full flex flex-col overflow-hidden border-l-[2px] border-[var(--border)] bg-white z-20">
                    <div className="border-b-[2px] border-[var(--border)] px-5 py-4 bg-white sticky top-0 z-10 flex justify-between items-center">
                      <div>
                        <h2
                          className="text-lg font-bold text-[var(--foreground)]"
                          style={{ fontFamily: "var(--font-heading)" }}
                        >
                          {activeListeningSection?.title || "Listening"}
                        </h2>
                        <p
                          className="text-xs font-bold tabular-nums text-[var(--text-muted)]"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {listeningUiQuestions.length} questions
                        </p>
                      </div>
                    </div>
                    <div className="flex-1 overflow-auto p-5 scroll-smooth bg-[var(--background)]">
                      {/* ponytail: Listening instructions stay in the left pane; omit sectionInstructions here to avoid duplication */}
                      <QuestionPanel
                        attemptId={attemptId}
                        questions={listeningUiQuestions}
                        questionGroups={listeningQuestionGroups}
                        answers={session.answers}
                        onAnswersChange={session.changeAnswers}
                      />
                    </div>
                  </div>
                </Panel>
              </Group>
            ) : (
              <div className="flex flex-col flex-1 min-h-0 w-full overflow-hidden">
                {listeningSections.length > 1 && (
                  <div className="shrink-0 flex flex-wrap items-center gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                    {listeningSections.map((sec, idx) => {
                      const active = idx === listeningSecIdx;
                      return (
                        <button
                          key={sec.id || idx}
                          type="button"
                          onClick={() => setListeningSecIdx(idx)}
                          aria-pressed={active}
                          className={`min-h-[36px] px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                              : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
                          }`}
                        >
                          {sec.title || `Part ${idx + 1}`}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div
                  className={`shrink-0 w-full overflow-hidden border-b-[2px] border-[var(--border)] bg-[#F8FAFC] relative ${
                    listeningAudioUrl.includes("youtube.com") || listeningAudioUrl.includes("youtu.be")
                      ? "h-[200px]"
                      : "px-4 py-3"
                  }`}
                >
                  {listeningAudioUrl.includes("youtube.com") || listeningAudioUrl.includes("youtu.be") ? (
                    <YouTubePlayer key={activeListeningSection?.id ?? listeningSecIdx} src={listeningAudioUrl} />
                  ) : listeningAudioUrl ? (
                    <div className="w-full flex flex-col items-stretch justify-center">
                      <audio
                        key={activeListeningSection?.id ?? listeningSecIdx}
                        controls
                        preload="metadata"
                        className="block w-full"
                      >
                        <source src={listeningAudioUrl} />
                      </audio>
                    </div>
                  ) : (
                    <div className="py-2 flex items-center justify-center text-[#64748B] bg-[#F8FAFC]">
                      <span className="text-xs font-bold">Audio unavailable for this section</span>
                    </div>
                  )}
                </div>

                {listeningSectionInstructions && (
                  <div className="shrink-0 border-b-[2px] border-[var(--border)] bg-white px-4 py-2">
                    <button
                      type="button"
                      aria-expanded={listeningInstructionsOpen}
                      onClick={() => setListeningInstructionsOpen((prev) => !prev)}
                      className="flex w-full min-h-[32px] items-center justify-between text-xs font-bold text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded"
                    >
                      <span>{listeningInstructionsOpen ? "Hide instructions" : "Show instructions"}</span>
                      <span aria-hidden="true" className="text-[11px]">
                        {listeningInstructionsOpen ? "▲" : "▼"}
                      </span>
                    </button>
                    {listeningInstructionsOpen && (
                      <div className="mt-2 max-h-40 overflow-y-auto rounded-[16px] border-2 border-[var(--border)] bg-[#F8FAFC] p-3">
                        <div className="prose prose-sm max-w-none text-[var(--foreground)]">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {listeningSectionInstructions}
                          </ReactMarkdown>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto p-4 scroll-smooth bg-[var(--background)]">
                  <QuestionPanel
                    attemptId={attemptId}
                    questions={listeningUiQuestions}
                    questionGroups={listeningQuestionGroups}
                    answers={session.answers}
                    onAnswersChange={session.changeAnswers}
                  />
                </div>
              </div>
            )}

            <div className="shrink-0 border-t-[2px] border-[var(--border)] bg-white px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("reading")}
                className="min-h-[36px] shrink-0 rounded-full border-[2px] border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--text-body)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1"
              >
                ← Reading
              </button>
              <span className="text-xs font-bold text-[var(--text-muted)] tabular-nums truncate text-center">
                <span className="hidden sm:inline">Step 2 of 4 · </span>Listening {listeningAnsweredCount}/{listeningQuestionsApi.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("writing")}
                className="min-h-[36px] shrink-0 rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-4 py-1.5 text-xs font-bold text-white hover:bg-[var(--primary-hover)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1"
              >
                Next: Writing →
              </button>
            </div>
          </div>
        )}

        {/* WRITING SECTION */}
        {activeTab === "writing" && (
          <div className="flex flex-col h-full w-full overflow-hidden">
            <div className="lg:hidden shrink-0 bg-white border-b-[2px] border-[var(--border)] px-3 py-2">
              <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[var(--background)] p-1 border-[2px] border-[var(--border)]">
                <button
                  type="button"
                  aria-pressed={writingMobilePane === "prompt"}
                  onClick={() => setWritingMobilePane("prompt")}
                  className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                    writingMobilePane === "prompt"
                      ? "bg-[var(--primary)] text-white shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Prompt
                </button>
                <button
                  type="button"
                  aria-pressed={writingMobilePane === "editor"}
                  onClick={() => setWritingMobilePane("editor")}
                  className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                    writingMobilePane === "editor"
                      ? "bg-[var(--primary)] text-white shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  Write Essay
                </button>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row flex-1 min-h-0 overflow-hidden">
              <div
                className={`w-full lg:w-1/2 flex-1 lg:flex-none lg:h-full overflow-y-auto bg-[var(--background)] lg:border-r-[2px] border-[var(--border)] p-4 sm:p-6 ${
                  writingMobilePane === "prompt" ? "block" : "hidden lg:block"
                }`}
              >
                {writingTasks.length > 1 && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    {writingTasks.map((item, idx) => {
                      const active = idx === writingTaskIdx;
                      return (
                        <button
                          key={item.question.id || idx}
                          type="button"
                          onClick={() => setWritingTaskIdx(idx)}
                          aria-pressed={active}
                          className={`h-8 px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                              : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
                          }`}
                        >
                          {item.section.title || `Writing Task ${idx + 1}`}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="bg-white rounded-[2rem] border-[3px] border-[var(--border)] p-4 sm:p-6 lg:p-8 lg:min-h-full">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-5 sm:mb-6">
                    <span className="font-bold text-xs text-white bg-[var(--foreground)] px-4 py-1.5 rounded-full">
                      {writingSection?.title || "Writing Task"}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-[var(--primary-dark)] bg-[var(--primary-light)] px-3 py-1 rounded-full border-[2px] border-blue-200">
                      Target: {writingWordTarget} words
                    </span>
                  </div>

                  {writingSection?.instructionsMd && (
                    <div className="mb-5 sm:mb-6 pb-5 sm:pb-6 border-b-[2px] border-[var(--border)]">
                      <p className="text-xs font-bold text-[var(--text-muted)] mb-2">
                        Instructions
                      </p>
                      <div className="prose prose-sm max-w-none text-[var(--text-body)]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {writingSection.instructionsMd}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}

                  {writingQuestion && (
                    <div className="prose prose-base sm:prose-lg max-w-none text-[var(--foreground)] leading-relaxed sm:leading-loose">
                      <ReactMarkdown>{writingQuestion.promptMd}</ReactMarkdown>
                    </div>
                  )}

                  {!writingQuestion && (
                    <p className="text-sm text-[var(--text-muted)]">No writing task found.</p>
                  )}
                </div>
              </div>

              <div
                className={`w-full lg:w-1/2 flex-1 min-h-0 flex-col bg-white relative ${
                  writingMobilePane === "editor" ? "flex" : "hidden lg:flex"
                }`}
              >
                <div className="shrink-0 h-10 border-b-[2px] border-[var(--border)] bg-[var(--background)] flex items-center justify-between px-4 gap-2">
                  <span className="text-xs font-bold text-[var(--text-muted)]">Word Processor</span>
                  <span className="text-xs font-bold text-[var(--text-muted)] tabular-nums">
                    Step 3 of 4 · Writing {writingAnsweredCount}/{writingTasks.length}
                  </span>
                </div>

                <textarea
                  value={writingValue}
                  onChange={(e) => handleWritingChange(e.target.value)}
                  placeholder="Start typing your essay here..."
                  className="flex-1 w-full p-4 sm:p-6 lg:p-8 resize-none outline-none text-base sm:text-lg text-[var(--foreground)] leading-7 sm:leading-8 selection:bg-[var(--primary-light)]"
                  style={{ fontFamily: "var(--font-heading)" }}
                  spellCheck={false}
                />
              </div>
            </div>

            <div className="shrink-0 border-t-[2px] border-[var(--border)] bg-white px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("listening")}
                  className="min-h-[36px] shrink-0 rounded-full border-[2px] border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--text-body)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1"
                >
                  ← Listening
                </button>
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="text-[10px] sm:text-xs font-bold text-[var(--text-muted)]">Word Count</span>
                  <span
                    className={`text-sm sm:text-base font-extrabold tabular-nums ${writingWordCount >= writingWordTarget ? "text-[#15803D]" : "text-[var(--foreground)]"}`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {writingWordCount} / {writingWordTarget}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("speaking")}
                className={`min-h-[36px] shrink-0 rounded-full border-[2px] px-4 py-1.5 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1 ${
                  writingWordCount > 0
                    ? "bg-[var(--primary)] text-white border-[var(--primary-dark)] hover:bg-[var(--primary-hover)]"
                    : "text-[var(--primary)] bg-[var(--primary-light)] border-[var(--border)] hover:bg-[var(--primary)] hover:text-white hover:border-[var(--primary-dark)]"
                }`}
              >
                {writingWordCount > 0 ? "Next: Speaking →" : "Skip to Speaking →"}
              </button>
            </div>
          </div>
        )}

        {/* SPEAKING SECTION */}
        {activeTab === "speaking" && (
          <div className="flex flex-col h-full w-full overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--background)]">
              <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
                {speakingTasks.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {speakingTasks.map((item, idx) => {
                      const active = idx === speakingTaskIdx;
                      return (
                        <button
                          key={item.question.id || idx}
                          type="button"
                          onClick={() => setSpeakingTaskIdx(idx)}
                          aria-pressed={active}
                          className={`min-h-[36px] px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                              : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
                          }`}
                        >
                          {item.section.title || `Speaking Part ${idx + 1}`}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  {/* Topic Card */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-[2rem] border-[3px] border-[var(--border)] p-5 sm:p-7 text-left space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-xs text-white bg-[var(--foreground)] px-4 py-1.5 rounded-full">
                          Speaking Task
                        </span>
                        <span className="text-xs font-bold text-[var(--primary-dark)] bg-[var(--primary-light)] px-3 py-1 rounded-full border-[2px] border-blue-200">
                          Optional
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[var(--text-muted)]">
                        No microphone? You can skip Speaking and still finish your placement test.
                      </p>
                    </div>

                    {speakingSection?.instructionsMd && (
                      <div className="prose prose-sm max-w-none text-[var(--text-body)] pb-4 border-b-[2px] border-[var(--border)]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {speakingSection.instructionsMd}
                        </ReactMarkdown>
                      </div>
                    )}

                    {speakingQuestion && (
                      <div className="prose prose-sm sm:prose-base max-w-none text-[var(--foreground)] leading-relaxed">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {speakingQuestion.promptMd}
                        </ReactMarkdown>
                      </div>
                    )}

                    {!speakingQuestion && (
                      <p className="text-sm text-[var(--text-muted)]">No speaking task found.</p>
                    )}
                  </motion.div>

                  {/* Recorder Panel */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="bg-white rounded-[2rem] border-[3px] border-[var(--border)] p-5 sm:p-7 space-y-5"
                  >
                    <p className="text-xs font-bold text-[var(--text-muted)] text-center">
                      1. Record or upload → 2. Listen back → 3. Save
                    </p>

                    {/* Timer & Status */}
                    <div className="flex items-center justify-center gap-4 sm:gap-6">
                      <div className="bg-[var(--primary-light)] rounded-[1.5rem] px-5 py-2.5 border-[2px] border-[var(--border)] text-center">
                        <span className="text-xs font-bold text-[var(--text-muted)] block mb-0.5">Duration</span>
                        <span
                          className="font-extrabold text-xl sm:text-2xl text-[var(--foreground)] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {formatTime(seconds)}
                        </span>
                      </div>
                      <div className="text-center">
                        <span className="text-xs font-bold text-[var(--text-muted)] block mb-1">Status</span>
                        <span className={`inline-flex items-center px-4 py-1.5 rounded-full text-xs font-bold border-[2px] ${
                          status === "recording"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : status === "stopped"
                            ? "bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] border-[var(--skill-speaking-border)]"
                            : "bg-[var(--background)] text-[var(--text-muted)] border-[var(--border)]"
                        }`}>
                          <span className={`mr-2 h-2.5 w-2.5 rounded-full ${
                            status === "recording"
                              ? "bg-[var(--destructive)] animate-pulse"
                              : status === "stopped"
                              ? "bg-[var(--skill-speaking)]"
                              : "bg-[var(--text-muted)]"
                          }`} />
                          {status === "idle" && "Ready"}
                          {status === "recording" && "Recording..."}
                          {status === "stopped" && "Recorded"}
                          {status === "acquiring" && "Requesting microphone…"}
                          {status === "stopping" && "Preparing recording…"}
                        </span>
                      </div>
                    </div>

                    {speakingSource === "record" && recorderError && (
                      <p role="alert" className="text-sm text-red-700">{recorderError}</p>
                    )}

                    {/* Microphone Button */}
                    <div className="flex justify-center">
                      <button
                        type="button"
                        aria-label={isRecording ? "Stop voice recording" : "Start voice recording"}
                        onClick={isRecording ? handleStopRecording : handleStartRecording}
                        disabled={recordDisabled}
                        className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-all font-extrabold text-2xl sm:text-3xl text-white border-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 ${
                          isRecording
                            ? "bg-[var(--destructive)] border-red-700 animate-pulse"
                            : recordDisabled
                            ? "bg-[var(--border)] cursor-not-allowed border-[var(--border)] text-[var(--text-muted)]"
                            : "bg-[var(--primary)] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)]"
                        }`}
                      >
                        {isRecording ? "STOP" : "REC"}
                      </button>
                    </div>

                    {mediaBlobUrl && (
                      <div className="space-y-1.5 max-w-sm mx-auto">
                        <p className="text-xs font-bold text-[var(--text-muted)] text-center">
                          Listen back before saving
                        </p>
                        <audio controls src={mediaBlobUrl} className="w-full" />
                      </div>
                    )}

                    {/* Action Buttons */}
                    <div className="flex flex-col gap-3 max-w-sm mx-auto">
                      <input
                        type="file"
                        accept="audio/mp3,audio/wav"
                        id="speaking-upload"
                        className="hidden"
                        disabled={uploadDisabled}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadAudio(file);
                        }}
                      />

                      <label
                        htmlFor="speaking-upload"
                        className={`w-full min-h-[44px] px-4 py-2.5 rounded-full font-bold text-sm text-center transition-all flex items-center justify-center gap-2 ${
                          uploadDisabled
                            ? "bg-[var(--background)] text-[var(--text-muted)] cursor-not-allowed border-[2px] border-[var(--border)]"
                            : "bg-white text-[var(--text-body)] border-[2px] border-[var(--border)] hover:border-[var(--primary)] cursor-pointer"
                        }`}
                      >
                        Upload mp3 / wav
                      </label>

                      <button
                        type="button"
                        onClick={handleGrade}
                        disabled={!mediaBlobUrl || uploading}
                        className={`w-full min-h-[44px] px-4 py-2.5 rounded-full font-bold text-sm border-[2px] transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1 ${
                          mediaBlobUrl && !uploading
                            ? "bg-[var(--skill-speaking)] text-white border-[var(--skill-speaking)] hover:opacity-90"
                            : "bg-[var(--background)] text-[var(--text-muted)] cursor-not-allowed border-[var(--border)]"
                        }`}
                      >
                        {uploading
                          ? "Uploading..."
                          : mediaBlobUrl
                          ? "Save Speaking Audio"
                          : "Record first to save"}
                      </button>

                      {(mediaBlobUrl || speakingSource === "upload") && (
                        <button
                          type="button"
                          onClick={resetSpeaking}
                          className="text-xs font-bold text-[var(--destructive)] hover:underline text-center"
                        >
                          Clear audio & start over
                        </button>
                      )}
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>

            <div className="shrink-0 border-t-[2px] border-[var(--border)] bg-white px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("writing")}
                className="min-h-[36px] shrink-0 rounded-full border-[2px] border-[var(--border)] bg-white px-3.5 py-1.5 text-xs font-bold text-[var(--text-body)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1"
              >
                ← Writing
              </button>
              <span className="text-xs font-bold text-[var(--text-muted)] tabular-nums truncate text-center">
                <span className="hidden sm:inline">Step 4 of 4 · </span>Speaking {speakingAnsweredCount}/{speakingTasks.length}
              </span>
              <button
                type="button"
                onClick={() => setSubmitConfirmOpen(true)}
                disabled={submitting}
                className="min-h-[36px] shrink-0 rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-4 py-1.5 text-xs font-bold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-1"
              >
                Review &amp; Finish Test
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Exit Confirmation Modal */}
      <Modal
        open={exitConfirmOpen}
        onClose={() => !submitting && setExitConfirmOpen(false)}
        title="Exit Placement Test?"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setExitConfirmOpen(false)}
              disabled={submitting}
              className="duo-btn-secondary h-10 px-4 text-sm"
            >
              Continue Test
            </button>
            <button
              type="button"
              onClick={() => {
                setExitConfirmOpen(false);
                router.push("/home");
              }}
              disabled={submitting}
              className="h-10 px-4 rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] text-sm font-bold text-white"
            >
              Exit to Home
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#334155]">
          Your answered items are autosaved, and you can resume or view your status from History. Are you sure you want to leave the placement test?
        </p>
      </Modal>

      {/* Submit Confirmation Modal */}
      <Modal
        open={submitConfirmOpen}
        onClose={() => !submitting && setSubmitConfirmOpen(false)}
        title="Finish Placement Test?"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSubmitConfirmOpen(false)}
              disabled={submitting}
              className="duo-btn-secondary h-10 px-4 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit(false)}
              disabled={submitting}
              className="duo-btn-primary h-10 px-5 text-sm"
            >
              {submitting ? "Submitting..." : "Submit Placement"}
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-sm text-[#334155]">
          <p className="rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2.5 font-semibold text-[#0F172A]">
            You have answered <span className="font-bold text-[#1D4ED8] tabular-nums">{answeredCount} / {totalQuestions}</span> tasks across Reading, Listening, Writing, and Speaking.
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { label: "Reading", answered: readingAnsweredCount, total: readingQuestionsApi.length, optional: false },
              { label: "Listening", answered: listeningAnsweredCount, total: listeningQuestionsApi.length, optional: false },
              { label: "Writing", answered: writingAnsweredCount, total: writingTasks.length, optional: false },
              { label: "Speaking", answered: speakingAnsweredCount, total: speakingTasks.length, optional: true },
            ].map((item) => {
              const complete = item.total > 0 && item.answered >= item.total;
              const started = item.answered > 0;
              return (
                <li
                  key={item.label}
                  className="flex items-center justify-between gap-2 rounded-[12px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold"
                >
                  <span className="flex items-center gap-2 text-[#0F172A] min-w-0">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                        complete
                          ? "bg-[#58CC02]"
                          : started
                            ? "bg-[#2563EB]"
                            : "bg-[#CBD5E1]"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="tabular-nums text-[#334155] shrink-0">
                    {item.answered}/{item.total}
                    {item.optional && (
                      <span className="font-semibold text-[#64748B]"> · Optional</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="leading-relaxed">
            Reading and Listening scores appear right away. If you submitted Writing or Speaking, AI will grade them automatically in about 1–2 minutes and estimate your English level (A1–C2) and IELTS band.
          </p>
        </div>
      </Modal>
    </div>
  );
}
