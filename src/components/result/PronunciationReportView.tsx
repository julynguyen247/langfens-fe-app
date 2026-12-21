"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { speakPronunciationModel } from "@/lib/speech";
import type {
  PronunciationAccent,
  PronunciationIssue,
  PronunciationReport,
} from "@/services/pronunciation";

const labels: Record<PronunciationIssue["kind"], string> = {
  phone_substitution: "Possible sound substitution",
  phone_omission: "Possible missing sound",
  phone_insertion: "Possible extra sound",
  word_substitution: "ASR word differs from reading text",
  word_omission: "Word not found by ASR",
  word_insertion: "Extra word in ASR transcript",
};

const reasonLabels: Record<string, string> = {
  not_in_asr: "Not found by ASR; omission is not confirmed",
  asr_reference_mismatch: "Audio and reading text could not be aligned reliably",
  asr_segment_too_long: "ASR segment exceeded the acoustic window",
  asr_uncertain: "Speech recognition was uncertain",
  unsupported_reference_word: "A reference word has no supported pronunciation",
  reference_variant_or_g2p: "Reference pronunciation needs review",
  alignment_or_inference_failed: "Acoustic alignment or inference failed",
  not_analyzed: "Not analyzed",
};

const VN_EN_TIPS: Record<string, { pair: string; tip: string }> = {
  θ: {
    pair: "think /θɪŋk/ vs sink /sɪŋk/",
    tip: "Place the tongue tip gently between upper and lower front teeth and blow air without voice (avoid /t/ or /s/).",
  },
  ð: {
    pair: "this /ðɪs/ vs dis /dɪs/",
    tip: "Lightly place the tongue tip between front teeth and vibrate the vocal cords (avoid hard /d/ or /z/).",
  },
  ʃ: {
    pair: "ship /ʃɪp/ vs sip /sɪp/",
    tip: "Round the lips slightly and pull the tongue blade back toward the palate (wider airflow than Vietnamese 's').",
  },
  tʃ: {
    pair: "cheap /tʃiːp/ vs sheep /ʃiːp/",
    tip: "Start with a crisp tongue-tip stop before releasing into /ʃ/ with rounded lips.",
  },
  dʒ: {
    pair: "job /dʒɒb/ vs yob /jɒb/",
    tip: "Combine a voiced stop /d/ with voiced /ʒ/, keeping vocal cords vibrating.",
  },
  ɹ: {
    pair: "right /ɹaɪt/ vs light /laɪt/",
    tip: "Curl or bunch the tongue tip slightly back without touching the alveolar ridge.",
  },
  r: {
    pair: "right /raɪt/ vs light /laɪt/",
    tip: "Curl or bunch the tongue tip slightly back without touching the tooth ridge (do not tap or trill).",
  },
  l: {
    pair: "light /laɪt/ vs night /naɪt/",
    tip: "Press the tongue tip firmly behind the upper front teeth and let air flow around the sides, especially in final /-l/.",
  },
  z: {
    pair: "zoo /zuː/ vs sue /suː/",
    tip: "Keep the tongue in /s/ position and add continuous vocal cord vibration, especially on plural /-z/ endings.",
  },
  s: {
    pair: "bus /bʌs/ vs but /bʌt/",
    tip: "Keep final /-s/ audible for a full beat rather than dropping word-final consonants.",
  },
  v: {
    pair: "vine /vaɪn/ vs wine /waɪn/",
    tip: "Touch the upper teeth lightly to the lower lip and vibrate; avoid rounding both lips like /w/.",
  },
  iː: {
    pair: "sheep /ʃiːp/ vs ship /ʃɪp/",
    tip: "Spread the lips and hold the vowel noticeably longer and tenser than /ɪ/.",
  },
  ɪ: {
    pair: "ship /ʃɪp/ vs sheep /ʃiːp/",
    tip: "Relax the tongue slightly lower and shorter than Vietnamese 'i'.",
  },
  æ: {
    pair: "bad /bæd/ vs bed /bed/",
    tip: "Drop the jaw lower and keep the tongue front and flat.",
  },
  ŋ: {
    pair: "sing /sɪŋ/ vs sin /sɪn/",
    tip: "Raise the back of the tongue to the soft palate without releasing a hard /g/.",
  },
};

