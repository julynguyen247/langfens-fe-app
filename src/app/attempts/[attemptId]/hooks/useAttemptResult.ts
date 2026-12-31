import { useCallback, useEffect, useState } from "react";
import { getWritingHistoryById } from "@/services/writing";
import { getSpeakingHistoryById } from "@/services/speaking";
import type {
  PageSource,
  AttemptResult,
  WritingDetail,
  SpeakingDetail,
} from "../types";
import type { RagDomain, RagFeedbackEnvelope } from "@/types/rag";

function normalizeRagEnvelope(raw: unknown): RagFeedbackEnvelope | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const itemId = String(obj.item_id ?? obj.itemId ?? "").trim();
  const domainRaw = String(obj.domain ?? "writing").trim().toLowerCase();
  const domain = (
    ["writing", "reading", "listening", "speaking", "grammar"].includes(domainRaw)
      ? domainRaw
      : "writing"
  ) as RagDomain;

  const rawCriteria = Array.isArray(obj.criteria) ? obj.criteria : [];
  const criteria = rawCriteria
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object"))
    .map((c) => {
      const idsRaw = c.evidence_ids ?? c.evidenceIds;
      return {
        name: String(c.name ?? ""),
        band: toFiniteBand(c.band) ?? 0,
        comment: typeof c.comment === "string" ? c.comment : "",
        evidence_ids: Array.isArray(idsRaw)
          ? idsRaw.map((id) => String(id)).filter(Boolean)
          : [],
      };
    });

  const normalizeEvidenceList = (list: unknown) =>
    Array.isArray(list)
      ? list
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"))
          .map((e) => ({
            id: String(e.id ?? ""),
            text: typeof e.text === "string" ? e.text : "",
            source: typeof e.source === "string" ? e.source : "",
            relevance: typeof e.relevance === "number" && Number.isFinite(e.relevance) ? e.relevance : 0,
          }))
      : [];

  const evidence = normalizeEvidenceList(obj.evidence);
  const citations = normalizeEvidenceList(obj.citations);

  const rawSuggestions = Array.isArray(obj.suggestions) ? obj.suggestions : [];
  const suggestions = rawSuggestions
    .map((s) => {
      if (typeof s === "string") return { text: s, target: domain };
      if (s && typeof s === "object") {
        const rec = s as Record<string, unknown>;
        return {
          text: typeof rec.text === "string" ? rec.text : "",
          target: typeof rec.target === "string" ? rec.target : domain,
        };
      }
      return { text: "", target: domain };
    })
    .filter((s) => Boolean(s.text.trim()));

  const overallBand = toFiniteBand(obj.overall_band ?? obj.overallBand) ?? null;
  const evidenceStatus =
    typeof obj.evidence_status === "string"
      ? obj.evidence_status
      : typeof obj.evidenceStatus === "string"
        ? obj.evidenceStatus
        : evidence.length === 0 && citations.length === 0
          ? "insufficient_evidence"
          : "grounded";

  if (!itemId && criteria.length === 0 && evidence.length === 0 && citations.length === 0 && suggestions.length === 0) {
    return null;
  }

  return {
    item_id: itemId || "writing",
    domain,
    overall_band: overallBand,
    criteria,
    evidence,
    citations: citations.length > 0 ? citations : undefined,
    suggestions,
    evidence_status: evidenceStatus,
    provenance_json:
      typeof obj.provenance_json === "string"
        ? obj.provenance_json
        : typeof obj.provenanceJson === "string"
          ? obj.provenanceJson
          : null,
  };
}

function fmtMinSec(totalSec: number): string {
  if (!totalSec || totalSec < 0) return "—";
  return `${Math.floor(totalSec / 60)}m${String(Math.floor(totalSec % 60)).padStart(2, "0")}s`;
}

