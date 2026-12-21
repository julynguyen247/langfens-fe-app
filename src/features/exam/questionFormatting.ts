import type { InternalDeliveryQuestion } from "./types";
import { COMPLETION_ANSWER_TYPES } from "./contract";

export interface WordLimitSpec {
  maxWords: number;
  label: string;
}

const WORD_NUMBER_MAP: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
};

export function normalizePromptNewlines(text?: string | null): string {
  return (text ?? "").replace(/\\n/g, "\n").trim();
}

export function countAnswerWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function extractWordLimit(text?: string | null): WordLimitSpec | null {
  if (!text) return null;
  const clean = text.replace(/\*\*/g, "");

  const noMore = clean.match(
    /\bNO\s+MORE\s+THAN\s+(ONE|TWO|THREE|FOUR|FIVE|\d+)\s+WORDS?(?:\s+AND\/OR\s+A\s+NUMBER)?/i
  );
  if (noMore) {
    const rawNum = noMore[1].toLowerCase();
    const n = WORD_NUMBER_MAP[rawNum] ?? Number(rawNum);
    const hasNumber = /AND\/OR\s+A\s+NUMBER/i.test(noMore[0]);
    if (Number.isFinite(n) && n > 0) {
      return {
        maxWords: hasNumber ? n + 1 : n,
        label: noMore[0].toUpperCase().replace(/\s+/g, " "),
      };
    }
  }

  const exactOne = clean.match(/\bONE\s+WORD(?:\s+AND\/OR\s+A\s+NUMBER|\s+ONLY)\b/i);
  if (exactOne) {
    const hasNumber = /AND\/OR\s+A\s+NUMBER/i.test(exactOne[0]);
    return {
      maxWords: hasNumber ? 2 : 1,
      label: exactOne[0].toUpperCase().replace(/\s+/g, " "),
    };
  }

  return null;
}

/**
 * Separates a leading IELTS word-limit directive (e.g. "Write NO MORE THAN TWO WORDS.")
 * from the actual completion sentence/table when body content follows it.
 */
export function splitCompletionDirective(promptMd?: string | null): {
  directive: string | null;
  body: string;
} {
  const normalized = normalizePromptNewlines(promptMd);
  if (!normalized) return { directive: null, body: "" };

  const paragraphs = normalized.split(/\n{2,}/);
  if (paragraphs.length > 1) {
    const firstPlain = paragraphs[0].replace(/\*\*/g, "").trim();
    if (
      extractWordLimit(firstPlain) &&
      !/\[\d+\]/.test(firstPlain) &&
      !firstPlain.startsWith("|")
    ) {
      return {
        directive: firstPlain,
        body: paragraphs.slice(1).join("\n\n").trim(),
      };
    }
  }

  const lines = normalized.split("\n");
  if (lines.length > 1) {
    const firstPlain = lines[0].replace(/\*\*/g, "").trim();
    if (
      extractWordLimit(firstPlain) &&
      !/\[\d+\]/.test(firstPlain) &&
      !firstPlain.startsWith("|")
    ) {
      return {
        directive: firstPlain,
        body: lines.slice(1).join("\n").trim(),
      };
    }
  }

  const inlineMatch = normalized.match(
    /^((?:Complete\s+the\s+\w+\.\s*)?(?:Write|Choose|Use)\s+(?:\*\*)?(?:NO\s+MORE\s+THAN\s+(?:ONE|TWO|THREE|FOUR|\d+)\s+WORDS?(?:\s+AND\/OR\s+A\s+NUMBER)?|ONE\s+WORD(?:\s+ONLY|\s+AND\/OR\s+A\s+NUMBER)?)(?:\*\*)?(?:\s+from\s+the\s+(?:passage|text))?\.?)\s+(.+)$/i
  );
  if (inlineMatch && /\[\d+\]/.test(inlineMatch[2])) {
    return {
      directive: inlineMatch[1].replace(/\*\*/g, "").trim(),
      body: inlineMatch[2].trim(),
    };
  }

  return { directive: null, body: normalized };
}

/**
 * Keeps only concise intro instructions for Matching questions so QuestionPanel
 * does not duplicate the choice pool or numbered target statements that
 * MatchingCard already renders interactively.
 */
