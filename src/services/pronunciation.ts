import { apisSpeaking } from "@/utils/api.customize";
import { validateAudioBlob } from "@/utils/audio";

export type PronunciationMode = "read_aloud" | "free_speech";
export type PronunciationAccent = "us" | "uk" | "au";
export type PronunciationStatus = "queued" | "processing" | "completed" | "partial" | "failed";

export type FluencyMetrics = {
  wpm: number;
  articulation_rate: number;
  mid_clause_pause_rate: number;
  mlr: number;
  filled_pause_density: number;
  word_count?: number;
  filled_pause_count?: number;
  pause_count?: number;
  mid_clause_pause_count?: number;
  speech_time_sec?: number;
  duration_sec?: number;
};

export type PronunciationIssueSource =
  | "ens3"
  | "p2b_e2e_u16"
  | "p2b_prod_conformer"
  | "asr_text_alignment";

export type PronunciationIssue = {
  id: string;
  kind: "phone_substitution" | "phone_omission" | "phone_insertion" | "word_substitution" | "word_omission" | "word_insertion";
  word_index: number | null;
  phone_index?: number | null;
  word: string;
  expected_phone: string | null;
  heard_phone: string | null;
  heard_text: string | null;
  evidence: "suspected";
  source: PronunciationIssueSource;
  signal: number | null;
  p_s?: number | null;
  p_o?: number | null;
  between?: [string | null, string | null] | null;
  start: number | null;
  end: number | null;
  advice: string;
};

export type PronunciationReport = {
  schema_version: "pronunciation-v2";
  status: "completed" | "partial" | "failed";
  mode: PronunciationMode;
  accent?: PronunciationAccent;
  validation_status: "not_human_validated" | string;
  reference: string;
  reference_source: "user_text" | "asr_inferred";
  reference_sha256: string;
  transcript: string;
  audio_sha256: string;
  duration: number;
  versions: Record<string, string>;
  inference_ms: number;
  fluency_metrics?: FluencyMetrics | null;
  words: {
    index: number; text: string; char_start: number; char_end: number; heard: string | null;
    status: "analyzed" | "uncertain" | "unassessed"; reason: string | null;
    start: number | null; end: number | null;
    phones: { index: number; phone: string; ipa: string; call: "C" | "S" | "O" | null;
      heard_phone?: string | null; p_s?: number | null; p_o?: number | null;
      status: "analyzed" | "uncertain" | "unassessed"; reason: string | null; signal: number | null }[];
  }[];
  gaps: { index: number; call: "N" | "I" | null; signal?: number | null; between?: [string | null, string | null] | null; status: string; reason: string | null }[];
  segments: { index: number; start: number; end: number; status: string; reason: string | null }[];
  untranscribed_regions: { start: number; end: number; reason: string }[];
  issues: PronunciationIssue[];
  coverage: { words: number; words_analyzed: number; phones: number; phones_analyzed: number;
    gaps: number; gaps_analyzed: number; segments: number; segments_analyzed: number };
  limitations: string[];
};

export type PronunciationAnalysis = {
  id: string;
  mode: PronunciationMode;
  accent?: PronunciationAccent;
  reference: string;
  status: PronunciationStatus;
  createdAt: string;
  deadline: string;
  expiresAt: string;
  audioSha256: string;
  originalSha256: string;
  error: string | null;
  fluencyMetrics?: FluencyMetrics | null;
  result: PronunciationReport | null;
};

export type PronunciationHistoryItem = Pick<PronunciationAnalysis, "id" | "mode" | "accent" | "status" | "createdAt" | "expiresAt" | "error">;

export type PronunciationDiagnosticSummary = {
  id: string;
  analysisId: string;
  submissionId?: string | null;
  mode: PronunciationMode;
  accent: PronunciationAccent;
  status: PronunciationStatus;
  phonesTotal: number;
  phonesAnalyzed: number;
  substitutionsCount: number;
  omissionsCount: number;
  insertionsCount: number;
  weightedErrorRate?: number | null;
  fluencyMetrics?: FluencyMetrics | null;
  topIssues?: unknown;
  reportSchemaVersion?: string | null;
  versions?: Record<string, string> | null;
  createdAt: string;
};

const path = "/speaking/pronunciation";

export async function startPronunciation(
  audio: Blob | File,
  mode: PronunciationMode,
  reference: string,
  requestId: string,
  signalOrOptions?: AbortSignal | { accent?: PronunciationAccent; signal?: AbortSignal }
) {
  validateAudioBlob(audio);

  const isAbortSignal =
    signalOrOptions !== undefined &&
    ("aborted" in signalOrOptions ||
      (typeof AbortSignal !== "undefined" && signalOrOptions instanceof AbortSignal));
  const signal = isAbortSignal
    ? (signalOrOptions as AbortSignal)
    : (signalOrOptions as { accent?: PronunciationAccent; signal?: AbortSignal } | undefined)?.signal;
  const accent: PronunciationAccent = isAbortSignal
    ? "us"
    : (signalOrOptions as { accent?: PronunciationAccent; signal?: AbortSignal } | undefined)?.accent ?? "us";

  const body = new FormData();
  body.append("audio", audio, audio instanceof File ? audio.name : "recording.wav");
  body.append("mode", mode);
  body.append("reference", mode === "read_aloud" ? reference : "");
  body.append("requestId", requestId);
  body.append("accent", accent);

  return (await apisSpeaking.post<{ data: PronunciationAnalysis }>(path, body, {
    headers: { "Content-Type": undefined }, timeout: 60000, signal,
  })).data.data;
}

export async function getPronunciation(id: string, signal?: AbortSignal) {
  return (await apisSpeaking.get<{ data: PronunciationAnalysis }>(`${path}/${encodeURIComponent(id)}`, { signal })).data.data;
}

export async function listPronunciation(signal?: AbortSignal) {
  return (await apisSpeaking.get<{ data: PronunciationHistoryItem[] }>(path, { signal })).data.data;
}

export async function listPronunciationSummaries(signal?: AbortSignal) {
  return (await apisSpeaking.get<{ data: PronunciationDiagnosticSummary[] }>(`${path}/summaries`, { signal })).data.data;
}

export async function getPronunciationAudio(id: string, signal?: AbortSignal) {
  return (await apisSpeaking.get<Blob>(`${path}/${encodeURIComponent(id)}/audio`, { responseType: "blob", signal })).data;
}

export async function deletePronunciation(id: string) {
  await apisSpeaking.delete(`${path}/${encodeURIComponent(id)}`);
}
