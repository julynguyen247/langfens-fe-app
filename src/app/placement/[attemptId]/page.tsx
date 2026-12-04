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
import { useReactMediaRecorder } from "react-media-recorder";
import { useLoadingStore } from "@/stores/loading";
import { Group, Panel } from "react-resizable-panels";
import { formatTestTime as formatTime } from "@/lib/time";

type QA = Record<string, string>;
type Tab = "reading" | "listening" | "writing" | "speaking";

type SpeakingSource = "none" | "record" | "upload";
type NoticeState = { kind: "error" | "success"; text: string } | null;

function deriveWritingWordTarget(
  section?: { title?: string; instructionsMd?: string | null } | null,
  question?: { promptMd?: string | null } | null
): number {
  const combined = `${section?.title ?? ""} ${section?.instructionsMd ?? ""} ${question?.promptMd ?? ""}`;
  const explicitMatch = combined.match(
    /(?:at\s+least|minimum(?:\s+of)?)\s+(\d{2,3})\s+words?/i
  );
  if (explicitMatch) {
    const parsed = Number(explicitMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 50 && parsed <= 500) return parsed;
  }
  if (/\btask\s*2\b/i.test(combined)) return 250;
  if (/\btask\s*1\b/i.test(combined)) return 150;
  if (/\bessay\b/i.test(combined)) return 250;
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
  const lastAnswersRef = useRef<QA>({});
  const [speakingSource, setSpeakingSource] = useState<SpeakingSource>("none");
  const initialSecondsLeft = Number.isFinite(attempt?.timeLeft) && (attempt?.timeLeft ?? 0) > 0
    ? (attempt!.timeLeft as number)
    : attempt?.durationSec ?? 3600;
  const [secondsLeft, setSecondsLeft] = useState(initialSecondsLeft);

  const { status, startRecording, stopRecording, mediaBlobUrl, clearBlobUrl } =
    useReactMediaRecorder({ audio: true });

  const [seconds, setSeconds] = useState(0);
  const [uploading, setUploading] = useState(false);

  const isRecording = status === "recording";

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
    getAttemptDetail(attemptId).then(response => {
      if (cancelled) return;
      const data = response.data?.data;
      if (!data?.paper) throw new Error("Snapshot missing");
      setAttempt({ ...data, attemptId, durationSec: data.durationSec ?? data.paper.durationMin * 60, timeLeft: data.timeLeftSec ?? data.timeLeft });
    }).catch(() => { if (!cancelled) setRestoreError("Could not restore this attempt. Please return to history."); });
    return () => { cancelled = true; };
  }, [attempt, attemptId, setAttempt]);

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

  // Completion is progress, not an estimate of language ability.
  const totalQuestions =
    readingQuestionsApi.length +
    listeningQuestionsApi.length +
    writingTasks.length +
    speakingTasks.length;
  const answeredCount = Object.values(answers).filter(textAnswer => hasAnswer({ textAnswer })).length;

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
    if (submitting) return;

    setNotice(null);
    setLoading(true);
    try {
      setSubmitting(true);
      await session.submit();

      setLoading(false);
      router.push(`/attempts/${attemptId}`);
    } catch {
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
    if (uploading || speakingSource === "upload") return;
    setNotice(null);
    setSeconds(0);
    setSpeakingSource("record");
    startRecording();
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

      const blob = await fetch(mediaBlobUrl).then((r) => r.blob());
      const res = await uploadFile({ file: blob });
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

  if (session.error || restoreError) return <p role="alert" className="p-6">{session.error ?? restoreError}</p>;
  if (!attempt || !session.ready) return <p role="status" className="p-6">Loading test and saved answers...</p>;

  return (
    <div className="flex flex-col h-screen bg-[var(--background)] overflow-hidden">

      {/* EXAM HEADER */}
      <header className="shrink-0 h-16 bg-white border-b-[2px] border-[var(--border)] flex items-center justify-between px-6 z-50">

        {/* Left: Title + Level badge */}
        <div className="flex items-center gap-3">
          <div
            className="font-bold text-[var(--foreground)] flex items-center gap-2"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            <span className="text-[var(--primary)] font-extrabold">EP</span>
            <span>English Placement</span>
          </div>
          <span className="rounded-full border-2 border-[var(--border)] px-4 py-1.5 text-sm font-bold">{answeredCount} / {totalQuestions} answered</span>
        </div>

        {/* Center: Section Pills */}
        <nav className="flex gap-1.5">
          {TAB_ITEMS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-5 py-2 text-xs font-bold rounded-full border-[2px] transition-all ${
                  active
                    ? "bg-[var(--primary)] text-white border-[var(--primary-dark)]"
                    : "text-[var(--text-muted)] bg-white border-[var(--border)] hover:border-[var(--primary)]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Timer & Submit */}
        <div className="flex items-center gap-4">
          <div
            className="font-extrabold text-[var(--foreground)] bg-[var(--primary-light)] px-4 py-2 rounded-full border-[2px] border-[var(--border)]"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {formatTime(secondsLeft)}
          </div>
          <button
            onClick={() => handleSubmit(false)}
            disabled={submitting}
            className={`px-6 py-2 rounded-full text-sm font-bold border-[2px] transition-all ${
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
      <main className="flex-1 min-h-0 overflow-hidden relative">

        {/* READING SECTION */}
        {activeTab === "reading" && (
          <div className="h-full flex overflow-hidden">
            <Group orientation="horizontal">
              <Panel defaultSize={55} minSize={35} className="overflow-hidden">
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
                    />
                  </div>
                </div>
              </Panel>

              <Panel defaultSize={45} minSize={30} className="overflow-hidden">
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
                      questionGroups={
                        readingSections.length > 1 && activeReadingSection
                          ? activeReadingSection.questionGroups ?? []
                          : sections.flatMap((s) => s.questionGroups ?? [])
                      }
                      sectionInstructions={activeReadingSection?.instructionsMd}
                      answers={session.answers}
                      onAnswersChange={session.changeAnswers}
                    />
                  </div>
                </div>
              </Panel>
            </Group>
          </div>
        )}

        {/* LISTENING SECTION */}
        {activeTab === "listening" && (
          <div className="flex h-full w-full max-h-full bg-white overflow-hidden">
            <Group orientation="horizontal">
              <Panel>
                <div className="h-full flex flex-col overflow-hidden bg-white">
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
                  <div className="shrink-0 h-[280px] overflow-hidden border-b-[2px] border-[var(--border)] bg-[#F8FAFC] relative">
                    {listeningAudioUrl.includes("youtube.com") || listeningAudioUrl.includes("youtu.be") ? (
                      <YouTubePlayer key={activeListeningSection?.id ?? listeningSecIdx} src={listeningAudioUrl} />
                    ) : listeningAudioUrl ? (
                      <div className="h-full flex items-center justify-center bg-[#F8FAFC] px-6">
                        <audio key={activeListeningSection?.id ?? listeningSecIdx} controls className="w-full max-w-md">
                          <source src={listeningAudioUrl} />
                        </audio>
                      </div>
                    ) : (
                      <div className="h-full flex items-center justify-center text-[#64748B] bg-[#F8FAFC]">
                        <span className="text-sm font-bold">Audio unavailable for this section</span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto p-5">
                    {activeListeningSection?.passageMd && (
                      <div className="p-5 bg-white rounded-[2rem] border-[3px] border-[var(--border)]">
                        <div className="prose prose-sm max-w-none
                          [&_h1]:text-[var(--foreground)] [&_h1]:font-bold [&_h1]:text-xl [&_h1]:mb-4
                          [&_h2]:text-[var(--foreground)] [&_h2]:font-bold [&_h2]:text-lg [&_h2]:mt-5 [&_h2]:mb-3
                          [&_h3]:text-[var(--foreground)] [&_h3]:font-semibold [&_h3]:text-base
                          [&_p]:text-[var(--foreground)] [&_p]:leading-relaxed
                          [&_strong]:text-[var(--foreground)] [&_strong]:font-semibold
                          [&_li]:text-[var(--foreground)] [&_li]:my-1
                          [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5">
                          <ReactMarkdown>{activeListeningSection.passageMd}</ReactMarkdown>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </Panel>

              <Panel>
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
                    <QuestionPanel
                      attemptId={attemptId}
                      questions={listeningUiQuestions}
                      questionGroups={
                        listeningSections.length > 1 && activeListeningSection
                          ? activeListeningSection.questionGroups ?? []
                          : sections.flatMap((s) => s.questionGroups ?? [])
                      }
                      sectionInstructions={activeListeningSection?.instructionsMd}
                      answers={session.answers}
                      onAnswersChange={session.changeAnswers}
                    />
                  </div>
                </div>
              </Panel>
            </Group>
          </div>
        )}

        {/* WRITING SECTION */}
        {activeTab === "writing" && (
          <div className="flex h-full overflow-hidden">
            <div className="w-1/2 h-full overflow-y-auto bg-[var(--background)] border-r-[2px] border-[var(--border)] p-6">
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
              <div className="bg-white rounded-[2rem] border-[3px] border-[var(--border)] p-8 min-h-full">
                <div className="flex items-center justify-between mb-6">
                  <span className="font-bold text-xs text-white bg-[var(--foreground)] px-4 py-1.5 rounded-full">
                    {writingSection?.title || "Writing Task"}
                  </span>
                  <span className="text-xs font-bold tabular-nums text-[var(--primary-dark)] bg-[var(--primary-light)] px-3 py-1 rounded-full border-[2px] border-blue-200">
                    Target: {writingWordTarget} words
                  </span>
                </div>

                {writingSection?.instructionsMd && (
                  <div className="mb-6 pb-6 border-b-[2px] border-[var(--border)]">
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
                  <div className="prose prose-lg max-w-none text-[var(--foreground)] leading-loose">
                    <ReactMarkdown>{writingQuestion.promptMd}</ReactMarkdown>
                  </div>
                )}

                {!writingQuestion && (
                  <p className="text-sm text-[var(--text-muted)]">No writing task found.</p>
                )}
              </div>
            </div>

            <div className="w-1/2 flex flex-col bg-white relative">
              <div className="shrink-0 h-10 border-b-[2px] border-[var(--border)] bg-[var(--background)] flex items-center px-4 gap-2">
                <span className="text-xs font-bold text-[var(--text-muted)]">Word Processor</span>
              </div>

              <textarea
                value={writingValue}
                onChange={(e) => handleWritingChange(e.target.value)}
                placeholder="Start typing your essay here..."
                className="flex-1 w-full p-8 resize-none outline-none text-lg text-[var(--foreground)] leading-8 selection:bg-[var(--primary-light)]"
                style={{ fontFamily: "var(--font-heading)" }}
                spellCheck={false}
              />

              <div className="shrink-0 h-14 border-t-[2px] border-[var(--border)] bg-white px-6 flex items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-[var(--text-muted)]">Word Count</span>
                  <span
                    className={`text-lg font-extrabold tabular-nums ${writingWordCount >= writingWordTarget ? "text-[#15803D]" : "text-[var(--foreground)]"}`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {writingWordCount} / {writingWordTarget}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("speaking")}
                  className="text-sm font-bold text-[var(--primary)] bg-[var(--primary-light)] px-4 py-2 rounded-full border-[2px] border-[var(--border)] hover:bg-[var(--primary)] hover:text-white hover:border-[var(--primary-dark)] transition-all"
                >
                  Skip this section
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SPEAKING SECTION */}
        {activeTab === "speaking" && (
          <div className="h-full overflow-y-auto bg-[var(--background)] p-8">
            <div className="max-w-3xl mx-auto space-y-8">
              {speakingTasks.length > 1 && (
                <div className="flex flex-wrap justify-center gap-2">
                  {speakingTasks.map((item, idx) => {
                    const active = idx === speakingTaskIdx;
                    return (
                      <button
                        key={item.question.id || idx}
                        type="button"
                        onClick={() => setSpeakingTaskIdx(idx)}
                        aria-pressed={active}
                        className={`h-8 px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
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

              {/* Topic Card */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-[2rem] border-[3px] border-[var(--border)] p-8 text-center"
              >
                <div className="flex items-center justify-center gap-2 mb-6">
                  <span className="font-bold text-xs text-white bg-[var(--foreground)] px-4 py-1.5 rounded-full">
                    Speaking Task
                  </span>
                  <span className="text-xs font-bold text-[var(--primary-dark)] bg-[var(--primary-light)] px-3 py-1 rounded-full border-[2px] border-blue-200">
                    Optional
                  </span>
                </div>

                {speakingSection?.instructionsMd && (
                  <div className="text-sm text-[var(--text-body)] mb-6">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {speakingSection.instructionsMd}
                    </ReactMarkdown>
                  </div>
                )}

                {speakingQuestion && (
                  <div className="text-xl font-bold text-[var(--foreground)] leading-relaxed">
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
                className="bg-white rounded-[2rem] border-[3px] border-[var(--border)] p-8"
              >
                {/* Timer & Status */}
                <div className="flex items-center justify-center gap-6 mb-8">
                  <div className="bg-[var(--primary-light)] rounded-[2rem] px-6 py-3 border-[2px] border-[var(--border)] text-center">
                    <span className="text-xs font-bold text-[var(--text-muted)] block mb-1">Duration</span>
                    <span
                      className="font-extrabold text-2xl text-[var(--foreground)]"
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
                    </span>
                  </div>
                </div>

                {/* Microphone Button */}
                <div className="flex justify-center mb-8">
                  <button
                    onClick={isRecording ? handleStopRecording : handleStartRecording}
                    disabled={uploading || speakingSource === "upload"}
                    className={`w-32 h-32 rounded-full flex items-center justify-center transition-all font-extrabold text-3xl text-white border-[3px] ${
                      isRecording
                        ? "bg-[var(--destructive)] border-red-700 animate-pulse"
                        : uploading || speakingSource === "upload"
                        ? "bg-[var(--border)] cursor-not-allowed border-[var(--border)] text-[var(--text-muted)]"
                        : "bg-[var(--primary)] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)]"
                    }`}
                  >
                    {isRecording ? "STOP" : "REC"}
                  </button>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col gap-3 max-w-sm mx-auto">
                  <input
                    type="file"
                    accept="audio/mp3,audio/wav"
                    id="speaking-upload"
                    className="hidden"
                    disabled={speakingSource === "record" || uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUploadAudio(file);
                    }}
                  />

                  <label
                    htmlFor="speaking-upload"
                    className={`w-full px-4 py-3 rounded-full font-bold text-sm text-center transition-all flex items-center justify-center gap-2 ${
                      speakingSource === "record" || uploading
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
                    className={`w-full px-4 py-3 rounded-full font-bold text-sm border-[2px] transition-all flex items-center justify-center gap-2 ${
                      mediaBlobUrl && !uploading
                        ? "bg-[var(--skill-speaking)] text-white border-[var(--skill-speaking)] hover:opacity-90"
                        : "bg-[var(--background)] text-[var(--text-muted)] cursor-not-allowed border-[var(--border)]"
                    }`}
                  >
                    {uploading
                      ? "Uploading..."
                      : mediaBlobUrl
                      ? "Save & Continue"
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
        )}
      </main>
    </div>
  );
}
