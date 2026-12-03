"use client";

import VoiceWaveAnimation from "@/components/VoiceWaveAnimation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAttemptStore } from "@/stores/useAttemptStore";
import Modal from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { PronunciationAnalysisPanel } from "@/components/result/PronunciationAnalysisPanel";
import { useReactMediaRecorder } from "react-media-recorder";
import { getSpeakingExamsById, gradeSpeaking } from "@/services/speaking";
import { startPronunciation } from "@/services/pronunciation";

import { formatTime, Icon } from "./shared";

type SpeakingExam = {
  id: string;
  title: string;
  description?: string;
  prompt?: string;
  taskText?: string;
};

type AudioSource = "none" | "record" | "upload";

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
  const pendingRecording = useRef<{ source: File | string; audio: Blob; requestId: string } | null>(null);
  const [audioSource, setAudioSource] = useState<AudioSource>("none");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState("");
  const [pronunciationId, setPronunciationId] = useState<string | null>(searchParams.get("pronunciationId"));
  const [submission, setSubmission] = useState<{ id: string; overallBand?: number } | null>(() => {
    const id = searchParams.get("speakingSubmissionId");
    return id ? { id } : null;
  });
  const [gradeError, setGradeError] = useState("");
  const [pronunciationError, setPronunciationError] = useState("");
  const [audioError, setAudioError] = useState("");

  const isRecording = status === "recording";
  const hasAudio = Boolean(uploadedFile || mediaBlobUrl);
  const submitted = Boolean(submission && pronunciationId);
  const hasFeedback = grading || Boolean(submission || pronunciationId || gradeError || pronunciationError);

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
    setGradeError(""); setPronunciationError(""); setAudioError("");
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
        pendingRecording.current = { source, audio, requestId: crypto.randomUUID() };
      }
      if (!current()) return;
      const pending = pendingRecording.current;
      if (!pending) throw new Error("The recording is no longer available. Please record again.");
      const { audio, requestId } = pending;
      const tasks: Promise<void>[] = [];
      if (!pronunciationId) {
        setPronunciationError("");
        tasks.push(startPronunciation(audio, "free_speech", "", requestId).then(row => {
          if (!current()) return;
          setPronunciationId(row.id); rememberFeedback("pronunciationId", row.id);
        }).catch(() => {
          if (current()) setPronunciationError("Pronunciation analysis could not start. No sound-level diagnosis was produced. Retry unavailable feedback without resubmitting any successful band result.");
        }));
      }
      if (!submission) {
        setGradeError("");
        tasks.push(gradeSpeaking({ examId: exam?.id ?? examId, timeSpentSeconds: seconds, speech: audio }).then(response => {
          if (!current()) return;
          const data = response.data?.data ?? response.data;
          const id = data?.id ?? data?.res?.submissionId ?? data?.submissionId;
          if (typeof id !== "string" || !id) throw new Error("No submission ID returned.");
          const band = data?.res?.overallBand ?? data?.overallBand;
          setSubmission({ id, overallBand: typeof band === "number" && Number.isFinite(band) ? band : undefined });
          rememberFeedback("speakingSubmissionId", id);
        }).catch(() => {
          if (current()) setGradeError("Band grading is unavailable. Any pronunciation feedback remains visible below; no band was invented.");
        }));
      }
      await Promise.all(tasks);
    } catch (cause) {
      if (current()) setAudioError(cause instanceof Error ? cause.message : "Could not read this recording. Please select or record audio again.");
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
      <div className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-[4px] border-[var(--border)] border-t-[var(--primary)]" />
        <p className="text-sm text-[var(--text-muted)] font-bold">Loading speaking test...</p>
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
          Speaking test not found. Go back and try again.
        </p>
      </div>
    );
  }

  const title = exam.title || "Speaking test";
  const description =
    exam.description ??
    exam.taskText ??
    "You will speak about the topic below. Try to give full, natural answers.";

  return (
    <>
      <div className="h-full overflow-y-auto bg-[var(--background)]">
        <div className="max-w-7xl mx-auto my-4 sm:my-8 w-full px-4 sm:px-6 lg:px-8">
          <main className="min-w-0 space-y-5 pb-8">
            {/* Header Card */}
            <div className="bg-white border-[3px] border-[var(--border)] rounded-[2rem] px-4 sm:px-8 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--text-muted)] font-bold">
                  IELTS Speaking
                </p>
                <p className="mt-1 max-w-xl text-xs text-[var(--text-muted)]">Submit your recording once to see pronunciation findings here, without leaving the test. Up to 3 minutes / 25 MiB. Private audio expires after 24 hours and can be deleted here. The band grader remains transcript-based.</p>
                <h2
                  className="text-lg sm:text-xl font-bold text-[var(--foreground)] mt-1"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  {title}
                </h2>
              </div>

              <div className="flex items-center gap-4 sm:gap-6 text-sm">
                <div className="flex flex-col items-end">
                  <span className="text-xs text-[var(--text-muted)] font-bold">Timer</span>
                  <span
                    className="font-bold text-lg text-[var(--foreground)]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {formatTime(seconds)}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center px-4 py-1.5 rounded-full border-[2px] text-xs font-bold ${
                    status === "recording"
                      ? "border-red-300 bg-red-50 text-red-700"
                      : status === "stopped"
                      ? "border-[var(--skill-speaking-border)] bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)]"
                      : "border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]"
                  }`}
                >
                  <span
                    className={`mr-2 h-2.5 w-2.5 rounded-full ${
                      status === "recording"
                        ? "bg-red-500 animate-pulse"
                        : status === "stopped"
                        ? "bg-[var(--skill-speaking)]"
                        : "bg-[var(--text-muted)]"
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
              <section className="flex-1 bg-white border-[3px] border-[var(--border)] rounded-[2rem] p-5 sm:p-7 flex flex-col min-h-0">
                <div>
                  <h3
                    className="text-base font-bold text-[var(--foreground)]"
                    style={{ fontFamily: "var(--font-heading)" }}
                  >
                    Task question
                  </h3>
                  <p className="text-base text-[var(--text-body)] leading-relaxed whitespace-pre-line mt-2">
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
                <div className="bg-white border-[3px] border-[var(--border)] rounded-[2rem] p-5 sm:p-6 flex flex-col gap-4">
                  <h3
                    className="text-sm font-bold text-[var(--foreground)]"
                    style={{ fontFamily: "var(--font-heading)" }}
                  >
                    Recording panel
                  </h3>

                  <div className="flex justify-center my-4 sm:my-6">
                    <div className="relative flex items-center justify-center w-full max-w-[16rem] h-24 bg-slate-50 rounded-xl border-[2px] border-slate-200 overflow-hidden">
                      {isRecording ? (
                        <VoiceWaveAnimation
                          isRecording={isRecording}
                          barCount={32}
                          height={64}
                          activeColor="#317EFF"
                          idleColor="#94A3B8"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-400">
                          <Icon name="mic" className="text-4xl" />
                          <span className="text-xs font-semibold mt-1">Ready</span>
                        </div>
                      )}

                      <div className="absolute top-2 right-3 text-[11px] text-slate-500 font-mono bg-white px-2 py-0.5 rounded-full border border-slate-200">
                        {formatTime(seconds)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap gap-2.5 sm:gap-3 mt-3">
                    <label
                      htmlFor="speaking-upload"
                      className={`flex-1 px-4 py-2.5 rounded-full font-bold text-sm text-center transition-all duration-150 ${
                        isRecording || grading || !!mediaBlobUrl
                          ? "bg-[var(--background)] text-[var(--text-muted)] cursor-not-allowed pointer-events-none border-[2px] border-[var(--border)]"
                          : "bg-white text-[var(--primary)] border-[2px] border-[var(--primary)] cursor-pointer hover:bg-[var(--primary-light)]"
                      }`}
                      style={{ fontFamily: "var(--font-heading)" }}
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
                      className={`flex-1 px-4 py-2.5 rounded-full font-bold text-sm transition-all duration-150 ${
                        isRecording ||
                        grading ||
                        audioSource === "upload"
                          ? "bg-[var(--background)] text-[var(--text-muted)] cursor-not-allowed border-[2px] border-[var(--border)]"
                          : "bg-[var(--primary)] text-white border-[2px] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)]"
                      }`}
                      style={{ fontFamily: "var(--font-heading)" }}
                    >
                      Start
                    </button>

                    <button
                      type="button"
                      onClick={handleStop}
                      disabled={!isRecording || grading}
                      className={`flex-1 px-4 py-2.5 rounded-full font-bold text-sm transition-all duration-150 ${
                        !isRecording || grading
                          ? "bg-[var(--background)] text-[var(--text-muted)] cursor-not-allowed border-[2px] border-[var(--border)]"
                          : "bg-[var(--destructive)] text-white border-[2px] border-red-700 hover:bg-red-700"
                      }`}
                      style={{ fontFamily: "var(--font-heading)" }}
                    >
                      Stop
                    </button>
                  </div>

                  {uploadedFile && <p className="text-sm text-[var(--text-body)]">Selected recording: {uploadedFile.name}</p>}
                  {(uploadPreview || mediaBlobUrl) && <audio controls src={uploadPreview || mediaBlobUrl} aria-label="Preview your speaking recording" className="w-full" />}
                  {audioError && <p role="alert" className="text-sm text-red-700">{audioError}</p>}
                  <Button type="button" onClick={handleOpenConfirmGrade} disabled={!hasAudio || grading || isRecording || submitted} className="mt-3 w-full">
                    {grading ? "Submitting recording…" : submitted ? "Recording submitted" : submission || pronunciationId ? "Retry unavailable feedback" : "Submit recording"}
                  </Button>

                  {(mediaBlobUrl || audioSource === "upload" || hasFeedback) && !grading && (
                    <button
                      type="button"
                      onClick={resetAudio}
                      className="w-full text-xs text-[var(--text-muted)] hover:text-[var(--destructive)] font-bold underline mt-2"
                      style={{ fontFamily: "var(--font-heading)" }}
                    >
                      Reset audio & try again
                    </button>
                  )}
                </div>
              </section>
            </div>
            {hasFeedback && <section aria-label="Feedback on your speaking submission" className="space-y-5 pb-8">
              <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-3">
                <h2 className="text-2xl font-bold">Feedback on this recording</h2>
                <p className="text-sm text-[var(--text-muted)]">Audio pronunciation analysis and transcript-based band grading run separately. A delay or failure in one does not hide feedback from the other.</p>
                {grading && !submission && <p role="status">Transcript-based band grading is in progress. You can inspect pronunciation feedback below as it arrives.</p>}
                {grading && !pronunciationId && !pronunciationError && <p role="status">Submitting your recording for pronunciation analysis…</p>}
                {gradeError && <p role="alert" className="text-sm text-red-700">{gradeError}</p>}
                {pronunciationError && <p role="alert" className="text-sm text-red-700">{pronunciationError}</p>}
                {submission && <p role="status">Transcript-based grading finished.{submission.overallBand !== undefined && ` Estimated band: ${submission.overallBand.toFixed(1)}.`} This is not a sound-by-sound pronunciation grade.</p>}
                {submission && !grading && <Link className="text-sm font-semibold text-blue-700 underline" href={`/attempts/${encodeURIComponent(submission.id)}?source=speaking&pronunciationId=${encodeURIComponent(pronunciationId ?? "unavailable")}`}>View detailed band feedback</Link>}
              </div>
              {pronunciationId && <PronunciationAnalysisPanel key={pronunciationId} analysisId={pronunciationId} onDeleted={() => {
                setPronunciationId(null); rememberFeedback("pronunciationId", null);
              }} />}
            </section>}
          </main>
        </div>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit speaking recording"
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
              onClick={handleConfirmGrade}
              className="px-5 py-2.5 rounded-full bg-[var(--primary)] text-white font-bold text-sm border-[2px] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)] transition-all duration-150"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Submit
            </button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-body)]">
          Submit this recording for band feedback and whole-recording pronunciation analysis?
          <br />
          Your findings will appear on this page. You do not need to upload the audio again or open a separate analysis page.
        </p>
      </Modal>
    </>
  );
}
