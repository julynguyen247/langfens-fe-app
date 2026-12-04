"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  deletePronunciation,
  getPronunciation,
  getPronunciationAudio,
  listPronunciation,
  startPronunciation,
  type PronunciationAnalysis,
  type PronunciationHistoryItem,
  type PronunciationMode,
} from "@/services/pronunciation";
import AudioRecorderBar from "../roleplay/AudioRecorderBar";
import { PronunciationReportView } from "@/components/result/PronunciationReportView";

const STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
};

function formatStatus(status: string): string {
  return (
    STATUS_LABELS[status.toLowerCase()] ??
    status.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase())
  );
}

function errorMessage(error: unknown) {
  if (isAxiosError(error)) {
    const detail = error.response?.data?.detail ?? error.response?.data?.message;
    if (typeof detail === "string" && detail.trim()) return detail;
    return "Pronunciation analysis is unavailable. Please try again later.";
  }
  if (
    error instanceof Error &&
    error.message &&
    !/request failed|network error|timeout|status code/i.test(error.message)
  ) {
    return error.message;
  }
  return "Pronunciation analysis is unavailable. Please try again later.";
}

function ReadAloudContent() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("analysisId");
  const reducedMotion = useReducedMotion();
  const [mode, setMode] = useState<PronunciationMode>("free_speech");
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loadedAnalysis, setAnalysis] = useState<PronunciationAnalysis | null>(
    null
  );
  const analysis = loadedAnalysis?.id === selectedId ? loadedAnalysis : null;
  const [history, setHistory] = useState<PronunciationHistoryItem[]>([]);
  const [audioUrl, setAudioUrl] = useState("");
  const [savedAudio, setSavedAudio] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [audioError, setAudioError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const pendingUpload = useRef<{
    audio: File;
    mode: PronunciationMode;
    reference: string;
    requestId: string;
  } | null>(null);
  const active =
    analysis?.status === "queued" || analysis?.status === "processing";
  const disabled = busy || deleting || active;
  const referenceReady = mode === "free_speech" || Boolean(reference.trim());

  useEffect(() => {
    const abort = new AbortController();
    void listPronunciation(abort.signal)
      .then(setHistory)
      .catch((cause) => {
        if (!abort.signal.aborted) setError(errorMessage(cause));
      });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setAnalysis(null);
      return;
    }
    const abort = new AbortController();
    setAnalysis(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const row = await getPronunciation(selectedId!, abort.signal);
        if (abort.signal.aborted) return;
        setAnalysis(row);
        setError("");
        if (row.status === "queued" || row.status === "processing")
          timer = setTimeout(() => void poll(), 1500);
        else
          void listPronunciation(abort.signal)
            .then(setHistory)
            .catch(() => {});
      } catch (cause) {
        if (!abort.signal.aborted) {
          setError(errorMessage(cause));
          const status = isAxiosError(cause) ? cause.response?.status : undefined;
          if (![401, 403, 404].includes(status ?? 0))
            timer = setTimeout(() => void poll(), 2500);
        }
      }
    }
    void poll();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [selectedId]);

  useEffect(() => {
    setAudioUrl("");
    setSavedAudio(null);
    setAudioError("");
    if (!selectedId) return;
    const abort = new AbortController();
    let url = "";
    void getPronunciationAudio(selectedId, abort.signal)
      .then((audio) => {
        if (abort.signal.aborted) return;
        url = URL.createObjectURL(audio);
        setAudioUrl(url);
        setSavedAudio(audio);
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setAudioError("Recording playback is unavailable or expired.");
      });
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [selectedId]);

  async function submit(audio: File) {
    setBusy(true);
    setError("");
    try {
      if (!referenceReady)
        throw new Error(
          "Enter the full reading text before submitting audio."
        );
      const intendedText = mode === "read_aloud" ? reference.trim() : "";
      const pending = pendingUpload.current;
      if (
        !pending ||
        pending.audio !== audio ||
        pending.mode !== mode ||
        pending.reference !== intendedText
      )
        pendingUpload.current = {
          audio,
          mode,
          reference: intendedText,
          requestId: crypto.randomUUID(),
        };
      const row = await startPronunciation(
        audio,
        mode,
        intendedText,
        pendingUpload.current!.requestId
      );
      pendingUpload.current = null;
      setAnalysis(row);
      setHistory((previous) =>
        [row, ...previous.filter((item) => item.id !== row.id)].slice(0, 20)
      );
      router.replace(
        `/speaking/read-aloud?analysisId=${encodeURIComponent(row.id)}`
      );
    } catch (cause) {
      setError(errorMessage(cause));
      throw cause;
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!selectedId) return;
    setDeleting(true);
    setError("");
    try {
      await deletePronunciation(selectedId);
      setHistory((previous) =>
        previous.filter((item) => item.id !== selectedId)
      );
      setAnalysis(null);
      router.replace("/speaking/read-aloud");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
    >
      <Link
        href="/speaking/roleplay"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
      >
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
        <span>Back to speaking practice</span>
      </Link>

      <header className="space-y-2">
        <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-speaking-border)] bg-[var(--skill-speaking-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-speaking)] shadow-[0_2px_0_#DDD6FE]">
          Speaking · Read-Aloud
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Feedback on your whole recording
        </h1>
        <p className="text-sm font-medium text-[#334155]">
          Upload or record your own English speech. Inspect findings throughout
          the recording, the expected sounds, practice advice and the relevant
          audio regions.
        </p>
        <p className="text-xs font-medium text-[#64748B]">
          Research mode: model findings are not yet independently validated on
          new learners. This is not an IELTS band assessment.
        </p>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-4 text-sm font-semibold text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
        >
          {error}
        </p>
      )}

      <section
        aria-label="Submit your recording"
        className="duo-card space-y-4 p-5 sm:p-6"
      >
        <fieldset disabled={disabled} className="space-y-2.5">
          <legend className="text-sm font-extrabold text-[#0F172A] mb-1">
            What are you recording?
          </legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-center gap-2.5 px-4 py-3 text-sm font-bold ${
                mode === "free_speech" ? "duo-choice-active" : "duo-choice text-[#334155]"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value="free_speech"
                checked={mode === "free_speech"}
                onChange={() => setMode("free_speech")}
                className="h-4 w-4 accent-[#2563EB]"
              />
              My own speech, without a reading text
            </label>
            <label
              className={`flex cursor-pointer items-center gap-2.5 px-4 py-3 text-sm font-bold ${
                mode === "read_aloud" ? "duo-choice-active" : "duo-choice text-[#334155]"
              }`}
            >
              <input
                type="radio"
                name="mode"
                value="read_aloud"
                checked={mode === "read_aloud"}
                onChange={() => setMode("read_aloud")}
                className="h-4 w-4 accent-[#2563EB]"
              />
              I am reading a text
            </label>
          </div>
        </fieldset>

        {mode === "read_aloud" ? (
          <label className="block space-y-2 text-sm font-bold text-[#0F172A]">
            Full reading text
            <textarea
              value={reference}
              maxLength={6000}
              rows={5}
              disabled={disabled}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Paste any English passage you want to read aloud."
              className="duo-input block w-full px-4 py-3 text-sm font-normal text-[#0F172A] placeholder:text-[#64748B] disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
            />
          </label>
        ) : (
          <p className="text-sm font-normal text-[#64748B]">
            Speech recognition supplies an inferred transcript. Without intended
            text, the system cannot know which whole words or sentences you
            meant to say but left out.
          </p>
        )}

        <p className="text-xs font-medium text-[#64748B]">
          WAV, WebM or MP3 · 0.25–180 seconds · up to 25 MB and 600 English
          words. Audio and analysis are private to your account, expire after 24
          hours and can be deleted sooner.
        </p>

        <AudioRecorderBar
          onSendAudio={submit}
          disabled={disabled || !referenceReady}
        />

        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (file) void submit(file).catch(() => {});
          }}
        >
          <label className="block min-w-0 flex-1 space-y-2 text-sm font-bold text-[#0F172A]">
            Or upload your audio
            <input
              type="file"
              accept=".wav,.webm,.mp3,.ogg,.m4a,audio/*"
              disabled={disabled}
              className="duo-input block w-full px-3 py-2 text-sm font-normal text-[#334155] file:mr-3 file:rounded-[10px] file:border-2 file:border-[#93C5FD] file:bg-[#EFF6FF] file:px-3 file:py-1 file:text-xs file:font-bold file:text-[#1D4ED8]"
              onChange={(event) =>
                setFile(event.currentTarget.files?.[0] ?? null)
              }
            />
          </label>
          <button
            type="submit"
            disabled={disabled || !file || !referenceReady}
            className="duo-btn-primary h-10 px-5 text-sm disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            {busy ? "Uploading…" : "Analyze my recording"}
          </button>
        </form>
        {file && (
          <p className="text-sm font-medium text-[#64748B]">
            Selected recording: {file.name}
          </p>
        )}
      </section>

      {selectedId && (
        <section
          aria-label="Analysis status"
          className="duo-card flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6"
        >
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Current analysis
            </h2>
            <p role="status" className="text-sm font-medium text-[#334155]">
              {analysis
                ? active
                  ? `${analysis.status === "queued" ? "Queued" : "Processing your recording"} — you can return to this page later.`
                  : `Processing finished: ${formatStatus(analysis.status)}.`
                : "Loading analysis…"}
            </p>
            {analysis?.error && (
              <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
                {analysis.error}
              </p>
            )}
            {analysis && (
              <p className="text-xs font-medium text-[#64748B] tabular-nums">
                Expires {new Date(analysis.expiresAt).toLocaleString("en-US")}.
                Completed means processing finished, not that pronunciation is
                correct.
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={deleting || busy}
            onClick={() => void remove()}
            className="h-10 rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 text-[13.5px] font-bold text-[#B91C1C] shadow-[0_3px_0_#FECDD3] transition-all hover:bg-[#FFE4E6] active:translate-y-[2px] active:shadow-[0_1px_0_#FECDD3] disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            {deleting
              ? "Deleting…"
              : active
                ? "Cancel and delete recording"
                : "Delete recording and analysis"}
          </button>
        </section>
      )}

      {audioError && (
        <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
          {audioError}
        </p>
      )}

      {analysis?.result?.mode === "free_speech" && savedAudio && (
        <section className="duo-card space-y-3 p-5 sm:p-6">
          <p className="text-sm text-[#334155]">
            If speech recognition heard the wrong words, review and correct its
            transcript before reanalyzing the same recording. The edited text
            becomes your intended reading text, not verified audio evidence.
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setMode("read_aloud");
              setReference(analysis.result!.transcript);
              setFile(
                new File([savedAudio], "previous-recording.wav", {
                  type: "audio/wav",
                })
              );
              window.scrollTo({
                top: 0,
                behavior: reducedMotion ? "instant" : "smooth",
              });
            }}
            className="duo-btn-secondary h-10 px-4 text-[13.5px] disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            Review transcript and reanalyze this recording
          </button>
        </section>
      )}

      {analysis?.result && (
        <PronunciationReportView
          key={analysis.id}
          report={analysis.result}
          audioUrl={audioUrl}
        />
      )}

      <section
        aria-label="Recent private analyses"
        className="duo-card space-y-3 p-5 sm:p-6"
      >
        <h2 className="text-base font-extrabold text-[#0F172A]">Recent analyses</h2>
        {history.length === 0 && (
          <p className="text-sm font-medium text-[#64748B]">
            Your analyses will appear here for 24 hours.
          </p>
        )}
        <ul className="space-y-2">
          {history.map((item) => (
            <li key={item.id}>
              <Link
                href={`/speaking/read-aloud?analysisId=${encodeURIComponent(item.id)}`}
                onClick={() => {
                  setAnalysis(null);
                  setError("");
                }}
                className="duo-chip inline-flex items-center px-3.5 py-2 text-sm font-bold text-[#1D4ED8] tabular-nums"
              >
                {new Date(item.createdAt).toLocaleString("en-US")} ·{" "}
                {item.mode === "read_aloud" ? "Reading text" : "Own speech"} ·{" "}
                {formatStatus(item.status)}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </motion.div>
  );
}

export default function ReadAloudPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto max-w-5xl px-4 py-8 text-sm text-[#64748B]">
          Loading pronunciation analysis…
        </p>
      }
    >
      <ReadAloudContent />
    </Suspense>
  );
}
