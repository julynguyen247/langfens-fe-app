import type { AssistantCitation } from "@/services/assistant";

export type FormattedStudyReference = {
  category: string;
  excerpt: string;
};

const CATEGORY_PREFIXES: Array<[RegExp, string]> = [
  [/^gram(?:mar)?[-_]/i, "Grammar"],
  [/^(?:speak(?:ing)?|spk)[-_]/i, "Speaking"],
  [/^pron(?:unciation)?[-_]/i, "Pronunciation"],
  [/^(?:writ(?:ing)?|wrt|k1)[-_]/i, "Writing"],
  [/^read(?:ing)?[-_]/i, "Reading"],
  [/^list(?:en(?:ing)?)?[-_]/i, "Listening"],
  [/^vocab(?:ulary)?[-_]/i, "Vocabulary"],
];

const SENTENCE_FINAL_TWO_LETTER = new Set([
  "be",
  "do",
  "go",
  "in",
  "it",
  "me",
  "no",
  "on",
  "so",
  "up",
  "us",
]);

const TOOL_LABELS: Record<string, string> = {
  get_learner_weaknesses: "Reviewed your weak areas",
  get_study_plan: "Checked your study plan",
  update_study_plan: "Updated your study plan",
  create_study_plan: "Created your study plan",
  get_recent_attempts: "Reviewed recent tests",
  save_vocabulary: "Saved vocabulary",
  add_flashcard: "Saved vocabulary",
  create_sm2_flashcard: "Saved flashcard",
  query_rag_kb: "Searched IELTS study guides",
  explain_attempt_item: "Reviewed test question",
  get_writing_submission: "Reviewed your writing essay",
  get_pronunciation_summary: "Checked pronunciation summary",
  lookup_dictionary: "Looked up dictionary",
  launch_pronunciation_drill: "Prepared pronunciation drill",
  request_remedial_exercise: "Created practice exercise",
  update_study_focus: "Updated your study focus",
  manage_learner_memory: "Updated learning memory",
};

export function inferCitationCategory(
  id: string | number | null | undefined,
  rawExcerpt = ""
): string {
  const embedded = rawExcerpt.trim().match(/^\[([a-zA-Z0-9._:-]+)\]/);
  const candidates = [String(id ?? "").trim(), embedded?.[1] ?? ""].filter(Boolean);
  for (const candidate of candidates) {
    for (const [pattern, label] of CATEGORY_PREFIXES) {
      if (pattern.test(candidate)) return label;
    }
  }
  return "Study Guide";
}

function stripTrailingDangling(text: string): string {
  return text
    .replace(/(?:^|[\s(/])(?:'[^'\s]*|"[^"\s]*|\([^)\s]*)$/, "")
    .replace(/(?:\s*(?:→|->|\b(?:Error|Correction|Examples?)\s*:)\s*)+$/i, "")
    .replace(/[\s,;:/\-–—→(\[]+$/, "")
    .trim();
}

function finalizeTrimmed(text: string): string {
  const cleaned = stripTrailingDangling(text);
  if (!cleaned) return "";
  if (/[.!?…]$/.test(cleaned)) return cleaned;
  return `${cleaned}…`;
}

// ponytail: default maxLen=170 sits below backend's 180/200 hard slice so raw chops always snap to clean boundaries.
export function cleanCitationExcerpt(raw: string, maxLen = 170): string {
  let text = raw.replace(/\s+/g, " ").trim();
  // Strip any leading internal chunk IDs and raw score badges like `[gram-art-01] (54%)` or `(score=0.54)`.
  let prev = "";
  while (text !== prev) {
    prev = text;
    text = text
      .replace(/^\[[a-zA-Z0-9._:-]+\]\s*/, "")
      .replace(/^\((?:\d{1,3}%|score\s*=\s*[\d.]+)\)\s*/i, "")
      .trim();
  }
  if (!text) return "";

  if (text.length > maxLen) {
    const window = text.slice(0, maxLen + 1);
    const minSentenceIdx = Math.floor(maxLen * 0.45);
    let lastSentenceEnd = -1;
    for (const match of window.matchAll(/[.!?](?=\s|$)/g)) {
      if (
        typeof match.index === "number" &&
        match.index < maxLen &&
        match.index >= minSentenceIdx
      ) {
        lastSentenceEnd = match.index;
      }
    }
    if (lastSentenceEnd >= minSentenceIdx) {
      return window.slice(0, lastSentenceEnd + 1).trim();
    }
    const lastSpace = window.lastIndexOf(" ");
    const wordBound = lastSpace > 0 ? window.slice(0, lastSpace) : text.slice(0, maxLen);
    return finalizeTrimmed(wordBound);
  }

  if (/[.!?…]$/.test(text)) {
    return text;
  }

  // Handle already-truncated backend fragments (unclosed quote/paren or orphan 1-2 char trailing token).
  let trimmed = false;
  let candidate = text;

  const unclosedOpener = candidate.match(/(?:^|[\s(/])(?:'[^'\s]*|"[^"\s]*|\([^)\s]*)$/);
  if (unclosedOpener && typeof unclosedOpener.index === "number") {
    candidate = candidate.slice(0, unclosedOpener.index);
    trimmed = true;
  } else {
    const trailingToken = candidate.match(/\s+([a-zA-Z]{1,2})$/);
    if (trailingToken && typeof trailingToken.index === "number") {
      const token = trailingToken[1].toLowerCase();
      if (token.length === 1 || !SENTENCE_FINAL_TWO_LETTER.has(token)) {
        candidate = candidate.slice(0, trailingToken.index);
        trimmed = true;
      }
    } else if (/(?:→|->|\b(?:Error|Correction|Examples?)\s*:)\s*$/i.test(candidate)) {
      trimmed = true;
    }
  }

  return trimmed ? finalizeTrimmed(candidate) : candidate;
}

export function formatStudyReference(
  citation: Pick<AssistantCitation, "id" | "excerpt">,
  maxLen = 170
): FormattedStudyReference {
  const raw = typeof citation.excerpt === "string" ? citation.excerpt : "";
  return {
    category: inferCitationCategory(citation.id, raw),
    excerpt: cleanCitationExcerpt(raw, maxLen),
  };
}

export function formatToolLabel(toolName?: string | null): string {
  const key = (toolName ?? "").trim().toLowerCase();
  if (!key) return "Completed action";
  if (TOOL_LABELS[key]) return TOOL_LABELS[key];
  const spaced = key.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
