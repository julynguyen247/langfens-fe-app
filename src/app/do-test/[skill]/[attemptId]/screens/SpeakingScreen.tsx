"use client";

import { isAxiosError } from "axios";
import VoiceWaveAnimation from "@/components/VoiceWaveAnimation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAttemptStore } from "@/stores/useAttemptStore";
import Modal from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { PronunciationAnalysisPanel } from "@/components/result/PronunciationAnalysisPanel";
import { MicPreflightCheck } from "@/components/roleplay/MicPreflightCheck";
import { useReactMediaRecorder } from "react-media-recorder";
import { getSpeakingExamsById, gradeSpeaking } from "@/services/speaking";
import {
  FONT_SIZE_CLASS_MAP,
  useDoTestUi,
} from "../components/common/DoTestUiContext";

import { formatTime, Icon } from "./shared";

type SpeakingExam = {
  id: string;
  title: string;
  description?: string;
  prompt?: string;
  taskText?: string;
};

type AudioSource = "none" | "record" | "upload";

const SAFE_AUDIO_ERRORS = new Set([
  "Recording is unavailable.",
  "Use a non-empty recording up to 25 MiB.",
  "The recording is no longer available. Please record again.",
]);

const SAFE_GRADE_CODES = new Set([
  "audio_too_large",
  "invalid_audio",
  "pronunciation_unavailable",
  "insufficient_pronunciation_coverage",
  "audio_processing_unavailable",
  "grading_unavailable",
]);

