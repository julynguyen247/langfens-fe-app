import { QUESTION_TYPE_LABELS, SKILL_LABELS } from "./constants";
import type { WrongAnswer, WrongAnswersResult } from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuidLike = (s: unknown) => typeof s === "string" && UUID_RE.test(s.trim());

function naturalKeySort(a: string, b: string): number {
  const numA = /(\d+)$/.exec(a);
  const numB = /(\d+)$/.exec(b);
  if (numA && numB) {
    const diff = Number(numA[1]) - Number(numB[1]);
    if (diff !== 0) return diff;
  } else if (numA) {
    return -1;
  } else if (numB) {
    return 1;
  }
  return a.localeCompare(b);
}

function stringifyJsonLeaf(value: unknown): string {
  if (typeof value === "string") {
    const t = value.trim();
    if (!t) return "";
    return isUuidLike(t) ? "Option selected" : t;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(stringifyJsonLeaf).filter(Boolean).join(", ");
  }
  return "";
}

export function formatUserAnswer(raw: string | undefined | null): string {
  if (!raw || !raw.trim()) {
    return "Not answered";
  }
  const trimmed = raw.trim();
  if (isUuidLike(trimmed)) {
    return "Option selected";
  }

  // Unwrap JSON object answers (e.g. {"1":"erosion"} or {"1":"solar","2":"wind"})
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const entries = Object.entries(parsed as Record<string, unknown>)
          .sort(([a], [b]) => naturalKeySort(a, b))
          .map(([k, v]) => [k, stringifyJsonLeaf(v)] as const)
          .filter(([, v]) => v.length > 0);
        if (entries.length === 0) return "Not answered";
        if (entries.length === 1) return entries[0][1];
        return entries.map(([k, v]) => `${k}: ${v}`).join("; ");
      }
    } catch {
      // fall through to raw text
    }
  }

  // Unwrap JSON array answers (e.g. ["step-a","step-b"])
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const items = parsed.map(stringifyJsonLeaf).filter(Boolean);
        if (items.length === 0) return "Not answered";
        return items.join(" → ");
      }
    } catch {
      // fall through to raw text
    }
  }

  return trimmed;
}

export function formatSkillLabel(skill: string | undefined | null): string {
  if (!skill || !skill.trim()) return "—";
  const upper = skill.trim().toUpperCase();
  return (
    SKILL_LABELS[upper] ||
    upper
      .split(/[_\s-]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(" ")
  );
}

export function formatCorrectAnswer(raw: string | undefined, questionType: string): string {
  if (!raw || raw.trim() === "") {
    return "(No answer key)";
  }

  let clean = String(raw).trim();
  if (!clean.includes("; ")) {
    clean = clean
      .replace(/^(feature|blank|label|heading|item|q|answer|key)[-_]?\d*:\s*/gi, "")
      .trim();
  }

  if (clean.includes(" / ")) {
    clean = clean.split(" / ")[0].trim();
  }

  if (/^([A-Za-z0-9]+)\/\1$/i.test(clean)) {
    clean = clean.split("/")[0].trim();
  }

  const type = questionType.toUpperCase();
  // Only prefix bare Roman numerals on Matching Headings when full heading text wasn't resolved;
  // never blindly prefix "Paragraph " onto Matching Features/Endings/Classification keys.
  if (type === "MATCHING_HEADING" && /^[ivx]+$/i.test(clean)) {
    return `Heading ${clean}`;
  }

  return clean || "(No answer key)";
}

/** Clean raw Markdown (especially GFM table pipes) for single/two-line card previews. */
export function formatPromptPreview(md: string | undefined | null): string {
  if (!md || !md.trim()) return "";
  const lines = md
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      // Drop Markdown table divider rows like | --- | :---: | --- |
      if (/^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(line)) return false;
      return true;
    })
    .map((line) => {
      if (line.includes("|")) {
        const cells = line
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim())
          .filter(Boolean);
        return cells.join(" · ");
      }
      return line;
    });

  return lines
    .join(" ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(\*\*|__|\*|_|`)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatQuestionType(type: string): string {
  return QUESTION_TYPE_LABELS[type] || type.split("_").map(w => w.charAt(0) + w.slice(1).toLowerCase()).join(" ");
}

function parseRagFeedback(raw: unknown): WrongAnswer["ragFeedback"] {
  if (!raw) return undefined;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object"
        ? (parsed as WrongAnswer["ragFeedback"])
        : undefined;
    } catch {
      return undefined;
    }
  }
  return typeof raw === "object" ? (raw as WrongAnswer["ragFeedback"]) : undefined;
}

export function normaliseWrongAnswers(value: unknown): WrongAnswersResult {
  if (!value || typeof value !== "object") {
    return { items: [], total: 0, page: 1, pageSize: 20, statsByType: {} };
  }

  const record = value as Record<string, unknown>;
  const items = Array.isArray(record.items)
    ? (record.items as Array<WrongAnswer & { ragFeedbackJson?: unknown }>).map((item) => ({
        ...item,
        ragFeedback: parseRagFeedback(item.ragFeedback ?? item.ragFeedbackJson),
      }))
    : [];
  const numberOr = (input: unknown, fallback: number) =>
    typeof input === "number" && Number.isFinite(input) ? input : fallback;

  return {
    items,
    total: numberOr(record.total, items.length),
    page: numberOr(record.page, 1),
    pageSize: numberOr(record.pageSize, 20),
    statsByType:
      record.statsByType && typeof record.statsByType === "object" && !Array.isArray(record.statsByType)
        ? (record.statsByType as Record<string, number>)
        : {},
  };
}
