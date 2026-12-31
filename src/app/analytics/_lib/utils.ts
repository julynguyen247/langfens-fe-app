// Shared utilities and defensive API parsers for the Analytics page.
//
// Backend contract notes:
// - `getAnalyticsSummary().avgScore` and `getScoreTrend(days)[i].avgScore`
//   are percentage scores on a 0–100 scale (`ScaledScore`). Convert them to
//   IELTS bands via `scaledPercentToIeltsBand` (official 40-question table).
// - Per-skill IELTS bands (0–9) come from `getPredictedBand()`.

import {
  normaliseSkill,
  SKILL_LABEL,
  type SkillKey,
} from "@/lib/attemptDisplay";

export {
  bandDescriptor,
  formatBand,
  scaledPercentToIeltsBand,
} from "@/lib/attemptDisplay";

export type TrendSkillKey = SkillKey | "overall";

// ---------------------------------------------------------------------------
// Analytics-specific helpers
// ---------------------------------------------------------------------------

/**
 * Map an accuracy value to one of three colour tiers.
 *   - "high" ≥ 70%   → green
 *   - "mid"  ≥ 40%   → amber
 *   - "low"  < 40%   → red
 */
export function getAccuracyTier(accuracy: number): "high" | "mid" | "low" {
  if (accuracy >= 70) return "high";
  if (accuracy >= 40) return "mid";
  return "low";
}

const QUESTION_TYPE_LABEL: Record<string, string> = {
  MCQ_SINGLE: "Multiple Choice",
  MCQ_MULTIPLE: "Multiple Selection",
  MULTIPLE_CHOICE_SINGLE: "Multiple Choice",
  MULTIPLE_CHOICE_MULTIPLE: "Multiple Selection",
  MULTIPLE_CHOICE_SINGLE_IMAGE: "Image Multiple Choice",
  TRUE_FALSE_NOT_GIVEN: "True/False/Not Given",
  YES_NO_NOT_GIVEN: "Yes/No/Not Given",
  MATCHING_HEADING: "Matching Headings",
  MATCHING_HEADINGS: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  MATCHING_ENDINGS: "Matching Endings",
  CLASSIFICATION: "Classification",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  SHORT_ANSWER: "Short Answer",
  DIAGRAM_LABEL: "Diagram Labelling",
  MAP_LABEL: "Map Labelling",
  SENTENCE_COMPLETION: "Sentence Completion",
  FLOW_CHART: "Flow Chart",
  FORM_COMPLETION: "Form Completion",
  NOTE_COMPLETION: "Note Completion",
  AUDIO_RESPONSE: "Speaking Response",
  WRITING_TASK: "Writing Task",
  LONG_TEXT: "Writing Task",
  "Speaking (Ghi âm)": "Speaking Response",
  "Writing (Viết)": "Writing Task",
};

/**
 * Format raw question-type enums to human labels while preserving
 * already-formatted strings (e.g. "True/False/Not Given", "Matching Headings").
 */
