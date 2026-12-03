"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { deletePronunciation, getPronunciation, getPronunciationAudio, listPronunciation, startPronunciation,
  type PronunciationAnalysis, type PronunciationHistoryItem, type PronunciationMode } from "@/services/pronunciation";
import AudioRecorderBar from "../roleplay/AudioRecorderBar";
import { PronunciationReportView } from "@/components/result/PronunciationReportView";

function errorMessage(error: unknown) {
  const detail = isAxiosError(error) ? error.response?.data?.detail ?? error.response?.data?.message : undefined;
  return typeof detail === "string" ? detail : error instanceof Error ? error.message : "Pronunciation analysis is unavailable. Please try later.";
}

function ReadAloudContent() {
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("analysisId");
  const reducedMotion = useReducedMotion();
  const [mode, setMode] = useState<PronunciationMode>("free_speech");
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loadedAnalysis, setAnalysis] = useState<PronunciationAnalysis | null>(null);
  const analysis = loadedAnalysis?.id === selectedId ? loadedAnalysis : null;
  const [history, setHistory] = useState<PronunciationHistoryItem[]>([]);
  const [audioUrl, setAudioUrl] = useState("");
  const [savedAudio, setSavedAudio] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [audioError, setAudioError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const pendingUpload = useRef<{ audio: File; mode: PronunciationMode; reference: string; requestId: string } | null>(null);
  const active = analysis?.status === "queued" || analysis?.status === "processing";
  const disabled = busy || deleting || active;
  const referenceReady = mode === "free_speech" || Boolean(reference.trim());

  useEffect(() => {
    const abort = new AbortController();
    void listPronunciation(abort.signal).then(setHistory).catch(cause => {
      if (!abort.signal.aborted) setError(errorMessage(cause));
    });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    if (!selectedId) { setAnalysis(null); return; }
    const abort = new AbortController();
    setAnalysis(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const row = await getPronunciation(selectedId!, abort.signal);
        if (abort.signal.aborted) return;
        setAnalysis(row);
        setError("");
        if (row.status === "queued" || row.status === "processing") timer = setTimeout(() => void poll(), 1500);
        else void listPronunciation(abort.signal).then(setHistory).catch(() => {});
      } catch (cause) {
        if (!abort.signal.aborted) {
          setError(errorMessage(cause));
          const status = isAxiosError(cause) ? cause.response?.status : undefined;
          if (![401, 403, 404].includes(status ?? 0)) timer = setTimeout(() => void poll(), 2500);
        }
      }
    }
    void poll();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [selectedId]);

  useEffect(() => {
    setAudioUrl(""); setSavedAudio(null); setAudioError("");
    if (!selectedId) return;
    const abort = new AbortController();
    let url = "";
    void getPronunciationAudio(selectedId, abort.signal).then(audio => {
      if (abort.signal.aborted) return;
      url = URL.createObjectURL(audio); setAudioUrl(url); setSavedAudio(audio);
    }).catch(() => {
      if (!abort.signal.aborted) setAudioError("Recording playback is unavailable or expired.");
    });
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [selectedId]);

  async function submit(audio: File) {
    setBusy(true); setError("");
    try {
      if (!referenceReady) throw new Error("Enter the full reading text before submitting audio.");
      const intendedText = mode === "read_aloud" ? reference.trim() : "";
      const pending = pendingUpload.current;
      if (!pending || pending.audio !== audio || pending.mode !== mode || pending.reference !== intendedText)
        pendingUpload.current = { audio, mode, reference: intendedText, requestId: crypto.randomUUID() };
      const row = await startPronunciation(audio, mode, intendedText, pendingUpload.current!.requestId);
      pendingUpload.current = null;
      setAnalysis(row);
      setHistory(previous => [row, ...previous.filter(item => item.id !== row.id)].slice(0, 20));
      router.replace(`/speaking/read-aloud?analysisId=${encodeURIComponent(row.id)}`);
    } catch (cause) {
      setError(errorMessage(cause)); throw cause;
    } finally { setBusy(false); }
  }

  async function remove() {
    if (!selectedId) return;
    setDeleting(true); setError("");
    try {
      await deletePronunciation(selectedId);
      setHistory(previous => previous.filter(item => item.id !== selectedId));
      setAnalysis(null);
      router.replace("/speaking/read-aloud");
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setDeleting(false); }
  }

  return (
    <motion.main initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <Link href="/speaking/roleplay" className="text-sm font-semibold text-blue-700 underline">Back to speaking practice</Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold" style={{ fontFamily: "var(--font-heading)" }}>Feedback on your whole recording</h1>
        <p className="text-[var(--text-body)]">Upload or record your own English speech. Inspect findings throughout the recording, the expected sounds, practice advice and the relevant audio regions.</p>
        <p className="text-sm text-[var(--text-muted)]">Research mode: model findings are not yet independently validated on new learners. This is not an IELTS band assessment.</p>
      </header>
      {error && <p role="alert" className="rounded-xl border-[2px] border-red-300 bg-red-50 p-4 text-red-800">{error}</p>}
      <section aria-label="Submit your recording" className="space-y-4 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6">
        <fieldset disabled={disabled} className="space-y-2">
          <legend className="font-semibold">What are you recording?</legend>
          <label className="flex gap-2"><input type="radio" name="mode" value="free_speech" checked={mode === "free_speech"} onChange={() => setMode("free_speech")} />My own speech, without a reading text</label>
          <label className="flex gap-2"><input type="radio" name="mode" value="read_aloud" checked={mode === "read_aloud"} onChange={() => setMode("read_aloud")} />I am reading a text</label>
        </fieldset>
        {mode === "read_aloud" ? <label className="block space-y-2 font-semibold">Full reading text
          <textarea value={reference} maxLength={6000} rows={5} disabled={disabled} onChange={event => setReference(event.target.value)}
            placeholder="Paste the complete English text you intend to read. It does not need to be a sample in our dataset."
            className="block w-full rounded-xl border-[2px] border-[var(--border)] p-3 font-normal" />
        </label> : <p className="text-sm text-[var(--text-muted)]">Speech recognition supplies an inferred transcript. Without intended text, the system cannot know which whole words or sentences you meant to say but left out.</p>}
        <p className="text-sm">WAV, WebM or MP3 · 0.25–180 seconds · up to 25 MiB and 600 English words. Audio and analysis are private to your account, expire after 24 hours and can be deleted sooner.</p>
        <AudioRecorderBar onTranscript={() => {}} onSendAudio={submit} disabled={disabled || !referenceReady} />
        <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); if (file) void submit(file).catch(() => {}); }}>
          <label className="block flex-1 space-y-2 font-semibold">Or upload your audio
            <input type="file" accept=".wav,.webm,.mp3,.ogg,.m4a,audio/*" disabled={disabled} className="block w-full text-sm font-normal"
              onChange={event => setFile(event.currentTarget.files?.[0] ?? null)} />
          </label>
          <Button type="submit" disabled={disabled || !file || !referenceReady}>{busy ? "Uploading…" : "Analyze my recording"}</Button>
        </form>
        {file && <p className="text-sm text-[var(--text-muted)]">Selected recording: {file.name}</p>}
      </section>

      {selectedId && <section aria-label="Analysis status" className="flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6">
        <div className="space-y-1"><h2 className="text-xl font-semibold">Current analysis</h2>
          <p role="status">{analysis ? active ? `${analysis.status === "queued" ? "Queued" : "Processing your recording"} — you can return to this page later.` : `Processing finished: ${analysis.status}.` : "Loading analysis…"}</p>
          {analysis?.error && <p role="alert" className="text-sm text-red-700">{analysis.error}</p>}
          {analysis && <p className="text-xs text-[var(--text-muted)]">Expires {new Date(analysis.expiresAt).toLocaleString()}. Completed means processing finished, not that pronunciation is correct.</p>}
        </div>
        <Button variant="destructive" disabled={deleting || busy} onClick={() => void remove()}>{deleting ? "Deleting…" : active ? "Cancel and delete recording" : "Delete recording and analysis"}</Button>
      </section>}
      {audioError && <p role="alert" className="text-sm text-red-700">{audioError}</p>}
      {analysis?.result?.mode === "free_speech" && savedAudio && <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-2">
        <p className="text-sm">If speech recognition heard the wrong words, review and correct its transcript before reanalyzing the same recording. The edited text becomes your intended reading text, not verified audio evidence.</p>
        <Button variant="outline" disabled={disabled} onClick={() => {
          setMode("read_aloud"); setReference(analysis.result!.transcript);
          setFile(new File([savedAudio], "previous-recording.wav", { type: "audio/wav" }));
          window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
        }}>Review transcript and reanalyze this recording</Button>
      </section>}
      {analysis?.result && <PronunciationReportView key={analysis.id} report={analysis.result} audioUrl={audioUrl} />}
      <section aria-label="Recent private analyses" className="space-y-3 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6">
        <h2 className="text-xl font-semibold">Recent analyses</h2>
        {history.length === 0 && <p className="text-sm text-[var(--text-muted)]">Your analyses will appear here for 24 hours.</p>}
        <ul className="space-y-2">{history.map(item => <li key={item.id}>
          <Link href={`/speaking/read-aloud?analysisId=${encodeURIComponent(item.id)}`} onClick={() => { setAnalysis(null); setError(""); }} className="text-sm font-semibold text-blue-700 underline">
            {new Date(item.createdAt).toLocaleString()} · {item.mode === "read_aloud" ? "Reading text" : "Own speech"} · {item.status}
          </Link>
        </li>)}</ul>
      </section>
    </motion.main>
  );
}

export default function ReadAloudPage() {
  return <Suspense fallback={<p role="status">Loading pronunciation analysis…</p>}><ReadAloudContent /></Suspense>;
}