export function extractMatchingIntro(promptMd?: string | null): string {
  const lines = normalizePromptNewlines(promptMd).split("\n");
  const kept: string[] = [];
  let inListBlock = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (kept.length > 0 && kept[kept.length - 1] !== "") kept.push("");
      continue;
    }
    if (
      /^(?:List\s+of\s+|Questions?\s+\d+|Available\s+|Options?:|Categories?:|Headings?:|Endings?:|Features?:)/i.test(
        line
      )
    ) {
      inListBlock = true;
      continue;
    }
    if (
      /^\d+[.)]\s+/.test(line) ||
      /^[A-Z](?:[.)]|\s*[—–-])\s+/.test(line) ||
      /^(?:x|ix|iv|v?i{1,3})[.)]\s+/i.test(line)
    ) {
      inListBlock = true;
      continue;
    }
    if (!inListBlock) {
      kept.push(rawLine);
    }
  }

  return kept.join("\n").trim();
}

export function hasInlineCompletionPrompt(
  q: Pick<InternalDeliveryQuestion, "type" | "promptMd">
): boolean {
  if (!COMPLETION_ANSWER_TYPES.has(q.type)) return false;
  return /\[\d+\]/.test(q.promptMd ?? "");
}

export interface ParsedOptionLabel {
  badge: string;
  separator: string;
  body: string;
  derivedBadge: boolean;
}

/**
 * Splits a leading "A. Text" / "B) Text" / "i. Text" marker into badge + separator + body.
 * Rendering badge + sr-only separator + body keeps button.textContent identical to contentMd.
 */
export function parseOptionLabel(
  contentMd: string | undefined | null,
  fallbackIndex: number
): ParsedOptionLabel {
  const raw = contentMd ?? "";
  const match = raw.match(/^([A-Z]|[ivxlcdm]{1,4})([.)]\s+)([\s\S]*)$/i);
  if (match && match[3].trim().length > 0) {
    return {
      badge: match[1],
      separator: match[2],
      body: match[3],
      derivedBadge: false,
    };
  }
  const letter = String.fromCharCode(65 + (fallbackIndex % 26));
  return {
    badge: letter,
    separator: "",
    body: raw,
    derivedBadge: true,
  };
}

export type GrammarTaskKind =
  | "MULTIPLE_CHOICE"
  | "GAP_FILL"
  | "ERROR_CORRECTION"
  | "SENTENCE_TRANSFORMATION"
  | "SHORT_ANSWER";

export interface GrammarPromptParts {
  kind: GrammarTaskKind;
  badge: string;
  cue: string | null;
  sentence: string;
}

export function parseGrammarPrompt(
  q: Pick<InternalDeliveryQuestion, "type" | "promptMd" | "idx" | "displayIdx">
): GrammarPromptParts {
  const number = q.displayIdx ?? q.idx;
  const raw = normalizePromptNewlines(q.promptMd).replace(
    new RegExp(`^${number}[.)][ \\t]+`),
    ""
  );

  let kind: GrammarTaskKind = "SHORT_ANSWER";
  let badge = "Grammar";
  if (q.type === "MULTIPLE_CHOICE_SINGLE" || q.type === "MULTIPLE_CHOICE_MULTIPLE") {
    kind = "MULTIPLE_CHOICE";
    badge = "Multiple Choice";
  } else if (COMPLETION_ANSWER_TYPES.has(q.type)) {
    kind = "GAP_FILL";
    badge = "Gap Fill";
  } else if (/^(?:Correct|Fix|Edit|Spot|(?:Find|Identify|Locate)\s+and\s+(?:correct|fix))\b/i.test(raw)) {
    kind = "ERROR_CORRECTION";
    badge = "Error Correction";
  } else if (/^(?:Rewrite|Transform|Combine|Paraphrase|Rephrase)\b/i.test(raw)) {
    kind = "SENTENCE_TRANSFORMATION";
    badge = "Sentence Transformation";
  }

  const colonMatch = raw.match(
    /^((?:Select|Choose|Complete|Correct|Fix|Edit|Spot|Find|Identify|Locate|Rewrite|Transform|Combine|Paraphrase|Rephrase|Fill)[^:\n]{3,90}):\s+([\s\S]+)$/i
  );
  if (colonMatch) {
    return {
      kind,
      badge,
      cue: colonMatch[1].trim(),
      sentence: colonMatch[2].trim(),
    };
  }

  return { kind, badge, cue: null, sentence: raw };
}
