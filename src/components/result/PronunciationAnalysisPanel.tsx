"use client";

import { isAxiosError } from "axios";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { deletePronunciation, getPronunciation, getPronunciationAudio, type PronunciationAnalysis, type PronunciationStatus } from "@/services/pronunciation";
import { PronunciationReportView } from "./PronunciationReportView";

const statusLabels: Record<PronunciationStatus, string> = {
  queued: "Queued",
  processing: "Processing",
  completed: "Completed",
  partial: "Partial",
  failed: "Failed",
};

export function PronunciationAnalysisPanel({ analysisId, onDeleted }: { analysisId: string; onDeleted?: () => void }) {
  const [loaded, setLoaded] = useState<PronunciationAnalysis | null>(null);
  const [recording, setRecording] = useState<{ id: string; url: string } | null>(null);
  const [error, setError] = useState("");
  const [audioError, setAudioError] = useState("");
  const [retry, setRetry] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [deletedId, setDeletedId] = useState<string | null>(null);
  const lifetime = useRef(0);
  useEffect(() => { lifetime.current += 1; return () => { lifetime.current += 1; }; }, [analysisId]);
  const analysis = loaded?.id === analysisId ? loaded : null;
  const deleted = deletedId === analysisId;
  const audioUrl = recording?.id === analysisId ? recording.url : "";
  const active = analysis?.status === "queued" || analysis?.status === "processing";

  useEffect(() => {
    setError("");
    if (deleted || analysisId === "unavailable") return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const row = await getPronunciation(analysisId, abort.signal);
        if (abort.signal.aborted) return;
        if (row.id !== analysisId) throw new Error("Mismatched analysis.");
        setLoaded(row); setError("");
        if (row.status === "queued" || row.status === "processing") timer = setTimeout(() => void poll(), 1500);
      } catch (cause) {
        if (abort.signal.aborted) return;
        const status = isAxiosError(cause) ? cause.response?.status : undefined;
        if ([401, 403, 404, 410].includes(status ?? 0)) {
          setLoaded(null);
          setError("This recording analysis is unavailable, expired or not accessible to your account.");
        } else {
          setError("Could not refresh pronunciation feedback. Retrying; no successful result has been assumed.");
          timer = setTimeout(() => void poll(), 2500);
        }
      }
    }
    void poll();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [analysisId, retry, deleted]);

  useEffect(() => {
    setRecording(null); setAudioError("");
    if (deleted || analysisId === "unavailable") return;
    const abort = new AbortController();
    let url = "";
    void getPronunciationAudio(analysisId, abort.signal).then(audio => {
      if (abort.signal.aborted) return;
      url = URL.createObjectURL(audio);
      setRecording({ id: analysisId, url });
    }).catch(() => {
      if (!abort.signal.aborted) setAudioError("Recording playback is unavailable. You can still read any returned findings.");
    });
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [analysisId, retry, deleted]);

  async function remove() {
    const version = lifetime.current;
    setDeleting(true);
    try {
      await deletePronunciation(analysisId);
      if (version !== lifetime.current) return;
      setDeletedId(analysisId); setLoaded(null);
      onDeleted?.();
    } catch {
      if (version === lifetime.current) setError("Could not delete this recording. Please try again.");
    } finally { if (version === lifetime.current) setDeleting(false); }
  }

  if (deleted) return <p role="status">The private recording and pronunciation analysis have been deleted.</p>;
  if (analysisId === "unavailable") return <p role="status">Pronunciation analysis was unavailable for this submission. No sound-level diagnosis was produced.</p>;

  return (
    <section aria-label="Pronunciation feedback on this recording" className="space-y-4">
      <div className="duo-card p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#0F172A]">Pronunciation feedback</h2>
        <p role="status">{!analysis ? error ? "Pronunciation feedback is currently unavailable." : "Loading your recording analysis…" : active
          ? analysis.status === "queued" ? "Your recording is queued for pronunciation analysis." : "Analyzing the words and sounds in your recording…"
          : `Pronunciation processing finished: ${statusLabels[analysis.status] ?? "Completed"}. This is not a guarantee of correct pronunciation.`}</p>
        {analysis?.error && <p role="alert" className="text-sm text-red-700">{analysis.error}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {audioError && <p role="alert" className="text-sm text-red-700">{audioError}</p>}
        {analysis && <p className="text-xs text-[var(--text-muted)]">Private audio and findings expire {new Date(analysis.expiresAt).toLocaleString("en-US")}. You can delete them here sooner.</p>}
        <div className="flex flex-wrap gap-3">
          {(error || audioError) && <Button variant="outline" size="sm" disabled={deleting} onClick={() => setRetry(value => value + 1)}>Retry loading feedback</Button>}
          <Button variant="destructive" size="sm" disabled={deleting} onClick={() => void remove()}>{deleting ? "Deleting…" : active ? "Cancel and delete pronunciation analysis" : "Delete private audio and pronunciation analysis"}</Button>
        </div>
      </div>
      {analysis?.result && <PronunciationReportView key={analysis.id} report={analysis.result} audioUrl={audioUrl} />}
      {analysis && !active && !analysis.result && !analysis.error && <p role="alert" className="text-sm text-red-700">No pronunciation report was returned for this recording. No successful diagnosis has been assumed.</p>}
    </section>
  );
}
