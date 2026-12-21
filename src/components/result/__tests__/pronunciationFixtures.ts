import type { PronunciationAnalysis, PronunciationReport } from "@/services/pronunciation";

export function report(): PronunciationReport {
  return {
    schema_version: "pronunciation-v2", status: "partial", mode: "read_aloud", validation_status: "not_human_validated",
    reference: "Cats nap. Birds sing.", reference_source: "user_text", reference_sha256: "reference-hash",
    transcript: "Cats nap. Birds sing.", audio_sha256: "audio-hash", duration: 8,
    versions: { model: "test-only" }, inference_ms: 3,
    words: [
      { index: 0, text: "Cats", char_start: 0, char_end: 4, heard: "Cats", status: "analyzed", reason: null, start: 0, end: 1,
        phones: [{ index: 0, phone: "K", ipa: "k", call: "C", status: "analyzed", reason: null, signal: .1 }] },
      { index: 1, text: "nap", char_start: 5, char_end: 8, heard: "nap", status: "analyzed", reason: null, start: 1, end: 2, phones: [] },
      { index: 2, text: "Birds", char_start: 10, char_end: 15, heard: "Birds", status: "uncertain", reason: "reference_variant_or_g2p", start: 4, end: 5, phones: [] },
      { index: 3, text: "sing", char_start: 16, char_end: 20, heard: "sing", status: "analyzed", reason: null, start: 6, end: 7,
        phones: [{ index: 1, phone: "NG", ipa: "ŋ", call: "O", status: "analyzed", reason: null, signal: .8 }] },
    ], gaps: [], segments: [{ index: 0, start: 0, end: 8, status: "analyzed", reason: null }], untranscribed_regions: [],
    issues: [{ id: "last-word", kind: "phone_omission", word_index: 3, word: "sing", expected_phone: "ŋ", heard_phone: null,
      heard_text: null, evidence: "suspected", source: "ens3", signal: .8, start: 5.8, end: 7.2,
      advice: "Raise the back of the tongue and let the voiced sound pass through the nose." }],
    coverage: { words: 4, words_analyzed: 3, phones: 2, phones_analyzed: 2, gaps: 3, gaps_analyzed: 2, segments: 1, segments_analyzed: 1 },
    limitations: ["A forced alignment does not prove a missing sound was present."],
  };
}

export function row(status: PronunciationAnalysis["status"] = "partial"): PronunciationAnalysis {
  return { id: "analysis-1", mode: "read_aloud", reference: "Cats nap. Birds sing.", status, createdAt: "2026-11-30T00:00:00Z",
    deadline: "2026-11-30T00:10:00Z", expiresAt: "2026-12-01T00:00:00Z", audioSha256: "audio-hash", originalSha256: "raw-hash",
    error: null, result: ["queued", "processing"].includes(status) ? null : report() };
}