export function SpeakingScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const feedbackParams = useRef(new URLSearchParams(searchParams.toString()));

  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const examId =
    (attempt as any)?.paper?.id ?? (attempt as any)?.examId ?? attemptId;

  const { status, startRecording, stopRecording, mediaBlobUrl, clearBlobUrl } =
    useReactMediaRecorder({ audio: true });

  const [seconds, setSeconds] = useState(0);
  const [exam, setExam] = useState<SpeakingExam | null>(null);
  const [loadingExam, setLoadingExam] = useState(true);
  const [errorExam, setErrorExam] = useState<string | null>(null);
  const [grading, setGrading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const gradingRef = useRef(false);
  const submissionVersion = useRef(0);
  const pendingRecording = useRef<{ source: File | string; audio: Blob } | null>(null);
  const [audioSource, setAudioSource] = useState<AudioSource>("none");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState("");
  const [pronunciationId, setPronunciationId] = useState<string | null>(searchParams.get("pronunciationId"));
  const [submission, setSubmission] = useState<{ id: string; overallBand?: number } | null>(() => {
    const id = searchParams.get("speakingSubmissionId");
    return id ? { id } : null;
  });
  const [gradeError, setGradeError] = useState("");
  const [audioError, setAudioError] = useState("");
  const [micCheckOpen, setMicCheckOpen] = useState(false);

  const ui = useDoTestUi();
  const fontClass = ui ? FONT_SIZE_CLASS_MAP[ui.fontSize] : "text-[15px]";

  const isRecording = status === "recording";
  const hasAudio = Boolean(uploadedFile || mediaBlobUrl);
  const submitted = Boolean(submission);
  const hasFeedback = grading || Boolean(submission || pronunciationId || gradeError);

  function rememberFeedback(key: "pronunciationId" | "speakingSubmissionId", value: string | null) {
    if (value) feedbackParams.current.set(key, value);
    else feedbackParams.current.delete(key);
    const query = feedbackParams.current.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  }

  useEffect(() => () => { submissionVersion.current += 1; }, []);

  useEffect(() => {
    if (!uploadedFile) { setUploadPreview(""); return; }
    const url = URL.createObjectURL(uploadedFile);
    setUploadPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [uploadedFile]);

  useEffect(() => {
    let cancelled = false;

    async function fetchExam() {
      try {
        setLoadingExam(true);
        setErrorExam(null);
        const res = await getSpeakingExamsById(examId);
        if (cancelled) return;
        const data = res.data?.data ?? res.data;
        setExam(data ?? null);
      } catch (e) {
        console.error(e);
        if (!cancelled)
          setErrorExam("Could not load speaking test. Please try again.");
      } finally {
        if (!cancelled) setLoadingExam(false);
      }
    }

    fetchExam();
    return () => {
      cancelled = true;
    };
  }, [examId]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => setSeconds(value => value + 1), 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    if (isRecording && seconds >= 180) stopRecording();
  }, [isRecording, seconds, stopRecording]);

  function clearFeedback() {
    submissionVersion.current += 1;
    pendingRecording.current = null;
    setSubmission(null); setPronunciationId(null);
    setGradeError(""); setAudioError("");
    feedbackParams.current.delete("speakingSubmissionId");
    rememberFeedback("pronunciationId", null);
  }

  const handleStart = () => {
    if (gradingRef.current || audioSource === "upload") return;
    clearFeedback(); clearBlobUrl();
    setSeconds(0); setAudioSource("record");
    startRecording();
  };

  const handleStop = () => {
    if (isRecording) stopRecording();
  };

  const resetAudio = () => {
    if (gradingRef.current) return;
    clearFeedback(); clearBlobUrl(); setUploadedFile(null);
    setSeconds(0); setAudioSource("none");
  };

  const handleOpenConfirmGrade = () => {
    if (!hasAudio || gradingRef.current || submitted || isRecording) return;
    setConfirmOpen(true);
  };

  const doGrade = async () => {
    const source = uploadedFile ?? mediaBlobUrl;
    if (!source || gradingRef.current || submitted || isRecording) return;
    gradingRef.current = true;
    const version = ++submissionVersion.current;
    const current = () => version === submissionVersion.current;
    setGrading(true); setAudioError("");
    try {
      if (pendingRecording.current?.source !== source) {
        const audio = uploadedFile ?? await fetch(mediaBlobUrl!).then(response => {
          if (!response.ok) throw new Error("Recording is unavailable.");
          return response.blob();
        });
        if (!audio || !audio.size || audio.size > 25 * 1024 * 1024) throw new Error("Use a non-empty recording up to 25 MiB.");
        pendingRecording.current = { source, audio };
      }
      if (!current()) return;
      const pending = pendingRecording.current;
      if (!pending) throw new Error("The recording is no longer available. Please record again.");
      const { audio } = pending;
      setGradeError("");
      try {
        const response = await gradeSpeaking({ examId: exam?.id ?? examId, timeSpentSeconds: seconds, speech: audio });
        if (!current()) return;
        const data = response.data?.data ?? response.data;
        const id = data?.id ?? data?.res?.submissionId ?? data?.submissionId;
        if (typeof id !== "string" || !id) throw new Error("No submission ID returned.");
        const band = data?.res?.overallBand ?? data?.overallBand;
        setSubmission({ id, overallBand: typeof band === "number" && Number.isFinite(band) ? band : undefined });
        rememberFeedback("speakingSubmissionId", id);
        const analysisId = data?.pronunciationAnalysisId ?? data?.res?.pronunciationAnalysisId;
        if (typeof analysisId === "string" && analysisId) {
          setPronunciationId(analysisId);
          rememberFeedback("pronunciationId", analysisId);
        }
      } catch (cause) {
        if (!current()) return;
        const payload = isAxiosError(cause) ? (cause.response?.data as Record<string, unknown> | undefined) : undefined;
        const analysisId = typeof payload?.pronunciationAnalysisId === "string" && payload.pronunciationAnalysisId
          ? payload.pronunciationAnalysisId
          : null;
        if (analysisId) {
          setPronunciationId(analysisId);
          rememberFeedback("pronunciationId", analysisId);
        }
        const detail = typeof payload?.code === "string" && SAFE_GRADE_CODES.has(payload.code) &&
          typeof payload?.detail === "string" && payload.detail.trim()
          ? payload.detail.trim()
          : null;
        setGradeError(
          detail ?? "Band grading is unavailable. Any pronunciation feedback remains visible below; no band was invented."
        );
      }
    } catch (cause) {
      if (current()) {
        const message =
          cause instanceof Error && SAFE_AUDIO_ERRORS.has(cause.message)
            ? cause.message
            : "Could not read this recording. Please select or record audio again.";
        setAudioError(message);
      }
    } finally {
      if (current()) { setGrading(false); gradingRef.current = false; }
    }
  };

  const handleUploadAudio = (file: File) => {
    if (gradingRef.current || isRecording) return;
    if (!file.size || file.size > 25 * 1024 * 1024) { setAudioError("Use a non-empty recording up to 25 MiB."); return; }
    clearFeedback(); clearBlobUrl();
    setUploadedFile(file); setAudioSource("upload"); setSeconds(0);
  };

  const handleConfirmGrade = async () => {
    setConfirmOpen(false);
    await doGrade();
  };

  if (loadingExam) {
    return (
      <div className="h-full bg-[#F8FAFC] flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#2563EB]" />
        <p className="text-sm text-[#64748B] font-semibold">Loading speaking test...</p>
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
          Speaking test not found. Go back and try again.
        </p>
      </div>
    );
  }

  const title = exam.title || "Speaking test";
  const promptText = exam.description?.trim() || exam.taskText?.trim() || "";
  const description =
    promptText ||
    "Speak clearly and naturally about the title topic above. Try to give full, well-developed answers.";

  return (
    <>
      <div className="h-full overflow-y-auto exam-scroll bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto my-5 sm:my-6 w-full px-4 sm:px-6 lg:px-8">
          <div className="min-w-0 space-y-5 pb-8">
            {/* Header Card */}
            <div className="duo-card px-5 sm:px-6 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#7C3AED] font-bold uppercase tracking-wide">
                  IELTS Speaking
                </p>
                <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] mt-1">
                  {title}
                </h2>
                <p className="mt-1 max-w-xl text-xs text-[#64748B]">
                  Submit your recording once to see pronunciation findings here, without leaving the test. Up to 3 minutes / 25 MiB. Private audio expires after 24 hours and can be deleted here. The band grader remains transcript-based.
                </p>
              </div>

              <div className="flex items-center gap-4 sm:gap-5 text-sm">
                <div className="flex flex-col items-start sm:items-end">
                  <span className="text-[11px] text-[#64748B] font-bold">Timer</span>
                  <span className="font-bold tabular-nums text-lg text-[#0F172A]">
                    {formatTime(seconds)}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full border-2 text-xs font-bold ${
                    status === "recording"
                      ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
                      : status === "stopped"
                      ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#86EFAC]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] shadow-[0_2px_0_#E2E8F0]"
                  }`}
                >
                  <span
                    className={`mr-2 h-2 w-2 rounded-full ${
                      status === "recording"
                        ? "bg-[#FF4B4B] animate-pulse"
                        : status === "stopped"
                        ? "bg-[#58CC02]"
                        : "bg-[#94A3B8]"
                    }`}
                  />
                  {status === "idle" && "Ready"}
                  {status === "recording" && "Recording"}
                  {status === "stopped" && "Recorded"}
                </span>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-5 pb-6 lg:pb-0">
              {/* Task question card */}
              <section className="flex-1 duo-card p-5 sm:p-6 flex flex-col min-h-0">
                <div>
                  <h3 className="text-base font-bold text-[#0F172A]">
                    Task question
                  </h3>
                  <p className={`${fontClass} text-[#1E293B] leading-relaxed whitespace-pre-line mt-2`}>
                    {description}
                  </p>
                </div>
              </section>

              <input
                type="file"
                accept=".wav,.mp3,.webm,.ogg,.m4a,.flac,audio/*"
                id="speaking-upload"
                className="hidden"
                disabled={
                  isRecording ||
                  grading ||
                  audioSource === "record"
                }
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.currentTarget.value = "";
                  if (file) handleUploadAudio(file);
                }}
              />

              {/* Recording panel */}
              <section className="w-full lg:max-w-md flex flex-col gap-4">
                <div className="duo-card p-5 sm:p-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      Recording panel
                    </h3>
                    <button
                      type="button"
                      onClick={() => setMicCheckOpen((v) => !v)}
                      aria-expanded={micCheckOpen}
                      className="inline-flex h-8 items-center rounded-[10px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-bold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                    >
                      {micCheckOpen ? "Hide Mic Check" : "Check Microphone"}
                    </button>
                  </div>

                  <p className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#475569]">
                    1. Record or upload (max 3 min) → 2. Preview audio → 3. Submit recording
                  </p>

                  {micCheckOpen && <MicPreflightCheck compact />}

                  <div className="flex justify-center my-2 sm:my-3">
                    <div className="relative flex items-center justify-center w-full max-w-[16rem] h-24 bg-[#F8FAFC] rounded-[16px] border-2 border-[#E2E8F0] overflow-hidden">
                      {isRecording ? (
                        <VoiceWaveAnimation
                          isRecording={isRecording}
                          barCount={32}
                          height={64}
                          activeColor="#2563EB"
                          idleColor="#94A3B8"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-[#64748B]">
                          <Icon name="mic" className="text-3xl" />
                          <span className="text-xs font-bold mt-1">
                            {hasAudio
                              ? audioSource === "upload"
                                ? "Audio uploaded"
                                : "Recording ready"
                              : "Press Start to record"}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap gap-2.5 mt-2">
                    <label
                      htmlFor="speaking-upload"
                      className={`flex-1 h-10 px-3 text-sm inline-flex items-center justify-center text-center ${
                        isRecording || grading || !!mediaBlobUrl
                          ? "rounded-[14px] border-2 border-[#E2E8F0] bg-[#F1F5F9] font-bold text-[#475569] cursor-not-allowed pointer-events-none"
                          : "duo-btn-secondary cursor-pointer"
                      }`}
                    >
                      Upload audio
                    </label>

                    <button
                      type="button"
                      onClick={handleStart}
                      disabled={
                        isRecording ||
                        grading ||
                        audioSource === "upload"
                      }
                      className="duo-btn-primary flex-1 h-10 px-3 text-sm inline-flex items-center justify-center"
                    >
                      Start
                    </button>

                    <button
                      type="button"
                      onClick={handleStop}
                      disabled={!isRecording || grading}
                      className="flex-1 h-10 px-3 rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] font-bold text-sm text-white shadow-[0_4px_0_#B91C1C] transition-all hover:bg-[#EF4444] active:translate-y-[2px] active:shadow-[0_2px_0_#B91C1C] disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100 inline-flex items-center justify-center"
                    >
                      Stop
                    </button>
                  </div>

                  {uploadedFile && <p className="text-sm text-[#334155]">Selected recording: {uploadedFile.name}</p>}
                  {(uploadPreview || mediaBlobUrl) && <audio controls src={uploadPreview || mediaBlobUrl} aria-label="Preview your speaking recording" className="w-full" />}
                  {audioError && <p role="alert" className="text-sm font-semibold text-[#DC2626]">{audioError}</p>}
                  <Button type="button" onClick={handleOpenConfirmGrade} disabled={!hasAudio || grading || isRecording || submitted} className="mt-2 w-full">
                    {grading ? "Submitting recording…" : submitted ? "Recording submitted" : gradeError || pronunciationId ? "Retry unavailable feedback" : "Submit recording"}
                  </Button>

                  {(mediaBlobUrl || audioSource === "upload" || hasFeedback) && !grading && (
                    <button
                      type="button"
                      onClick={resetAudio}
                      className="w-full text-xs text-[#64748B] hover:text-[#DC2626] font-bold underline mt-1"
                    >
                      Reset audio & try again
                    </button>
                  )}
                </div>
              </section>
            </div>
            {hasFeedback && <section aria-label="Feedback on your speaking submission" className="space-y-5 pb-8">
              <div className="duo-card p-6 space-y-3">
                <h2 className="text-xl font-bold text-[#0F172A]">Feedback on this recording</h2>
                <p className="text-sm text-[#64748B]">One submission runs pronunciation analysis and IELTS speaking grading together on your recording.</p>
                {grading && !submission && <p role="status">Analyzing pronunciation and grading your recording…</p>}
                {gradeError && <p role="alert" className="text-sm text-[#DC2626]">{gradeError}</p>}
                {submission && <p role="status">Speaking grading finished.{submission.overallBand !== undefined && ` Estimated band: ${submission.overallBand.toFixed(1)}.`}</p>}
                {submission && !grading && <Link className="text-sm font-bold text-[#2563EB] underline" href={`/attempts/${encodeURIComponent(submission.id)}?source=speaking${pronunciationId ? `&pronunciationId=${encodeURIComponent(pronunciationId)}` : ""}`}>View detailed band feedback</Link>}
              </div>
              {pronunciationId && <PronunciationAnalysisPanel key={pronunciationId} analysisId={pronunciationId} onDeleted={() => {
                setPronunciationId(null); rememberFeedback("pronunciationId", null);
              }} />}
            </section>}
          </div>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit speaking recording"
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
              onClick={handleConfirmGrade}
              className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm"
            >
              Submit
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#334155]">
          Submit this recording for band feedback and whole-recording pronunciation analysis?
          <br />
          Your findings will appear on this page. You do not need to upload the audio again or open a separate analysis page.
        </p>
      </Modal>
    </>
  );
}
