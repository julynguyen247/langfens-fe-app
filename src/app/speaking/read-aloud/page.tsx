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
  type PronunciationAccent,
  type PronunciationAnalysis,
  type PronunciationHistoryItem,
  type PronunciationMode,
  type PronunciationReport,
} from "@/services/pronunciation";
import { AudioValidationError, validateAudioBlob } from "@/utils/audio";
import AudioRecorderBar from "../roleplay/AudioRecorderBar";
import { MicPreflightCheck } from "@/components/roleplay/MicPreflightCheck";
import { PronunciationReportView } from "@/components/result/PronunciationReportView";

const STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  processing: "Processing",
  completed: "Completed",
  partial: "Partial",
  failed: "Failed",
};

const ACCENT_OPTIONS: { value: PronunciationAccent; label: string }[] = [
  { value: "us", label: "US (General American)" },
  { value: "uk", label: "UK (British SSBE)" },
  { value: "au", label: "AU (Australian)" },
];

const STARTER_PASSAGES: { id: string; label: string; text: string }[] = [
  {
    id: "warmup",
    label: "Short warm-up",
    text: "The weather this morning is bright and cool. I enjoy walking through the park while birds sing in the trees.",
  },
  {
    id: "daily",
    label: "Daily routine",
    text: "Every weekday I wake up around seven, make a cup of coffee, and plan my study goals before checking my messages.",
  },
  {
    id: "academic",
    label: "Academic topic",
    text: "Public transportation reduces traffic congestion and lowers air pollution, making large cities healthier and more affordable for residents.",
  },
];

function formatStatus(status: string): string {
  return (
    STATUS_LABELS[status.toLowerCase()] ??
    status.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase())
  );
}

function errorMessage(error: unknown): { message: string; degraded: boolean } {
  if (error instanceof AudioValidationError) {
    return { message: error.message, degraded: false };
  }
  if (isAxiosError(error)) {
    const status = error.response?.status;
    const detail = error.response?.data?.detail ?? error.response?.data?.message;
    const degraded =
      status === 503 || status === 502 || status === 504 || status === 429 || !error.response;
    if (typeof detail === "string" && detail.trim()) {
      return { message: detail, degraded };
    }
    return {
      message: degraded
        ? "Pronunciation analysis service is temporarily unavailable (503). No result was fabricated — please retry shortly."
        : "Pronunciation analysis is unavailable. Please try again later.",
      degraded,
    };
  }
  if (
    error instanceof Error &&
    error.message &&
    !/request failed|network error|timeout|status code/i.test(error.message)
  ) {
    return { message: error.message, degraded: false };
  }
  return {
    message: "Pronunciation analysis is unavailable. Please try again later.",
    degraded: false,
  };
}