function parseSeconds(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v !== "string") return 0;
  const m = v.match(/^(\d{1,2}):(\d{2}):(\d{2})/);
  if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function toFiniteBand(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function normalizeCriterion(
  nested: unknown,
  flatBand?: unknown,
  flatComment?: unknown
): { band: number; comment: string } | undefined {
  if (nested && typeof nested === "object") {
    const rec = nested as Record<string, unknown>;
    const band = toFiniteBand(rec.band ?? rec.score ?? flatBand);
    const comment =
      typeof rec.comment === "string"
        ? rec.comment
        : typeof rec.feedback === "string"
          ? rec.feedback
          : typeof flatComment === "string"
            ? flatComment
            : "";
    if (band !== undefined || comment.trim()) {
      return { band: band ?? Number.NaN, comment };
    }
    return undefined;
  }
  const band = toFiniteBand(nested) ?? toFiniteBand(flatBand);
  const comment = typeof flatComment === "string" ? flatComment : "";
  if (band !== undefined) {
    return { band, comment };
  }
  return undefined;
}

export function useAttemptResult(attemptId: string, source: PageSource) {
  const [attemptData, setAttemptData] = useState<AttemptResult | null>(null);
  const [writingDetail, setWritingDetail] = useState<WritingDetail | null>(
    null
  );
  const [speakingDetail, setSpeakingDetail] = useState<SpeakingDetail | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const retry = useCallback(() => {
    setRetryCount((c) => c + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        if (source === "writing") {
          const res = await getWritingHistoryById(attemptId);
          const raw = (res as any)?.data?.data ?? (res as any)?.data ?? res;
          if (!raw || typeof raw !== "object") {
            throw new Error("Writing result payload is empty.");
          }

          const totalTimeSec = parseSeconds(raw.timeUsedSec);
          const overallBand = toFiniteBand(
            raw.overallBand ??
              raw.bandScore ??
              raw.writingBand ??
              raw.speakingBand ??
              raw.band
          );
          const gradedAt = nonEmptyString(raw.gradedAt);
          const finishedAt = gradedAt ?? nonEmptyString(raw.submittedAt);

          const mappedAttempt: AttemptResult = {
            attemptId: String(raw.submissionId ?? raw.id ?? attemptId),
            status: "GRADED",
            finishedAt,
            timeUsedSec: totalTimeSec,
            correctCount: 0,
            totalPoints: 0,
            awardedTotal: 0,
            needsManualReview: 0,
            bandScore: overallBand,
            writingBand: overallBand,
            speakingBand: undefined,
            questions: [],
            totalTime: fmtMinSec(totalTimeSec),
          };

          const detail: WritingDetail = {
            submissionId: String(raw.submissionId ?? raw.id ?? attemptId),
            parentSubmissionId: raw.parentSubmissionId ?? null,
            revisionNumber: typeof raw.revisionNumber === "number" ? raw.revisionNumber : 1,
            taskText: raw.taskText ?? "",
            imageUrl: raw.imageUrl ?? undefined,
            examType: raw.examType ?? undefined,
            essayRaw: raw.essayRaw ?? "",
            essayNormalized: raw.essayNormalized ?? "",
            wordCount: Number(raw.wordCount ?? 0) || 0,
            overallBand,
            taskResponse: normalizeCriterion(
              raw.taskResponse ?? raw.taskAchievement,
              raw.taskResponseBand ?? raw.taskAchievementBand,
              raw.taskResponseComment ?? raw.taskAchievementComment
            ),
            coherenceAndCohesion: normalizeCriterion(
              raw.coherenceAndCohesion ?? raw.coherence,
              raw.coherenceAndCohesionBand ?? raw.coherenceBand,
              raw.coherenceAndCohesionComment ?? raw.coherenceComment
            ),
            lexicalResource: normalizeCriterion(
              raw.lexicalResource ?? raw.lexical,
              raw.lexicalResourceBand ?? raw.lexicalBand,
              raw.lexicalResourceComment ?? raw.lexicalComment
            ),
            grammaticalRangeAndAccuracy: normalizeCriterion(
              raw.grammaticalRangeAndAccuracy ?? raw.grammar,
              raw.grammaticalRangeAndAccuracyBand ?? raw.grammarBand,
              raw.grammaticalRangeAndAccuracyComment ?? raw.grammarComment
            ),
            suggestions: Array.isArray(raw.suggestions) ? raw.suggestions : [],
            improvedParagraph: raw.improvedParagraph ?? "",
            gradedAt,
            grammarErrors: Array.isArray(raw.grammarErrors)
              ? raw.grammarErrors
              : [],
            grammarRules: Array.isArray(raw.grammarRules)
              ? raw.grammarRules
              : undefined,
            envelope: normalizeRagEnvelope(raw.envelope ?? raw.envelopeContract),
            revisionDiff: raw.revisionDiff ?? null,
            task1ArithmeticCheck: raw.task1ArithmeticCheck ?? null,
          };

          if (cancelled) return;
          setAttemptData(mappedAttempt);
          setWritingDetail(detail);
          setSpeakingDetail(null);
        } else {
          const res = await getSpeakingHistoryById(attemptId);
          const raw = (res as any)?.data?.data ?? (res as any)?.data ?? res;
          if (!raw || typeof raw !== "object") {
            throw new Error("Speaking result payload is empty.");
          }

          const totalTimeSec = parseSeconds(raw.timeUsedSec);
          const overallBand = toFiniteBand(
            raw.overallBand ??
              raw.bandScore ??
              raw.speakingBand ??
              raw.writingBand ??
              raw.band
          );
          const gradedAt = nonEmptyString(raw.gradedAt);
          const finishedAt = gradedAt ?? nonEmptyString(raw.submittedAt);

          const mappedAttempt: AttemptResult = {
            attemptId: String(raw.submissionId ?? raw.id ?? attemptId),
            status: "GRADED",
            finishedAt,
            timeUsedSec: totalTimeSec,
            correctCount: 0,
            totalPoints: 0,
            awardedTotal: 0,
            needsManualReview: 0,
            bandScore: overallBand,
            writingBand: undefined,
            speakingBand: overallBand,
            questions: [],
            totalTime: fmtMinSec(totalTimeSec),
          };

          const transcriptRaw = nonEmptyString(raw.transcriptRaw);
          const transcriptNormalized = nonEmptyString(raw.transcriptNormalized);
          const transcript =
            nonEmptyString(raw.transcript) ??
            transcriptNormalized ??
            transcriptRaw;

          const detail: SpeakingDetail = {
            submissionId: raw.submissionId ?? raw.id ?? attemptId,
            pronunciationAnalysisId: nonEmptyString(raw.pronunciationAnalysisId),
            pronunciationStatus: nonEmptyString(raw.pronunciationStatus),
            overallBand,
            taskText: raw.taskText ?? "",
            wordCount: Number(raw.wordCount ?? 0) || 0,
            fluencyAndCoherence: normalizeCriterion(
              raw.fluencyAndCoherence ?? raw.fluency,
              raw.fluencyAndCoherenceBand ?? raw.fluencyBand,
              raw.fluencyAndCoherenceComment ?? raw.fluencyComment
            ),
            lexicalResource: normalizeCriterion(
              raw.lexicalResource ?? raw.lexical,
              raw.lexicalResourceBand ?? raw.lexicalBand,
              raw.lexicalResourceComment ?? raw.lexicalComment
            ),
            grammaticalRangeAndAccuracy: normalizeCriterion(
              raw.grammaticalRangeAndAccuracy ?? raw.grammar,
              raw.grammaticalRangeAndAccuracyBand ?? raw.grammarBand,
              raw.grammaticalRangeAndAccuracyComment ?? raw.grammarComment
            ),
            pronunciation: normalizeCriterion(
              raw.pronunciation,
              raw.pronunciationBand,
              raw.pronunciationComment
            ),
            suggestions: Array.isArray(raw.suggestions) ? raw.suggestions : [],
            transcript,
            transcriptRaw,
            transcriptNormalized,
            improvedAnswer: raw.improvedAnswer ?? "",
            gradedAt,
          };

          if (cancelled) return;
          setAttemptData(mappedAttempt);
          setSpeakingDetail(detail);
          setWritingDetail(null);
        }
      } catch (e) {
        console.error("error:", e);
        if (!cancelled) {
          setError("Failed to load results. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attemptId, source, retryCount]);

  return { attemptData, writingDetail, speakingDetail, loading, error, retry };
}
