import {
  type TrendSeries,
  type TrendSkillKey,
} from "../_components/ScoreTrendChart";
import {
  normaliseSkill,
  normaliseStatus,
  scaledPercentToIeltsBand,
  type AttemptRecord,
  type AttemptSkillKey,
  type SkillKey,
} from "@/lib/attemptDisplay";

// ---------------------------------------------------------------------------
// Response parsers — defensive over multiple backend shapes.
// ---------------------------------------------------------------------------

function pickItems(res: unknown): unknown[] {
  if (!res || typeof res !== "object") return [];
  const r = res as Record<string, unknown>;
  const innerData = (r.data as { data?: unknown } | undefined)?.data;
  const d = innerData ?? r.data;
  if (Array.isArray(d)) return d;
  if (d && typeof d === "object") {
    const obj = d as Record<string, unknown>;
    for (const k of ["items", "data", "result"]) {
      if (Array.isArray(obj[k])) return obj[k] as unknown[];
    }
  }
  return [];
}

function numField(o: unknown, ...keys: string[]): number | null {
  for (const k of keys) {
    if (!o || typeof o !== "object") continue;
    const v = (o as Record<string, unknown>)[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

function positiveNum(v: number | null): number | null {
  return v != null && v > 0 ? v : null;
}

function strField(o: unknown, ...keys: string[]): string | null {
  for (const k of keys) {
    if (!o || typeof o !== "object") continue;
    const v = (o as Record<string, unknown>)[k];
    if (typeof v === "string") return v;
  }
  return null;
}

function examTypeField(o: unknown): string | number | null {
  if (!o || typeof o !== "object") return null;
  const v = (o as Record<string, unknown>)["examType"];
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) return v;
  return strField(o, "level");
}

function idField(o: unknown): string {
  for (const k of ["id", "attemptId", "submissionId", "_id"]) {
    if (!o || typeof o !== "object") continue;
    const v = (o as Record<string, unknown>)[k];
    if (typeof v === "string" || typeof v === "number") return String(v);
  }
  return "";
}

function listeningPercentToIeltsBand(pct: number): number {
  const raw40 = Math.round((Math.max(0, Math.min(100, pct)) / 100) * 40);
  if (raw40 >= 39) return 9.0;
  if (raw40 >= 37) return 8.5;
  if (raw40 >= 35) return 8.0;
  if (raw40 >= 32) return 7.5;
  if (raw40 >= 30) return 7.0;
  if (raw40 >= 26) return 6.5;
  if (raw40 >= 23) return 6.0;
  if (raw40 >= 18) return 5.5;
  if (raw40 >= 16) return 5.0;
  if (raw40 >= 13) return 4.5;
  if (raw40 >= 11) return 4.0;
  if (raw40 >= 8) return 3.5;
  if (raw40 >= 6) return 3.0;
  if (raw40 >= 4) return 2.5;
  if (raw40 >= 1) return 2.0;
  return 0.0;
}

export function parseReading(res: unknown): AttemptRecord[] {
  return pickItems(res).map((item) => {
    const rawTitle = strField(item, "title", "examTitle");
    const rawSkill = strField(item, "skill")?.trim().toUpperCase() ?? null;
    const rawCategory = strField(item, "category")?.trim().toUpperCase() ?? null;
    const placementBand = numField(item, "placementBand");
    const placementLevel = strField(item, "placementLevel")?.trim() || null;
    const isPlacement =
      rawSkill === "PLACEMENT" ||
      rawCategory === "PLACEMENT" ||
      placementBand != null ||
      placementLevel != null ||
      Boolean(rawTitle && rawTitle.toLowerCase().includes("placement"));

    const inferredSkill: AttemptSkillKey = isPlacement
      ? "placement"
      : normaliseSkill(rawSkill) ??
        normaliseSkill(rawCategory) ??
        (rawTitle?.toLowerCase().includes("listening") ? "listening" : "reading");
    const status = strField(item, "status") ?? "GRADED";
    const statusKey = normaliseStatus(status).key;

    const explicitBand = numField(item, "ieltsBand", "bandScore");
    const scorePct = numField(item, "scorePct", "scaledScore", "score");
    // For placement attempts, prefer authoritative placementBand (including 0) over Reading curve conversion.
    const bandScore =
      inferredSkill === "placement"
        ? statusKey === "in_progress"
          ? null
          : (placementBand ??
            explicitBand ??
            (scorePct != null ? scaledPercentToIeltsBand(scorePct) : null))
        : explicitBand ??
          (scorePct != null && statusKey !== "in_progress"
            ? inferredSkill === "listening"
              ? listeningPercentToIeltsBand(scorePct)
              : scaledPercentToIeltsBand(scorePct)
            : null);

    const parsedExamType =
      inferredSkill === "placement"
        ? null
        : (examTypeField(item) ?? (rawSkill === "GRAMMAR" ? rawSkill : null));

    return {
      id: idField(item),
      skill: inferredSkill,
      examTitle:
        rawTitle ??
        (inferredSkill === "placement"
          ? "IELTS Placement Test"
          : inferredSkill === "listening"
            ? "IELTS Listening"
            : "IELTS Reading"),
      status,
      bandScore,
      placementBand: inferredSkill === "placement" ? placementBand : null,
      placementLevel: inferredSkill === "placement" ? placementLevel : null,
      correctCount: numField(item, "correctCount", "correct"),
      totalQuestions: numField(item, "totalQuestions", "totalPoints"),
      finishedAt: strField(item, "submittedAt", "finishedAt", "gradedAt"),
      startedAt: strField(item, "startedAt"),
      examType: parsedExamType,
      level: placementLevel ?? strField(item, "level"),
      timeSpentSeconds: numField(
        item,
        "timeSpentSeconds",
        "timeSpentSec",
        "elapsedSec"
      ),
    };
  });
}

export function parseWriting(res: unknown): AttemptRecord[] {
  return pickItems(res).map((item) => {
    const overallBand = positiveNum(numField(item, "overallBand", "bandScore"));
    const writingBand = positiveNum(numField(item, "writingBand"));
    const isGraded = overallBand != null || writingBand != null;
    const rawStatus = strField(item, "status");
    const status = isGraded
      ? (rawStatus ?? "GRADED")
      : rawStatus && normaliseStatus(rawStatus).key !== "graded"
        ? rawStatus
        : "SUBMITTED";

    return {
      id: idField(item),
      skill: "writing" as SkillKey,
      examTitle: strField(item, "title", "examTitle") ?? "Writing task",
      status,
      bandScore: overallBand,
      overallBand,
      writingBand,
      finishedAt: strField(item, "submittedAt", "gradedAt", "createdAt"),
      startedAt: strField(item, "startedAt"),
      examType: examTypeField(item),
      level: strField(item, "level"),
      timeSpentSeconds: numField(item, "timeSpentSeconds"),
    };
  });
}

export function parseSpeaking(res: unknown): AttemptRecord[] {
  return pickItems(res).map((item) => {
    const overallBand = positiveNum(numField(item, "overallBand", "bandScore"));
    const speakingBand = positiveNum(numField(item, "speakingBand"));
    const isGraded = overallBand != null || speakingBand != null;
    const rawStatus = strField(item, "status");
    const status = isGraded
      ? (rawStatus ?? "GRADED")
      : rawStatus && normaliseStatus(rawStatus).key !== "graded"
        ? rawStatus
        : "SUBMITTED";

    return {
      id: idField(item),
      skill: "speaking" as SkillKey,
      examTitle: strField(item, "title", "examTitle") ?? "Speaking test",
      status,
      bandScore: overallBand,
      overallBand,
      speakingBand,
      finishedAt: strField(item, "submittedAt", "gradedAt", "createdAt"),
      startedAt: strField(item, "startedAt"),
      examType: examTypeField(item),
      level: strField(item, "level"),
      timeSpentSeconds: numField(item, "timeSpentSeconds"),
    };
  });
}

interface ScoreTrendRaw {
  date?: string;
  avgScore?: number;
  testCount?: number;
  skill?: string;
}

function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

export function parseTrend(res: unknown): TrendSeries[] {
  if (!res) return [];
  const outer = asObj(res);
  if (!outer) return [];
  const innerData = asObj(outer.data)?.data;
  const d = (innerData ?? outer.data) as unknown;
  if (!d) return [];

  // Shape A: array of points, optionally with `skill` per point.
  const candidateArrays: ScoreTrendRaw[][] = [];
  if (Array.isArray(d)) candidateArrays.push(d as unknown as ScoreTrendRaw[]);
  const dObj = asObj(d);
  if (dObj) {
    for (const k of ["points", "data", "trend"]) {
      if (Array.isArray(dObj[k])) {
        candidateArrays.push(dObj[k] as unknown as ScoreTrendRaw[]);
      }
    }
  }

  // Shape B: per-skill series: `{ reading: [...], listening: [...], ... }`.
  const perSkill: Partial<Record<SkillKey, ScoreTrendRaw[]>> = {};
  if (dObj && (dObj["reading"] || dObj["listening"] || dObj["writing"] || dObj["speaking"])) {
    (["reading", "listening", "writing", "speaking"] as SkillKey[]).forEach((k) => {
      if (Array.isArray(dObj[k])) {
        perSkill[k] = dObj[k] as unknown as ScoreTrendRaw[];
      }
    });
  }

  const out: TrendSeries[] = [];
  const seen = new Set<string>();

  for (const list of candidateArrays) {
    const grouped: Partial<Record<TrendSkillKey, ScoreTrendRaw[]>> = {};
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
          .filter((p) => p.date != null && typeof p.avgScore === "number")
          .map((p) => ({ date: String(p.date), avgScore: Number(p.avgScore) })),
      });
    }
  }

  for (const [k, pts] of Object.entries(perSkill)) {
    if (!pts) continue;
    out.push({
      skill: k as TrendSkillKey,
      points: pts
        .filter((p) => p.date != null && typeof p.avgScore === "number")
        .map((p) => ({ date: String(p.date), avgScore: Number(p.avgScore) })),
    });
  }

  // Dedup series by skill — keep the longest one.
  const bySkill = new Map<TrendSkillKey, TrendSeries>();
  for (const s of out) {
    const existing = bySkill.get(s.skill);
    if (!existing || existing.points.length < s.points.length) {
      bySkill.set(s.skill, s);
    }
  }
  return Array.from(bySkill.values()).sort((a, b) =>
    a.skill.localeCompare(b.skill)
  );
}

export function parseSummary(res: unknown): { totalAttempts: number | null } {
  const outer = asObj(res);
  if (!outer) return { totalAttempts: null };
  const innerData = asObj(outer.data)?.data;
  const d = (innerData ?? outer.data) as unknown;
  if (!d) return { totalAttempts: null };
  const obj = asObj(d);
  if (!obj) return { totalAttempts: null };
  return {
    totalAttempts: numField(obj, "totalAttempts", "total"),
  };
}

export function parsePredicted(res: unknown): number | null {
  const outer = asObj(res);
  if (!outer) return null;
  const d = outer.data;
  if (d == null) return null;
  const top = asObj(d);
  if (!top) return null;
  if (top["isSuccess"] === true && top["data"]) {
    const inner = asObj(top["data"]);
    if (inner) {
      const band = numField(inner, "overallBand", "predictedBand");
      if (band != null) return band;
    }
  }
  return numField(top, "overallBand", "predictedBand");
}