function ReadAloudContent() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("analysisId");
  const queryMode = params.get("mode");
  const queryText = params.get("text");
  const reducedMotion = useReducedMotion();

  const [mode, setMode] = useState<PronunciationMode>(() =>
    queryMode === "read_aloud" || queryText ? "read_aloud" : "free_speech"
  );
  const [accent, setAccent] = useState<PronunciationAccent>("us");
  const [reference, setReference] = useState(() => queryText ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [loadedAnalysis, setAnalysis] = useState<PronunciationAnalysis | null>(
    null
  );
  const [previousReport, setPreviousReport] =
    useState<PronunciationReport | null>(null);
  const analysis = loadedAnalysis?.id === selectedId ? loadedAnalysis : null;
  const [history, setHistory] = useState<PronunciationHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [audioUrl, setAudioUrl] = useState("");
  const [savedAudio, setSavedAudio] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [degraded, setDegraded] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showMicCheck, setShowMicCheck] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  // Tap-to-edit ASR transcript chips state for free_speech correction
  const [editTokens, setEditTokens] = useState<string[]>([]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingWord, setEditingWord] = useState("");

  const busyRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUpload = useRef<{
    audio: File;
    mode: PronunciationMode;
    accent: PronunciationAccent;
    reference: string;
    requestId: string;
  } | null>(null);

  const active =
    analysis?.status === "queued" || analysis?.status === "processing";
  const disabled = busy || deleting || active;
  const referenceReady = mode === "free_speech" || Boolean(reference.trim());

  useEffect(() => {
    if (queryText) {
      setMode("read_aloud");
      setReference(queryText);
    } else if (queryMode === "read_aloud" || queryMode === "free_speech") {
      setMode(queryMode);
    }
  }, [queryMode, queryText]);

  useEffect(() => {
    const abort = new AbortController();
    setLoadingHistory(true);
    void listPronunciation(abort.signal)
      .then((rows) => {
        setHistory(rows);
        setError("");
        setDegraded(false);
      })
      .catch((cause) => {
        if (!abort.signal.aborted) {
          const info = errorMessage(cause);
          setError(info.message);
          setDegraded(info.degraded);
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoadingHistory(false);
      });
    return () => abort.abort();
  }, [historyRevision]);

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
        setDegraded(false);
        if (row.result?.transcript) {
          setEditTokens(row.result.transcript.split(/\s+/).filter(Boolean));
        }
        if (row.status === "queued" || row.status === "processing")
          timer = setTimeout(() => void poll(), 1500);
        else
          void listPronunciation(abort.signal)
            .then(setHistory)
            .catch(() => {});
      } catch (cause) {
        if (!abort.signal.aborted) {
          const info = errorMessage(cause);
          setError(info.message);
          setDegraded(info.degraded);
          const status = isAxiosError(cause) ? cause.response?.status : undefined;
          if (![401, 403, 404, 410].includes(status ?? 0))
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
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setDegraded(false);
    try {
      validateAudioBlob(audio);
      if (!referenceReady)
        throw new Error(
          "Enter the full reading text before submitting audio."
        );
      if (analysis?.result) {
        setPreviousReport(analysis.result);
      }
      const intendedText = mode === "read_aloud" ? reference.trim() : "";
      const pending = pendingUpload.current;
      if (
        !pending ||
        pending.audio !== audio ||
        pending.mode !== mode ||
        pending.accent !== accent ||
        pending.reference !== intendedText
      ) {
        pendingUpload.current = {
          audio,
          mode,
          accent,
          reference: intendedText,
          requestId: crypto.randomUUID(),
        };
      }
      const row = await startPronunciation(
        audio,
        mode,
        intendedText,
        pendingUpload.current!.requestId,
        { accent }
      );
      pendingUpload.current = null;
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setAnalysis(row);
      setHistory((previous) =>
        [row, ...previous.filter((item) => item.id !== row.id)].slice(0, 20)
      );
      router.replace(
        `/speaking/read-aloud?analysisId=${encodeURIComponent(row.id)}`
      );
    } catch (cause) {
      const info = errorMessage(cause);
      setError(info.message);
      setDegraded(info.degraded);
      throw cause;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (!selectedId || deleting) return;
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
      const info = errorMessage(cause);
      setError(info.message);
      setDegraded(info.degraded);
    } finally {
      setDeleting(false);
    }
  }

  function applyEditedChip(idx: number) {
    const nextWord = editingWord.trim();
    const updated = [...editTokens];
    if (nextWord) {
      updated[idx] = nextWord;
    } else {
      updated.splice(idx, 1);
    }
    setEditTokens(updated);
    setEditingIdx(null);
    setEditingWord("");
  }

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/speaking"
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
          <span>Back to Speaking Hub</span>
        </Link>

        <button
          type="button"
          onClick={() => setShowMicCheck((v) => !v)}
          className="duo-btn-secondary inline-flex h-9 items-center px-3.5 text-xs"
        >
          {showMicCheck ? "Hide Mic Check" : "Mic & Device Check"}
        </button>
      </div>

      {showMicCheck && (
        <MicPreflightCheck
          selectedDeviceId={selectedDeviceId}
          onDeviceChange={setSelectedDeviceId}
        />
      )}

      <header className="space-y-2">
        <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-speaking-border)] bg-[var(--skill-speaking-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-speaking)] shadow-[0_2px_0_#DDD6FE]">
          Speaking · Read-Aloud &amp; Phoneme Analysis
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Read-Aloud &amp; Pronunciation Feedback
        </h1>
        <p className="text-sm font-medium text-[#334155]">
          Record or upload English speech to check individual sounds, pace, and
          1.0× / 0.75× model audio across US, UK, or AU accents.
        </p>
        <p className="text-xs font-medium text-[#64748B]">
          Research mode: model findings are suspected, not independently
          validated on new learners. This is not an IELTS band assessment.
        </p>
      </header>

      <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-[#334155]">
        1. Choose mode &amp; accent → 2. Check mic (and pick or paste text if reading) → 3. Record or upload
      </div>

      {error && (
        <div
          role="alert"
          className={`rounded-[14px] border-2 p-4 text-sm font-semibold flex flex-wrap items-center justify-between gap-3 ${
            degraded
              ? "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
              : "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
          }`}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setHistoryRevision((r) => r + 1)}
            className="rounded-[10px] border border-current bg-white px-3 py-1 text-xs font-bold"
          >
            Retry
          </button>
        </div>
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
                mode === "free_speech"
                  ? "duo-choice-active"
                  : "duo-choice text-[#334155]"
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
                mode === "read_aloud"
                  ? "duo-choice-active"
                  : "duo-choice text-[#334155]"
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

        {/* Mức 2 Accent Selector */}
        <fieldset disabled={disabled} className="space-y-2">
          <legend className="text-sm font-extrabold text-[#0F172A]">
            Target pronunciation accent
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {ACCENT_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-center gap-2 px-3.5 py-2.5 text-xs font-bold ${
                  accent === opt.value
                    ? "duo-choice-active"
                    : "duo-choice text-[#334155]"
                }`}
              >
                <input
                  type="radio"
                  name="accent"
                  value={opt.value}
                  checked={accent === opt.value}
                  onChange={() => setAccent(opt.value)}
                  className="h-4 w-4 accent-[#2563EB]"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        {mode === "read_aloud" ? (
          <div className="space-y-2">
            <label
              htmlFor="read-aloud-reference"
              className="block text-sm font-bold text-[#0F172A]"
            >
              Full reading text
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[#64748B]">
                Starter passages:
              </span>
              {STARTER_PASSAGES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setReference(sample.text)}
                  className="inline-flex min-h-8 items-center rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#334155] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {sample.label}
                </button>
              ))}
              {reference.trim().length > 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setReference("")}
                  className="inline-flex min-h-8 items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#64748B] transition-colors hover:border-[#FDA4AF] hover:bg-[#FFF1F2] hover:text-[#B91C1C] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              id="read-aloud-reference"
              value={reference}
              maxLength={6000}
              rows={5}
              disabled={disabled}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Paste any English passage you want to read aloud."
              className="duo-input block w-full px-4 py-3 text-sm font-normal text-[#0F172A] placeholder:text-[#64748B] disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
            />
          </div>
        ) : (
          <p className="text-sm font-normal text-[#64748B]">
            Speech recognition supplies an inferred transcript. Without intended
            text, the system cannot know which whole words or sentences you
            meant to say but left out.
          </p>
        )}

        <p className="text-xs font-medium text-[#64748B]">
          16kHz mono WAV, WebM or MP3 · 0.25–180 seconds · up to 25 MiB and 600
          English words. Audio and analysis are private to your account, expire
          after 24 hours and can be deleted sooner.
        </p>

        {mode === "read_aloud" && !referenceReady && (
          <div
            role="status"
            className="rounded-[12px] border-2 border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-bold text-[#92400E]"
          >
            Enter or choose a reading passage above to unlock recording and analysis.
          </div>
        )}

        <AudioRecorderBar
          onSendAudio={submit}
          deviceId={selectedDeviceId || undefined}
          disabled={disabled || !referenceReady}
          submitLabel="Analyze Recording"
          disabledStatusText={!referenceReady ? "Add text first" : undefined}
        />

        <div className="flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
          <span className="h-px flex-1 bg-[#E2E8F0]" aria-hidden="true" />
          <span>OR upload a recorded file</span>
          <span className="h-px flex-1 bg-[#E2E8F0]" aria-hidden="true" />
        </div>

        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (file) void submit(file).catch(() => {});
          }}
        >
          <label className="block w-full min-w-0 sm:flex-1 space-y-2 text-sm font-bold text-[#0F172A]">
            Or upload your audio
            <input
              ref={fileInputRef}
              type="file"
              accept=".wav,.webm,.mp3,.ogg,.m4a,audio/*"
              disabled={disabled}
              className="duo-input block w-full px-3 py-2 text-sm font-normal text-[#334155] file:mr-3 file:rounded-[10px] file:border-2 file:border-[#93C5FD] file:bg-[#EFF6FF] file:px-3 file:py-1 file:text-xs file:font-bold file:text-[#1D4ED8]"
              onChange={(event) => {
                const picked = event.currentTarget.files?.[0] ?? null;
                if (picked) {
                  try {
                    validateAudioBlob(picked);
                    setError("");
                    setFile(picked);
                  } catch (err) {
                    setError(errorMessage(err).message);
                    setFile(null);
                  }
                } else {
                  setFile(null);
                }
              }}
            />
          </label>
          <button
            type="submit"
            disabled={disabled || !file || !referenceReady}
            className="duo-btn-primary h-10 w-full sm:w-auto shrink-0 px-5 text-sm disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            {busy ? "Uploading…" : "Analyze my recording"}
          </button>
        </form>
        {file && (
          <p className="text-sm font-medium text-[#64748B]">
            Selected recording: {file.name} (
            {(file.size / 1024).toFixed(0)} KB)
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
                  ? `${
                      analysis.status === "queued"
                        ? "Queued"
                        : "Processing your recording"
                    } — you can return to this page later.`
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
                Expires{" "}
                {new Date(analysis.expiresAt).toLocaleString("en-US")}.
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

      {/* Tap-to-edit ASR transcript chips before re-evaluating */}
      {analysis?.result?.mode === "free_speech" && savedAudio && (
        <section className="duo-card space-y-3 p-5 sm:p-6">
          <p className="text-sm text-[#334155]">
            If speech recognition heard the wrong words (common with accented
            speech), tap any word chip below to fix it before reanalyzing the
            same recording.
          </p>
          {editTokens.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Tap-to-edit transcript chips">
              {editTokens.map((tok, idx) =>
                editingIdx === idx ? (
                  <input
                    key={`edit-${idx}`}
                    autoFocus
                    value={editingWord}
                    onChange={(e) => setEditingWord(e.target.value)}
                    onBlur={() => applyEditedChip(idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        applyEditedChip(idx);
                      } else if (e.key === "Escape") {
                        setEditingIdx(null);
                      }
                    }}
                    className="h-7 w-28 rounded-lg border-2 border-[#2563EB] bg-white px-2 text-xs font-bold text-[#0F172A]"
                  />
                ) : (
                  <button
                    key={`chip-${idx}-${tok}`}
                    type="button"
                    onClick={() => {
                      setEditingIdx(idx);
                      setEditingWord(tok);
                    }}
                    title="Tap to edit word"
                    className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-xs font-bold text-[#1E293B] hover:border-[#2563EB] hover:bg-[#EFF6FF]"
                  >
                    {tok}
                  </button>
                )
              )}
            </div>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const corrected =
                editTokens.length > 0
                  ? editTokens.join(" ")
                  : analysis.result!.transcript;
              setMode("read_aloud");
              setReference(corrected);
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
          previousReport={previousReport}
          onRetryWord={(word) => {
            setMode("read_aloud");
            setReference(word);
            setFile(null);
            pendingUpload.current = null;
            if (fileInputRef.current) fileInputRef.current.value = "";
            window.scrollTo({
              top: 0,
              behavior: reducedMotion ? "instant" : "smooth",
            });
          }}
        />
      )}

      <section
        aria-label="Recent private analyses"
        className="duo-card space-y-3 p-5 sm:p-6"
      >
        <h2 className="text-base font-extrabold text-[#0F172A]">
          Recent analyses
        </h2>
        {loadingHistory ? (
          <p role="status" className="text-sm font-medium text-[#64748B]">
            Loading recent analyses…
          </p>
        ) : history.length === 0 ? (
          <p className="text-sm font-medium text-[#64748B]">
            Your analyses will appear here for 24 hours.
          </p>
        ) : (
          <ul className="space-y-2">
            {history.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/speaking/read-aloud?analysisId=${encodeURIComponent(
                    item.id
                  )}`}
                  onClick={() => {
                    setAnalysis(null);
                    setError("");
                  }}
                  className="duo-chip inline-flex items-center px-3.5 py-2 text-sm font-bold text-[#1D4ED8] tabular-nums"
                >
                  {new Date(item.createdAt).toLocaleString("en-US")} ·{" "}
                  {item.mode === "read_aloud" ? "Reading text" : "Own speech"}
                  {item.accent ? ` (${item.accent.toUpperCase()})` : ""} ·{" "}
                  {formatStatus(item.status)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </motion.div>
  );
}

export default function ReadAloudPage() {
  return (
    <Suspense
      fallback={
        <p
          role="status"
          className="mx-auto max-w-5xl px-4 py-8 text-sm text-[#64748B]"
        >
          Loading pronunciation analysis…
        </p>
      }
    >
      <ReadAloudContent />
    </Suspense>
  );
}