const time = (seconds: number) =>
  `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;

const pct = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value)
    ? `${Math.round(value * 100)}%`
    : null;

function describeBetween(between?: [string | null, string | null] | null) {
  if (!between) return null;
  const [left, right] = between;
  if (left && right) return `between /${left}/ and /${right}/`;
  if (right) return `before /${right}/`;
  if (left) return `after /${left}/`;
  return null;
}

function getArticulatoryTip(phone: string | null | undefined) {
  if (!phone) return null;
  const clean = phone.replace(/[/[\]]/g, "").trim();
  return VN_EN_TIPS[clean] ?? VN_EN_TIPS[clean[0] ?? ""] ?? null;
}

function isVerifiedHeardPhone(
  report: PronunciationReport,
  heardPhone: string | null | undefined
): heardPhone is string {
  return (
    Boolean(heardPhone) &&
    report.validation_status !== "not_human_validated"
  );
}

function issueDetails(issue: PronunciationIssue, report: PronunciationReport) {
  const signalPct = pct(issue.signal);
  const psPct = pct(issue.p_s);
  const poPct = pct(issue.p_o);
  const sigClause = signalPct
    ? ` (${signalPct} error signal${psPct && poPct ? ` · S ${psPct} / O ${poPct}` : ""})`
    : "";
  const verifiedHeard = isVerifiedHeardPhone(report, issue.heard_phone)
    ? issue.heard_phone
    : null;

  if (issue.kind === "phone_substitution") {
    return {
      badge: "Substitution (S)",
      badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
      expected: issue.expected_phone ? `/${issue.expected_phone}/` : null,
      observed: verifiedHeard
        ? `/${verifiedHeard}/ (verified candidate)`
        : "Diverged from target sound",
      reason: verifiedHeard
        ? `Audio analysis flagged /${issue.expected_phone}/ in “${issue.word}” as a suspected substitution${sigClause} — closest verified sound: /${verifiedHeard}/.`
        : `Audio analysis flagged /${issue.expected_phone}/ in “${issue.word}” as a suspected substitution${sigClause} — the spoken sound diverged from the canonical target (acoustic model candidate; not a confirmed error).`,
    };
  }
  if (issue.kind === "phone_omission") {
    return {
      badge: "Omission (O)",
      badgeClass: "border-red-300 bg-red-50 text-red-800",
      expected: issue.expected_phone ? `/${issue.expected_phone}/` : null,
      observed: "Dropped or too weak to detect",
      reason: `Audio analysis flagged /${issue.expected_phone}/ in “${issue.word}” as a suspected omission${sigClause} — the expected sound appears missing or weakened in the acoustic alignment (acoustic model candidate; not a confirmed error).`,
    };
  }
  if (issue.kind === "phone_insertion") {
    const boundary = describeBetween(issue.between);
    return {
      badge: "Insertion (I)",
      badgeClass: "border-violet-300 bg-violet-50 text-violet-800",
      expected: boundary
        ? `No extra sound ${boundary}`
        : "No extra sound between target phones",
      observed: "Extra sound detected",
      reason: `Audio analysis detected a suspected extra sound${boundary ? ` ${boundary}` : ""} in “${issue.word}”${signalPct ? ` (${signalPct} insertion signal)` : ""} (acoustic model candidate; not a confirmed error).`,
    };
  }
  return {
    badge: "ASR Alignment",
    badgeClass: "border-slate-300 bg-slate-100 text-slate-700",
    expected: issue.word ? `“${issue.word}”` : null,
    observed: issue.heard_text
      ? `ASR heard “${issue.heard_text}”`
      : "Not found in ASR transcript",
    reason: `ASR text difference, not proof of a missing word or a pronunciation error.${
      issue.heard_text ? ` ASR heard: “${issue.heard_text}”.` : ""
    }`,
  };
}

export function PronunciationReportView({
  report,
  audioUrl,
  previousReport,
  onRetryWord,
}: {
  report: PronunciationReport;
  audioUrl: string;
  previousReport?: PronunciationReport | null;
  onRetryWord?: (word: string) => void;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const stopAt = useRef<number | null>(null);
  const [selectedWord, setSelectedWord] = useState<number | null>(null);
  const [playError, setPlayError] = useState("");
  const [ttsFallback, setTtsFallback] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(true);

  const accent: PronunciationAccent = report.accent ?? "us";
  const characters = Array.from(report.reference);
  const flagged = new Set(
    report.issues.flatMap((issue) =>
      issue.word_index === null ? [] : [issue.word_index]
    )
  );
  const selected =
    selectedWord === null
      ? null
      : report.words.find((word) => word.index === selectedWord);
  const visibleIssues = showAll
    ? report.issues
    : report.issues.filter((issue) => issue.word_index === selectedWord);

  const analyzedPhones = report.words
    .flatMap((word) => word.phones)
    .filter((phone) => phone.status === "analyzed");
  const correctPhones = analyzedPhones.filter(
    (phone) => phone.call === "C"
  ).length;
  const subPhones = analyzedPhones.filter(
    (phone) => phone.call === "S"
  ).length;
  const omiPhones = analyzedPhones.filter(
    (phone) => phone.call === "O"
  ).length;
  const insGaps = report.gaps.filter(
    (gap) => gap.status === "analyzed" && gap.call === "I"
  ).length;
  const accuracyPct =
    analyzedPhones.length > 0
      ? Math.round((correctPhones / analyzedPhones.length) * 100)
      : null;

  const prevAnalyzed = previousReport
    ? previousReport.words
        .flatMap((w) => w.phones)
        .filter((p) => p.status === "analyzed")
    : [];
  const prevAccuracyPct =
    prevAnalyzed.length > 0
      ? Math.round(
          (prevAnalyzed.filter((p) => p.call === "C").length /
            prevAnalyzed.length) *
            100
        )
      : null;
  const accuracyDelta =
    accuracyPct !== null && prevAccuracyPct !== null
      ? accuracyPct - prevAccuracyPct
      : null;

  const latencyLabel =
    report.inference_ms >= 1000
      ? `${(report.inference_ms / 1000).toFixed(2)}s`
      : `${Math.round(report.inference_ms)} ms`;
  let cursor = 0;

  async function listen(start: number | null, end: number | null) {
    if (
      !player.current ||
      start === null ||
      end === null ||
      end <= start ||
      !audioUrl
    )
      return;
    setPlayError("");
    player.current.currentTime = start;
    stopAt.current = end;
    try {
      await player.current.play();
    } catch {
      setPlayError(
        "Playback could not start. Use the recording controls to listen."
      );
    }
  }

  function playTtsModel(text: string, rate: 1.0 | 0.75, ipaHint?: string) {
    setTtsFallback(null);
    const result = speakPronunciationModel(text, {
      accent,
      rate,
      onError: () =>
        setTtsFallback(
          `Voice playback unavailable in this browser. Phonetic reference for "${text}": ${
            ipaHint ?? "see IPA breakdown"
          }`
        ),
    });
    if (!result.supported) {
      setTtsFallback(
        `Browser speech synthesis is unavailable. Read aloud slowly (${rate}×) using ${
          ipaHint ?? `"${text}"`
        }.`
      );
    }
  }

  const fluency = report.fluency_metrics;

  return (
    <section
      className="space-y-5"
      aria-label="Whole-recording pronunciation report"
    >
      <div className="duo-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-[#0F172A]">
              Your recording analysis
            </h2>
            <span className="inline-flex items-center rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-[#6D28D9]">
              Accent: {accent.toUpperCase()}
            </span>
            {accuracyDelta !== null && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                  accuracyDelta >= 0
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                }`}
              >
                {accuracyDelta >= 0 ? `+${accuracyDelta}%` : `${accuracyDelta}%`}{" "}
                vs prior attempt
              </span>
            )}
          </div>
          <span className="text-xs font-semibold tabular-nums text-[#64748B]">
            Acoustic Analysis · {latencyLabel}
          </span>
        </div>

        <p role="note" className="text-sm text-[var(--text-muted)]">
          Practice estimate from your audio recording — not an official human
          IELTS rating.
        </p>

        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-3"
          aria-label="Acoustic model phoneme summary"
        >
          <div className="rounded-[12px] border-2 border-[#BBF7D0] bg-[#F0FDF4] p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#15803D]">
              On-target (C)
            </p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-[#14532D]">
              {correctPhones}
              {accuracyPct !== null && (
                <span className="ml-1.5 text-xs font-bold text-[#15803D]">
                  ({accuracyPct}%)
                </span>
              )}
            </p>
          </div>
          <div className="rounded-[12px] border-2 border-[#FDE68A] bg-[#FFFBEB] p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#B45309]">
              Substitutions (S)
            </p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-[#78350F]">
              {subPhones}
            </p>
          </div>
          <div className="rounded-[12px] border-2 border-[#FECACA] bg-[#FEF2F2] p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#B91C1C]">
              Omissions (O)
            </p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-[#7F1D1D]">
              {omiPhones}
            </p>
          </div>
          <div className="rounded-[12px] border-2 border-[#DDD6FE] bg-[#F5F3FF] p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#6D28D9]">
              Insertions (I)
            </p>
            <p className="mt-1 text-xl font-extrabold tabular-nums text-[#4C1D95]">
              {insGaps}
            </p>
          </div>
        </div>

        {/* Mức 2 Acoustic Fluency Metrics Panel */}
        {fluency && (
          <div
            aria-label="Acoustic fluency metrics"
            className="rounded-[14px] border-2 border-[#BAE6FD] bg-[#F0F9FF] p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0369A1]">
                Acoustic Fluency Metrics
              </h3>
              {typeof fluency.duration_sec === "number" && (
                <span className="text-xs font-bold tabular-nums text-[#0369A1]">
                  Speech {fluency.speech_time_sec ?? "—"}s / Total{" "}
                  {fluency.duration_sec}s
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-[10px] border border-[#BAE6FD] bg-white p-2.5">
                <p className="text-[11px] font-bold text-[#64748B]">
                  Speech Rate (WPM)
                </p>
                <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#0F172A]">
                  {fluency.wpm.toFixed(1)}
                </p>
              </div>
              <div className="rounded-[10px] border border-[#BAE6FD] bg-white p-2.5">
                <p className="text-[11px] font-bold text-[#64748B]">
                  Articulation Rate
                </p>
                <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#0F172A]">
                  {fluency.articulation_rate.toFixed(1)}
                </p>
              </div>
              <div className="rounded-[10px] border border-[#BAE6FD] bg-white p-2.5">
                <p className="text-[11px] font-bold text-[#64748B]">
                  Mean Length of Run
                </p>
                <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#0F172A]">
                  {fluency.mlr.toFixed(1)} w
                </p>
              </div>
              <div className="rounded-[10px] border border-[#BAE6FD] bg-white p-2.5">
                <p className="text-[11px] font-bold text-[#64748B]">
                  Mid-Clause Pauses
                </p>
                <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#0F172A]">
                  {(fluency.mid_clause_pause_rate * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-[10px] border border-[#BAE6FD] bg-white p-2.5">
                <p className="text-[11px] font-bold text-[#64748B]">
                  Filled Pause Density
                </p>
                <p className="mt-0.5 text-lg font-extrabold tabular-nums text-[#0F172A]">
                  {(fluency.filled_pause_density * 100).toFixed(1)}%
                </p>
              </div>
            </div>
          </div>
        )}

        <p className="text-sm">
          Processed {report.coverage.segments_analyzed}/
          {report.coverage.segments} speech segments. Assessed{" "}
          {report.coverage.words_analyzed}/{report.coverage.words} words,{" "}
          {report.coverage.phones_analyzed}/{report.coverage.phones} reference
          sounds and {report.coverage.gaps_analyzed}/{report.coverage.gaps}{" "}
          sound boundaries.
        </p>
        {report.status !== "completed" && (
          <p role="status" className="text-sm font-semibold">
            Some parts could not be assessed. Unassessed does not mean correct.
          </p>
        )}
        {audioUrl ? (
          <audio
            ref={player}
            src={audioUrl}
            controls
            aria-label="Your analyzed recording"
            className="w-full"
            onPlay={() => setPlayError("")}
            onTimeUpdate={() => {
              if (
                player.current &&
                stopAt.current !== null &&
                player.current.currentTime >= stopAt.current
              ) {
                player.current.pause();
                stopAt.current = null;
              }
            }}
            onSeeking={() => {
              if (
                player.current &&
                stopAt.current !== null &&
                player.current.currentTime > stopAt.current
              )
                stopAt.current = null;
            }}
          />
        ) : (
          <p className="text-sm text-[var(--text-muted)]">
            Recording playback is unavailable. The analysis below remains
            readable.
          </p>
        )}
        {playError && (
          <p role="alert" className="text-sm text-red-700">
            {playError}
          </p>
        )}
        {ttsFallback && (
          <p
            role="status"
            className="rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#92400E]"
          >
            {ttsFallback}
          </p>
        )}
      </div>

      {/* Tier 1 + Tier 3 Word-level inspection */}
      <section
        className="duo-card p-5 sm:p-6 space-y-3"
        aria-label="Full text with word-level findings"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0F172A]">
            {report.reference_source === "user_text"
              ? "Your reading text"
              : "What speech recognition heard"}
          </h2>
          {report.reference && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => playTtsModel(report.reference, 1.0)}
              >
                Model 1.0×
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => playTtsModel(report.reference, 0.75)}
              >
                Model 0.75×
              </Button>
            </div>
          )}
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          Select any word to inspect its sounds. Blue underlines indicate
          findings; dashed borders indicate incomplete analysis. An unflagged
          word is not guaranteed correct.
        </p>
        <p className="whitespace-pre-wrap text-lg leading-loose">
          {report.words.map((word) => {
            const before = characters
              .slice(cursor, word.char_start)
              .join("");
            cursor = word.char_end;
            return (
              <span key={word.index}>
                {before}
                <button
                  type="button"
                  aria-pressed={selectedWord === word.index}
                  aria-label={`${word.text}: ${
                    flagged.has(word.index)
                      ? "possible issue"
                      : word.status === "analyzed"
                      ? "no flag"
                      : "not fully assessed"
                  }`}
                  onClick={() => {
                    setSelectedWord(word.index);
                    setShowAll(false);
                  }}
                  className={`rounded px-0.5 ${
                    flagged.has(word.index)
                      ? "text-blue-800 underline decoration-2 underline-offset-4"
                      : "text-[var(--foreground)]"
                  } ${
                    word.status !== "analyzed"
                      ? "border border-dashed border-slate-400"
                      : ""
                  } ${selectedWord === word.index ? "bg-blue-100" : ""}`}
                >
                  {word.text}
                </button>
              </span>
            );
          })}
          {characters.slice(cursor).join("")}
        </p>
        {selected && (
          <div className="duo-card-sm space-y-3 bg-[#F8FAFC] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-bold text-[#0F172A]">
                Word {selected.index + 1}: {selected.text}
              </h3>
              {selected.phones.length > 0 && (
                <span className="font-mono text-sm font-semibold text-[#334155]">
                  /{selected.phones.map((p) => p.ipa).join(" ")}/
                </span>
              )}
            </div>
            {selected.reason && (
              <p className="text-sm text-[#475569]">
                {reasonLabels[selected.reason] ?? "Could not be assessed"}
              </p>
            )}
            {selected.phones.length > 0 ? (
              <div
                className="flex flex-wrap gap-2"
                aria-label="Phoneme breakdown for selected word"
              >
                {selected.phones.map((p) => {
                  const isAnalyzed = p.status === "analyzed";
                  const tone = !isAnalyzed
                    ? "border-dashed border-slate-300 bg-white text-slate-600"
                    : p.call === "S"
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : p.call === "O"
                    ? "border-red-300 bg-red-50 text-red-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900";
                  const verifiedHeard = isVerifiedHeardPhone(
                    report,
                    p.heard_phone
                  )
                    ? p.heard_phone
                    : null;
                  const tag = !isAnalyzed
                    ? p.status
                    : p.call === "C"
                    ? "OK"
                    : p.call === "S"
                    ? verifiedHeard
                      ? `Sub → /${verifiedHeard}/`
                      : "Sub"
                    : "Missing";
                  const errPct =
                    isAnalyzed && p.call !== "C" ? pct(p.signal) : null;
                  return (
                    <span
                      key={p.index}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums ${tone}`}
                    >
                      <span className="font-mono text-sm">/{p.ipa}/</span>
                      <span>
                        {tag}
                        {errPct ? ` · ${errPct}` : ""}
                      </span>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[#475569]">
                Expected sounds: Unavailable
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!audioUrl || selected.start === null}
                onClick={() =>
                  void listen(
                    selected.start === null
                      ? null
                      : Math.max(0, selected.start - 0.15),
                    selected.end === null
                      ? null
                      : Math.min(report.duration, selected.end + 0.15)
                  )
                }
              >
                Listen to this word in context
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  playTtsModel(
                    selected.text,
                    1.0,
                    selected.phones.length
                      ? `/${selected.phones.map((p) => p.ipa).join(" ")}/`
                      : undefined
                  )
                }
              >
                Model 1.0×
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  playTtsModel(
                    selected.text,
                    0.75,
                    selected.phones.length
                      ? `/${selected.phones.map((p) => p.ipa).join(" ")}/`
                      : undefined
                  )
                }
              >
                Model 0.75×
              </Button>
              {onRetryWord && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onRetryWord(selected.text)}
                >
                  Practice this word
                </Button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 4-Tier Scaffolding Findings */}
      <section
        className="duo-card p-5 sm:p-6 space-y-4"
        aria-label="Findings and practice advice"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0F172A]">
            Sound-by-Sound Pronunciation Tips
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setShowAll(true);
              setSelectedWord(null);
            }}
          >
            Show all findings ({report.issues.length})
          </Button>
        </div>
        {visibleIssues.length === 0 && (
          <p className="text-sm text-[#334155]">
            {report.issues.length === 0
              ? "No findings were returned in assessed regions. Check the coverage above; this is not proof the whole recording is correct."
              : "No finding for this word. Its sounds may still be uncertain or unassessed."}
          </p>
        )}
        {visibleIssues.map((issue) => {
          const info = issueDetails(issue, report);
          const word =
            issue.word_index !== null
              ? report.words.find((w) => w.index === issue.word_index)
              : undefined;
          const expectedCall =
            issue.kind === "phone_substitution"
              ? "S"
              : issue.kind === "phone_omission"
              ? "O"
              : null;
          const highlightedPhoneIndex =
            issue.phone_index ??
            (expectedCall && word
              ? word.phones.find(
                  (p) => p.ipa === issue.expected_phone && p.call === expectedCall
                )?.index
              : undefined);
          const tip = getArticulatoryTip(issue.expected_phone);
          const wordIpa =
            word && word.phones.length > 0
              ? `/${word.phones.map((p) => p.ipa).join(" ")}/`
              : undefined;

          return (
            <article
              key={issue.id}
              className="duo-card-sm bg-[#F8FAFC] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-[#0F172A]">
                  {labels[issue.kind]}
                  {issue.expected_phone && ` /${issue.expected_phone}/`}
                  {issue.word && ` in “${issue.word}”`}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${info.badgeClass}`}
                  >
                    {info.badge}
                  </span>
                  {pct(issue.signal) && (
                    <span className="inline-flex items-center rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#334155]">
                      Signal {pct(issue.signal)}
                    </span>
                  )}
                </div>
              </div>

              {/* Tier 1: Word / Phone Alignment & [start, end] */}
              <div className="grid gap-2 sm:grid-cols-2 rounded-[10px] border border-[#E2E8F0] bg-white p-3 text-sm">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                    Target sound
                  </p>
                  <p className="mt-0.5 font-mono font-semibold text-[#0F172A]">
                    {info.expected ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                    Model detected
                  </p>
                  <p className="mt-0.5 font-semibold text-[#B45309]">
                    {info.observed}
                  </p>
                </div>
              </div>

              {word && word.phones.length > 0 && issue.source !== "asr_text_alignment" && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-bold text-[#64748B] mr-1">
                    Word IPA:
                  </span>
                  {word.phones.map((p) => {
                    const isTarget = p.index === highlightedPhoneIndex;
                    const cls = isTarget
                      ? issue.kind === "phone_omission"
                        ? "border-red-400 bg-red-100 text-red-900 font-extrabold ring-1 ring-red-300"
                        : "border-amber-400 bg-amber-100 text-amber-900 font-extrabold ring-1 ring-amber-300"
                      : "border-[#E2E8F0] bg-white text-[#475569]";
                    return (
                      <span
                        key={p.index}
                        className={`rounded border px-1.5 py-0.5 font-mono ${cls}`}
                      >
                        /{p.ipa}/
                      </span>
                    );
                  })}
                </div>
              )}

              <p className="text-sm text-[var(--text-muted)]">
                <strong className="text-[#334155]">Why: </strong>
                {info.reason}
              </p>

              {/* Tier 2: Minimal Pair + VN-EN Articulatory Tip */}
              <div className="rounded-[10px] border border-[#BFDBFE] bg-[#EFF6FF] p-3 space-y-1 text-xs text-[#1E3A8A]">
                <p className="font-extrabold uppercase tracking-wide text-[#1D4ED8]">
                  Practice tip
                </p>
                {tip && (
                  <p className="font-semibold">
                    Contrast: <span className="font-mono">{tip.pair}</span> —{" "}
                    {tip.tip}
                  </p>
                )}
                <p>{issue.advice}</p>
              </div>

              {/* Tier 1 Replay + Tier 3 TTS 1.0x/0.75x + Tier 4 Instant Retry */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    !audioUrl || issue.start === null || issue.end === null
                  }
                  onClick={() => void listen(issue.start, issue.end)}
                >
                  Listen to this region
                  {issue.start !== null && issue.end !== null
                    ? ` (${time(issue.start)}–${time(issue.end)})`
                    : ""}
                </Button>
                {issue.word && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => playTtsModel(issue.word, 1.0, wordIpa)}
                    >
                      Listen 1.0×
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => playTtsModel(issue.word, 0.75, wordIpa)}
                    >
                      Slow 0.75×
                    </Button>
                  </>
                )}
                {onRetryWord && issue.word && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onRetryWord(issue.word)}
                  >
                    Retry “{issue.word}”
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {(report.segments.some((segment) => segment.reason) ||
        report.untranscribed_regions.length > 0) && (
        <section
          aria-label="Unassessed regions"
          className="duo-card p-5 sm:p-6 space-y-2"
        >
          <h2 className="text-base font-bold text-[#0F172A]">
            Regions needing another recording or review
          </h2>
          {report.segments
            .filter((s) => s.reason)
            .map((s) => (
              <p key={s.index} className="text-sm tabular-nums">
                {time(s.start)}–{time(s.end)}:{" "}
                {reasonLabels[s.reason!] ?? "Could not be assessed"}
              </p>
            ))}
          {report.untranscribed_regions.map((region, index) => (
            <p key={`untranscribed-${index}`} className="text-sm tabular-nums">
              {time(region.start)}–{time(region.end)}: Unclear audio segment
              (silence or soft speech) — not scored.
            </p>
          ))}
        </section>
      )}
      <details className="duo-card p-5 sm:p-6 text-sm">
        <summary className="cursor-pointer font-semibold">
          Transcript, evidence and limitations
        </summary>
        <p className="mt-3 whitespace-pre-wrap">
          Recognized transcript: {report.transcript}
        </p>
        <ul className="mt-3 list-disc pl-5">
          {report.limitations.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