export function formatQuestionType(type: string): string {
  const trimmed = type.trim();
  if (!trimmed) return "";

  const known = QUESTION_TYPE_LABEL[trimmed];
  if (known) return known;

  const upperKey = trimmed.toUpperCase().replace(/\s+/g, "_");
  if (QUESTION_TYPE_LABEL[upperKey]) return QUESTION_TYPE_LABEL[upperKey];

  // Format unified 4-skill diagnostic KC labels like "WRITING: gram.tense" or "LISTENING: exam.listening"
  const kcMatch = trimmed.match(/^([A-Z_]+):\s*([a-z]+\.)?(.+)$/i);
  if (kcMatch) {
    const skillPart = kcMatch[1].charAt(0).toUpperCase() + kcMatch[1].slice(1).toLowerCase();
    const rawTag = kcMatch[3]
      .replace(/[._-]+/g, " ")
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase());
    if (!rawTag || rawTag.toLowerCase() === skillPart.toLowerCase()) {
      return skillPart;
    }
    if (rawTag.toLowerCase().startsWith(`${skillPart.toLowerCase()} `)) {
      return rawTag;
    }
    return `${skillPart}: ${rawTag}`;
  }

  // Preserve already human-formatted mixed-case strings from backend.
  if (/[a-z]/.test(trimmed) && !trimmed.includes("_")) {
    return trimmed;
  }

  return trimmed
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/** Humanize raw backend scorer provenance strings (e.g. "objective_grader:attempt-service.objective-grader"). */
export function formatProvenance(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return "";
  const lower = raw.trim().toLowerCase();
  if (lower.includes("objective_grader") || lower.includes("objective-grader")) return "Auto-graded";
  if (lower.includes("llm_rubric") || lower.includes("llm rubric")) return "AI Rubric";
  if (lower.includes("llm_verified_span") || lower.includes("llm verified")) return "AI Verified";
  if (lower.includes("ens3_acoustic") || lower.includes("acoustic") || lower.startsWith("p2b_")) return "Acoustic Analysis";
  if (lower.includes("sm2_recall") || lower.includes("sm2")) return "Spaced Repetition";
  if (lower.includes("placement")) return "Placement Test";
  if (lower.includes("roleplay")) return "AI Roleplay";
  if (lower.includes("asr_text_alignment") || lower.includes("asr")) return "Speech Alignment";

  const primary = raw.split(":")[0] ?? raw;
  return primary
    .replace(/[._-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** "14 Mar" style short date. */
export function formatShortDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate();
  const month = d.toLocaleString("en-US", { month: "short" });
  return `${day} ${month}`;
}

/** Coerce any value into a finite number, falling back if invalid. */
export function safeNumber(x: unknown, fallback = 0): number {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string") {
    const n = Number(x);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function nullableNumber(x: unknown): number | null {
  const n = safeNumber(x, NaN);
  return Number.isFinite(n) ? n : null;
}

function safeString(x: unknown, fallback = ""): string {
  if (typeof x === "string" && x.length > 0) return x;
  if (typeof x === "number" && Number.isFinite(x)) return String(x);
  return fallback;
}

export function toLocalDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isoToLocalDateKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return "";
  return toLocalDateKey(d);
}

// ---------------------------------------------------------------------------
// Defensive response parsers — match the analytics endpoint contract.
// ---------------------------------------------------------------------------

/** Drill into a `{ data: { data: ... } }` or `{ data: ... }` axios envelope. */
function pickData(res: unknown): Record<string, unknown> | null {
  if (!res || typeof res !== "object") return null;
  const outer = res as Record<string, unknown>;
  const innerData = (outer.data as { data?: unknown } | undefined)?.data;
  const d = (innerData ?? outer.data) as unknown;
  if (!d || typeof d !== "object") return null;
  return d as Record<string, unknown>;
}

export interface AnalyticsSummary {
  totalAttempts: number | null;
  totalStudyTimeMin: number | null;
  /** Percent 0–100 (ScaledScore). */
  avgScore: number | null;
  currentStreak: number | null;
  testsBySkill: Record<string, number> | null;
  skillScores?: Record<string, number> | null;
  bestBand?: number | null;
  averageBand?: number | null;
  bestBandSkill?: string | null;
}

function recordOfNumbers(input: unknown): Record<string, number> | null {
  if (!input || typeof input !== "object") return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    const n = safeNumber(v, NaN);
    if (Number.isFinite(n)) out[k] = n;
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function parseSummary(res: unknown): AnalyticsSummary {
  const d = pickData(res);
  if (!d) {
    return {
      totalAttempts: null,
      totalStudyTimeMin: null,
      avgScore: null,
      currentStreak: null,
      testsBySkill: null,
      skillScores: null,
      bestBand: null,
      averageBand: null,
      bestBandSkill: null,
    };
  }
  const totalAttempts = safeNumber(d["totalAttempts"], NaN);
  const totalStudyTimeMin = safeNumber(d["totalStudyTimeMin"], NaN);
  const avgScore = safeNumber(d["avgScore"], NaN);
  const currentStreak = safeNumber(d["currentStreak"], NaN);
  return {
    totalAttempts: Number.isFinite(totalAttempts) ? totalAttempts : null,
    totalStudyTimeMin: Number.isFinite(totalStudyTimeMin) ? totalStudyTimeMin : null,
    avgScore: Number.isFinite(avgScore) ? avgScore : null,
    currentStreak: Number.isFinite(currentStreak) ? currentStreak : null,
    testsBySkill: recordOfNumbers(d["testsBySkill"]),
    skillScores: recordOfNumbers(d["skillScores"]),
    bestBand: nullableNumber(d["bestBand"]),
    averageBand: nullableNumber(d["averageBand"]),
    bestBandSkill: typeof d["bestBandSkill"] === "string" && d["bestBandSkill"].trim() ? d["bestBandSkill"].trim() : null,
  };
}

export interface ScoreTrendPoint {
  date: string;
  /** Percent 0–100 (ScaledScore). */
  avgScore: number;
  testCount?: number;
  skill?: string;
}

export interface TrendSeries {
  skill: TrendSkillKey;
  points: Array<{ date: string; avgScore: number; testCount: number }>;
}

/** Shape A: flat array of points. Shape B: per-skill series. */
export function parseTrend(res: unknown): TrendSeries[] {
  if (!res || typeof res !== "object") return [];
  const outer = res as Record<string, unknown>;
  const innerData = (outer.data as { data?: unknown } | undefined)?.data;
  const d = (innerData ?? outer.data) as unknown;
  if (!d) return [];

  const candidateArrays: ScoreTrendPoint[][] = [];
  if (Array.isArray(d)) {
    candidateArrays.push(d as unknown as ScoreTrendPoint[]);
  }
  if (d && typeof d === "object") {
    const obj = d as Record<string, unknown>;
    for (const k of ["points", "data", "trend"]) {
      if (Array.isArray(obj[k])) {
        candidateArrays.push(obj[k] as unknown as ScoreTrendPoint[]);
      }
    }
  }

  const perSkill: Partial<Record<SkillKey, ScoreTrendPoint[]>> = {};
  if (d && typeof d === "object") {
    const obj = d as Record<string, unknown>;
    if (
      obj["reading"] ||
      obj["listening"] ||
      obj["writing"] ||
      obj["speaking"]
    ) {
      (["reading", "listening", "writing", "speaking"] as SkillKey[]).forEach(
        (k) => {
          if (Array.isArray(obj[k])) {
            perSkill[k] = obj[k] as unknown as ScoreTrendPoint[];
          }
        },
      );
    }
  }

  const out: TrendSeries[] = [];
  const seen = new Set<string>();

  for (const list of candidateArrays) {
    const grouped: Partial<Record<TrendSkillKey, ScoreTrendPoint[]>> = {};
    for (const pt of list) {
      const skill: TrendSkillKey = normaliseSkill(pt.skill) ?? "overall";
      grouped[skill] = grouped[skill] ?? [];
      grouped[skill]!.push(pt);
    }
    for (const [k, pts] of Object.entries(grouped)) {
      if (!pts) continue;
      const key = `${k}-${pts.length}-${pts[0]?.date ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        skill: k as TrendSkillKey,
        points: pts
          .filter(
            (p) =>
              p.date != null &&
              typeof p.avgScore === "number" &&
              Number.isFinite(p.avgScore),
          )
          .map((p) => ({
            date: String(p.date),
            avgScore: Number(p.avgScore),
            testCount: Math.max(0, safeNumber(p.testCount, 1)),
          })),
      });
    }
  }

  for (const [k, pts] of Object.entries(perSkill)) {
    if (!pts) continue;
    out.push({
      skill: k as TrendSkillKey,
      points: pts
        .filter(
          (p) =>
            p.date != null &&
            typeof p.avgScore === "number" &&
            Number.isFinite(p.avgScore),
        )
        .map((p) => ({
          date: String(p.date),
          avgScore: Number(p.avgScore),
          testCount: Math.max(0, safeNumber(p.testCount, 1)),
        })),
    });
  }

  // De-dup by skill, keep longest.
  const bySkill = new Map<TrendSkillKey, TrendSeries>();
  for (const s of out) {
    const existing = bySkill.get(s.skill);
    if (!existing || existing.points.length < s.points.length) {
      bySkill.set(s.skill, s);
    }
  }
  return Array.from(bySkill.values()).sort((a, b) =>
    a.skill.localeCompare(b.skill),
  );
}

export interface SkillProvenance {
  skill: string;
  band: number | null;
  ewmaMastery: number;
  weightedSamples: number;
  scorerProvenance: string | null;
}

export interface PredictedBandData {
  overallBand: number;
  confidence: string;
  readingBand: number | null;
  listeningBand: number | null;
  writingBand: number | null;
  speakingBand: number | null;
  sampleSize: number | null;
  latestAttemptDate: string | null;
  scorerProvenance?: string | null;
  skillProvenance?: SkillProvenance[];
}

function parseSkillProvenance(raw: unknown): SkillProvenance[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SkillProvenance[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const skill = safeString(o["skill"], "").toUpperCase();
    if (!skill) continue;
    out.push({
      skill,
      band: nullableNumber(o["band"]),
      ewmaMastery: safeNumber(o["ewmaMastery"], 0),
      weightedSamples: safeNumber(o["weightedSamples"], 0),
      scorerProvenance: safeString(o["scorerProvenance"], "") || null,
    });
  }
  return out.length > 0 ? out : undefined;
}

function buildPredicted(obj: Record<string, unknown>): PredictedBandData | null {
  const overall = safeNumber(obj["overallBand"], NaN);
  if (!Number.isFinite(overall)) return null;
  return {
    overallBand: overall,
    confidence: safeString(obj["confidence"], ""),
    readingBand: nullableNumber(obj["readingBand"]),
    listeningBand: nullableNumber(obj["listeningBand"]),
    writingBand: nullableNumber(obj["writingBand"]),
    speakingBand: nullableNumber(obj["speakingBand"]),
    sampleSize: nullableNumber(obj["sampleSize"]),
    latestAttemptDate: safeString(obj["latestAttemptDate"], "") || null,
    scorerProvenance: safeString(obj["scorerProvenance"], "") || null,
    skillProvenance: parseSkillProvenance(obj["skillProvenance"]),
  };
}

export function parsePredicted(res: unknown): PredictedBandData | null {
  if (!res || typeof res !== "object") return null;
  const outer = res as Record<string, unknown>;
  const d = outer.data;
  if (!d || typeof d !== "object") return null;
  const top = d as Record<string, unknown>;

  if (top["isSuccess"] === true && top["data"] && typeof top["data"] === "object") {
    const parsed = buildPredicted(top["data"] as Record<string, unknown>);
    if (parsed) return parsed;
  }
  return buildPredicted(top);
}

export interface QuestionTypeAccuracy {
  type: string;
  accuracy: number;
  totalQuestions: number | null;
  correctAnswers: number | null;
  skill?: string | null;
  measurementKind?: "objective_accuracy" | "diagnostic_mastery";
  sampleCount?: number | null;
}

export interface StrengthsWeaknesses {
  strengths: QuestionTypeAccuracy[];
  weaknesses: QuestionTypeAccuracy[];
}

export function parseStrengths(res: unknown): StrengthsWeaknesses {
  const d = pickData(res);
  if (!d) return { strengths: [], weaknesses: [] };
  return {
    strengths: normaliseQuestionTypes(d["strengths"]),
    weaknesses: normaliseQuestionTypes(d["weaknesses"]),
  };
}

function normaliseQuestionTypes(input: unknown): QuestionTypeAccuracy[] {
  if (!Array.isArray(input)) return [];
  const out: QuestionTypeAccuracy[] = [];
  for (const it of input) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const type = safeString(o["type"], "");
    if (!type) continue;
    const rawSkill = safeString(o["skill"], "").trim().toUpperCase();
    out.push({
      type,
      accuracy: safeNumber(o["accuracy"], 0),
      totalQuestions: o["totalQuestions"] == null ? null : safeNumber(o["totalQuestions"], 0),
      correctAnswers: o["correctAnswers"] == null ? null : safeNumber(o["correctAnswers"], 0),
      skill: rawSkill || null,
      measurementKind: o["measurementKind"] === "diagnostic_mastery" ? "diagnostic_mastery" : "objective_accuracy",
      sampleCount: o["sampleCount"] == null ? null : safeNumber(o["sampleCount"], 0),
    });
  }
  return out;
}

export interface WrongAnswer {
  answerId: string;
  questionId: string;
  questionContent: string;
  questionType: string;
  skill: string;
  userAnswer: string;
  correctAnswer: string;
  explanation?: string;
  attemptDate: string;
  examId: string;
  attemptId: string;
}

export function parseWrongAnswers(
  res: unknown,
): { items: WrongAnswer[]; total: number } {
  if (!res || typeof res !== "object") return { items: [], total: 0 };
  const outer = res as Record<string, unknown>;
  const data = outer.data;
  if (!data || typeof data !== "object") return { items: [], total: 0 };
  const inner = (data as Record<string, unknown>)["data"] ?? data;
  if (!inner || typeof inner !== "object") return { items: [], total: 0 };
  const obj = inner as Record<string, unknown>;
  const rawItems = obj["items"];
  const items: WrongAnswer[] = [];
  if (Array.isArray(rawItems)) {
    for (const it of rawItems as unknown[]) {
      if (!it || typeof it !== "object") continue;
      const o = it as Record<string, unknown>;
      const answerId = safeString(o["answerId"], "");
      if (!answerId) continue;
      items.push({
        answerId,
        questionId: safeString(o["questionId"], ""),
        questionContent: safeString(o["questionContent"], ""),
        questionType: safeString(o["questionType"], ""),
        skill: safeString(o["skill"], ""),
        userAnswer: safeString(o["userAnswer"], ""),
        correctAnswer: safeString(o["correctAnswer"], ""),
        explanation: safeString(o["explanation"], "") || undefined,
        attemptDate: safeString(o["attemptDate"], ""),
        examId: safeString(o["examId"], ""),
        attemptId: safeString(o["attemptId"], ""),
      });
    }
  }
  return { items, total: safeNumber(obj["total"], items.length) };
}

export interface Recommendation {
  examId: string;
  title: string;
  category: string;
  reasons: string[];
  relevanceScore: number;
  questionCount: number;
}

export function parseRecommendations(res: unknown): Recommendation[] {
  if (!res || typeof res !== "object") return [];
  const outer = res as Record<string, unknown>;
  const data = outer.data;
  if (!data || typeof data !== "object") return [];
  const obj = data as Record<string, unknown>;
  let list: unknown = null;
  if (Array.isArray(obj["recommendations"])) {
    list = obj["recommendations"];
  } else if (Array.isArray(data)) {
    list = data;
  } else if (
    obj["data"] &&
    typeof obj["data"] === "object" &&
    Array.isArray((obj["data"] as Record<string, unknown>)["recommendations"])
  ) {
    list = (obj["data"] as Record<string, unknown>)["recommendations"];
  }
  if (!Array.isArray(list)) return [];
  const out: Recommendation[] = [];
  for (const it of list as unknown[]) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const examId = safeString(o["examId"], "");
    if (!examId) continue;
    const reasons: string[] = [];
    if (Array.isArray(o["reasons"])) {
      for (const r of o["reasons"] as unknown[]) {
        if (typeof r === "string") reasons.push(r);
      }
    }
    out.push({
      examId,
      title: safeString(o["title"], ""),
      category: safeString(o["category"], ""),
      reasons,
      relevanceScore: safeNumber(o["relevanceScore"], 0),
      questionCount: safeNumber(o["questionCount"], 0),
    });
  }
  return out;
}

export interface AiInsight {
  type: "success" | "warning" | "danger" | "info";
  message: string;
  kind?: "summary" | "trend" | "focus" | "recommendation";
}

function parseInsightArray(list: unknown[]): AiInsight[] {
  const out: AiInsight[] = [];
  for (const it of list) {
    if (!it || typeof it !== "object") continue;
    const o = it as Record<string, unknown>;
    const message = safeString(o["message"], "");
    if (!message) continue;
    const rawType = safeString(o["type"], "info").toLowerCase();
    const type: AiInsight["type"] =
      rawType === "success" ||
      rawType === "warning" ||
      rawType === "danger"
        ? (rawType as AiInsight["type"])
        : "info";
    out.push({ type, message });
  }
  return out;
}

export function parseAiInsights(res: unknown): AiInsight[] {
  if (!res || typeof res !== "object") return [];
  const outer = res as Record<string, unknown>;
  const data = outer.data;
  if (!data || typeof data !== "object") return [];
  const obj = data as Record<string, unknown>;
  const inner =
    obj["data"] && typeof obj["data"] === "object"
      ? (obj["data"] as Record<string, unknown>)
      : obj;

  if (Array.isArray(inner["insights"])) {
    return parseInsightArray(inner["insights"]);
  }
  if (Array.isArray(obj["insights"])) {
    return parseInsightArray(obj["insights"]);
  }
  if (Array.isArray(data)) {
    return parseInsightArray(data);
  }

  // Real backend AiInsightsDto: { summary, trendAnalysis, recommendations, focusAreas }
  const out: AiInsight[] = [];
  const summary = safeString(inner["summary"], "").trim();
  if (summary) out.push({ type: "info", kind: "summary", message: summary });

  const trendAnalysis = safeString(inner["trendAnalysis"], "").trim();
  if (trendAnalysis) out.push({ type: "success", kind: "trend", message: trendAnalysis });

  if (Array.isArray(inner["focusAreas"])) {
    const areas = [...(inner["focusAreas"] as unknown[])]
      .filter((fa): fa is Record<string, unknown> => Boolean(fa && typeof fa === "object"))
      .sort((a, b) => safeNumber(a["priority"], 99) - safeNumber(b["priority"], 99));
    for (const fa of areas) {
      const skillKey = normaliseSkill(safeString(fa["skill"], ""));
      const skillName = skillKey
        ? SKILL_LABEL[skillKey]
        : safeString(fa["skill"], "").trim();
      const area = safeString(fa["area"], "").trim();
      const reason = safeString(fa["reason"], "").trim();
      const prefix = [skillName, area].filter(Boolean).join(" — ");
      const message = prefix && reason ? `${prefix}: ${reason}` : prefix || reason;
      if (message) out.push({ type: "warning", kind: "focus", message });
    }
  }

  if (Array.isArray(inner["recommendations"])) {
    for (const rec of inner["recommendations"] as unknown[]) {
      if (typeof rec === "string" && rec.trim()) {
        out.push({ type: "info", kind: "recommendation", message: rec.trim() });
      }
    }
  }

  return out;
}

export interface GamificationStats {
  currentStreak: number | null;
}

export function parseGamification(res: unknown): GamificationStats {
  if (!res || typeof res !== "object") return { currentStreak: null };
  const outer = res as Record<string, unknown>;
  const data = outer.data;
  if (!data || typeof data !== "object") return { currentStreak: null };
  const obj = data as Record<string, unknown>;
  const inner =
    obj["data"] && typeof obj["data"] === "object"
      ? (obj["data"] as Record<string, unknown>)
      : obj;
  const streak = safeNumber(inner["currentStreak"], NaN);
  return {
    currentStreak: Number.isFinite(streak) ? streak : null,
  };
}

export interface ActivityDay {
  date: string;
  count: number;
}

export function parseActivity(res: unknown): ActivityDay[] {
  if (!res || typeof res !== "object") return [];
  const outer = res as Record<string, unknown>;
  const data = outer.data;
  if (!data || typeof data !== "object") return [];
  const obj = data as Record<string, unknown>;
  const inner =
    obj["data"] && typeof obj["data"] === "object"
      ? (obj["data"] as Record<string, unknown>)
      : obj;

  // Backwards-compatible pre-aggregated `{ date, count }[]` shapes.
  const preAggregated =
    (Array.isArray(inner["days"]) ? inner["days"] : null) ??
    (Array.isArray(obj["days"]) ? obj["days"] : null) ??
    (Array.isArray(inner["activity"]) ? inner["activity"] : null) ??
    (Array.isArray(obj["activity"]) ? obj["activity"] : null);

  if (preAggregated) {
    const counts = new Map<string, number>();
    for (const it of preAggregated as unknown[]) {
      if (!it || typeof it !== "object") continue;
      const o = it as Record<string, unknown>;
      const date = isoToLocalDateKey(safeString(o["date"], ""));
      if (!date) continue;
      counts.set(date, (counts.get(date) ?? 0) + safeNumber(o["count"], 0));
    }
    return Array.from(counts.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  // Real backend shape: `res.data.data.activities` (RecentActivityDto[]).
  const rawActivities =
    (Array.isArray(inner["activities"]) ? inner["activities"] : null) ??
    (Array.isArray(obj["activities"]) ? obj["activities"] : null) ??
    (Array.isArray(data) ? data : null);

  if (!rawActivities) return [];

  // If a flat array already contains `{ date, count }` items, preserve them directly.
  if (
    rawActivities.length > 0 &&
    typeof rawActivities[0] === "object" &&
    rawActivities[0] !== null &&
    "count" in (rawActivities[0] as Record<string, unknown>)
  ) {
    const counts = new Map<string, number>();
    for (const it of rawActivities as unknown[]) {
      if (!it || typeof it !== "object") continue;
      const o = it as Record<string, unknown>;
      const date = isoToLocalDateKey(safeString(o["date"], ""));
      if (!date) continue;
      counts.set(date, (counts.get(date) ?? 0) + safeNumber(o["count"], 0));
    }
    return Array.from(counts.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  const counts = new Map<string, number>();
  for (const it of rawActivities as unknown[]) {
    if (!it || typeof it !== "object") continue;
    const rawDate = safeString((it as Record<string, unknown>)["date"], "");
    if (!rawDate) continue;
    const dayKey = isoToLocalDateKey(rawDate);
    if (!dayKey) continue;
    counts.set(dayKey, (counts.get(dayKey) ?? 0) + 1);
  }

  // Build a dense 91-day (13-week) local calendar window ending today so
  // ActivityCalendar renders active dates in their exact local calendar positions.
  const today = new Date();
  const days: ActivityDay[] = [];
  for (let i = 90; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const dateStr = toLocalDateKey(d);
    days.push({ date: dateStr, count: counts.get(dateStr) ?? 0 });
  }
  return days;
}
