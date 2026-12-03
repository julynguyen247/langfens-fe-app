"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PronunciationIssue, PronunciationReport } from "@/services/pronunciation";

const labels: Record<PronunciationIssue["kind"], string> = {
  phone_substitution: "Possible sound substitution", phone_omission: "Possible missing sound",
  phone_insertion: "Possible extra sound", word_substitution: "ASR word differs from reading text",
  word_omission: "Word not found by ASR", word_insertion: "Extra word in ASR transcript",
};
const reasonLabels: Record<string, string> = {
  not_in_asr: "Not found by ASR; omission is not confirmed", asr_reference_mismatch: "Audio and reading text could not be aligned reliably",
  asr_segment_too_long: "ASR segment exceeded the acoustic window", asr_uncertain: "Speech recognition was uncertain",
  unsupported_reference_word: "A reference word has no supported pronunciation", reference_variant_or_g2p: "Reference pronunciation needs review",
  alignment_or_inference_failed: "Acoustic alignment or inference failed", not_analyzed: "Not analyzed",
};
const time = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;

export function PronunciationReportView({ report, audioUrl }: { report: PronunciationReport; audioUrl: string }) {
  const player = useRef<HTMLAudioElement>(null);
  const stopAt = useRef<number | null>(null);
  const [selectedWord, setSelectedWord] = useState<number | null>(null);
  const [playError, setPlayError] = useState("");
  const [showAll, setShowAll] = useState(true);
  const characters = Array.from(report.reference);
  const flagged = new Set(report.issues.flatMap(issue => issue.word_index === null ? [] : [issue.word_index]));
  const selected = selectedWord === null ? null : report.words.find(word => word.index === selectedWord);
  const visibleIssues = showAll ? report.issues : report.issues.filter(issue => issue.word_index === selectedWord);
  let cursor = 0;

  async function listen(start: number | null, end: number | null) {
    if (!player.current || start === null || end === null || end <= start || !audioUrl) return;
    setPlayError("");
    player.current.currentTime = start;
    stopAt.current = end;
    try { await player.current.play(); }
    catch { setPlayError("Playback could not start. Use the recording controls to listen."); }
  }

  return (
    <section className="space-y-5" aria-label="Whole-recording pronunciation report">
      <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-3">
        <h2 className="text-2xl font-bold">Your recording analysis</h2>
        <p role="note" className="text-sm text-[var(--text-muted)]">Research analysis: findings are suspected, not confirmed diagnoses. Accuracy on new learners has not yet been independently validated. No IELTS band is calculated.</p>
        <p className="text-sm">Processed {report.coverage.segments_analyzed}/{report.coverage.segments} speech segments. Assessed {report.coverage.words_analyzed}/{report.coverage.words} words, {report.coverage.phones_analyzed}/{report.coverage.phones} reference sounds and {report.coverage.gaps_analyzed}/{report.coverage.gaps} sound boundaries.</p>
        {report.status !== "completed" && <p role="status" className="text-sm font-semibold">Some parts could not be assessed. Unassessed does not mean correct.</p>}
        {audioUrl ? <audio ref={player} src={audioUrl} controls aria-label="Your analyzed recording" className="w-full" onPlay={() => setPlayError("")} onTimeUpdate={() => {
          if (player.current && stopAt.current !== null && player.current.currentTime >= stopAt.current) {
            player.current.pause(); stopAt.current = null;
          }
        }} onSeeking={() => { if (player.current && stopAt.current !== null && player.current.currentTime > stopAt.current) stopAt.current = null; }} />
          : <p className="text-sm text-[var(--text-muted)]">Recording playback is unavailable. The analysis below remains readable.</p>}
        {playError && <p role="alert" className="text-sm text-red-700">{playError}</p>}
      </div>

      <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-3" aria-label="Full text with word-level findings">
        <h2 className="text-xl font-semibold">{report.reference_source === "user_text" ? "Your reading text" : "What speech recognition heard"}</h2>
        <p className="text-sm text-[var(--text-muted)]">Select any word to inspect its sounds. Blue underlines indicate findings; dashed borders indicate incomplete analysis. An unflagged word is not guaranteed correct.</p>
        <p className="whitespace-pre-wrap text-lg leading-loose">
          {report.words.map(word => {
            const before = characters.slice(cursor, word.char_start).join(""); cursor = word.char_end;
            return <span key={word.index}>{before}<button type="button" aria-pressed={selectedWord === word.index}
              aria-label={`${word.text}: ${flagged.has(word.index) ? "possible issue" : word.status === "analyzed" ? "no flag" : "not fully assessed"}`}
              onClick={() => { setSelectedWord(word.index); setShowAll(false); }}
              className={`rounded px-0.5 ${flagged.has(word.index) ? "text-blue-800 underline decoration-2 underline-offset-4" : "text-[var(--foreground)]"} ${word.status !== "analyzed" ? "border border-dashed border-slate-400" : ""} ${selectedWord === word.index ? "bg-blue-100" : ""}`}>
              {word.text}
            </button></span>;
          })}{characters.slice(cursor).join("")}
        </p>
        {selected && <div className="space-y-2 rounded-xl border-[2px] border-[var(--border)] bg-slate-50 p-4">
          <h3 className="font-semibold">Word {selected.index + 1}: {selected.text}</h3>
          {selected.reason && <p className="text-sm">{reasonLabels[selected.reason] ?? selected.reason}</p>}
          <p className="text-sm">Expected sounds: {selected.phones.map(p => `/${p.ipa}/`).join(" · ") || "Unavailable"}</p>
          <p className="text-sm">{selected.phones.map(p => `${p.ipa}: ${p.status !== "analyzed" ? "uncertain" : p.call === "C" ? "no flag" : p.call === "S" ? "possible substitution" : "possible omission"}`).join("; ")}</p>
          <Button variant="outline" size="sm" disabled={!audioUrl || selected.start === null} onClick={() => void listen(selected.start === null ? null : Math.max(0, selected.start - .15), selected.end === null ? null : Math.min(report.duration, selected.end + .15))}>Listen to this word in context</Button>
        </div>}
      </section>

      <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-4" aria-label="Findings and practice advice">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Findings and how to practise</h2>
          <Button variant="outline" size="sm" onClick={() => { setShowAll(true); setSelectedWord(null); }}>Show all findings ({report.issues.length})</Button>
        </div>
        {visibleIssues.length === 0 && <p className="text-sm">{report.issues.length === 0 ? "No findings were returned in assessed regions. Check the coverage above; this is not proof the whole recording is correct." : "No finding for this word. Its sounds may still be uncertain or unassessed."}</p>}
        {visibleIssues.map(issue => <article key={issue.id} className="rounded-xl border-[2px] border-[var(--border)] p-4 space-y-2">
          <h3 className="font-semibold">{labels[issue.kind]}{issue.expected_phone && ` /${issue.expected_phone}/`}{issue.word && ` in “${issue.word}”`}</h3>
          <p className="text-sm text-[var(--text-muted)]">{issue.source === "ens3" ? "Acoustic model candidate; not a confirmed error." : "ASR text difference, not proof of a missing word or a pronunciation error."}{issue.heard_text && ` ASR heard: “${issue.heard_text}”.`}</p>
          <p className="text-sm">{issue.advice}</p>
          <Button variant="outline" size="sm" disabled={!audioUrl || issue.start === null || issue.end === null} onClick={() => void listen(issue.start, issue.end)}>Listen to this region{issue.start !== null && issue.end !== null ? ` (${time(issue.start)}–${time(issue.end)})` : ""}</Button>
        </article>)}
      </section>

      {(report.segments.some(segment => segment.reason) || report.untranscribed_regions.length > 0) && <section aria-label="Unassessed regions" className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-2">
        <h2 className="text-xl font-semibold">Regions needing another recording or review</h2>
        {report.segments.filter(s => s.reason).map(s => <p key={s.index} className="text-sm">{time(s.start)}–{time(s.end)}: {reasonLabels[s.reason!] ?? s.reason}</p>)}
        {report.untranscribed_regions.map((region, index) => <p key={`untranscribed-${index}`} className="text-sm">{time(region.start)}–{time(region.end)}: No ASR text. This may be silence or speech the recognizer missed; it was not judged correct.</p>)}
      </section>}
      <details className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 text-sm">
        <summary className="cursor-pointer font-semibold">Transcript, evidence and limitations</summary>
        <p className="mt-3 whitespace-pre-wrap">ASR transcript: {report.transcript}</p>
        <ul className="mt-3 list-disc pl-5">{report.limitations.map(line => <li key={line}>{line}</li>)}</ul>
        <dl className="mt-3 space-y-1 break-all text-xs">
          <dt>Audio SHA-256</dt><dd>{report.audio_sha256}</dd><dt>Reference SHA-256</dt><dd>{report.reference_sha256}</dd>
          {Object.entries(report.versions).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}
        </dl>
      </details>
    </section>
  );
}
