/**
 * Client-side deterministic evaluators matching generation-harness/.generation/reading/evidence.ts,
 * verifier/psychometric-gates.ts, and verifier/repair-budget.ts (RFC 6902).
 */

export interface EvidenceSpan {
  start: number;
  end: number;
  quote: string;
  sourceId?: string;
  questionId?: string;
}

export interface VerifiedEvidenceSpan extends EvidenceSpan {
  questionIdx: number;
  valid: boolean;
  reason?: string;
}

export type PsychometricGateStatus = "PASS" | "FAIL" | "UNVERIFIED";

export interface PsychometricGateBadge {
  id: string;
  name: string;
  status: PsychometricGateStatus;
  summary: string;
  diagnostics: Array<{ code: string; message: string; questionIdx?: number }>;
}

export interface BlindSolverDiffFlag {
  questionIdx: number;
  questionId?: string;
  authorKey: string;
  blindStatus: "MATCH" | "DIFF" | "ABSTAINED" | "LEAK_RISK" | "UNVERIFIED";
  note: string;
}

export interface Rfc6902Operation {
  op: "replace" | "add" | "remove" | "test";
  path: string;
  value?: unknown;
}

function splitSurrogate(text: string, i: number): boolean {
  if (i <= 0 || i >= text.length) return false;
  const a = text.charCodeAt(i - 1);
  const b = text.charCodeAt(i);
  return a >= 0xd800 && a <= 0xdbff && b >= 0xdc00 && b <= 0xdfff;
}

export function parseEvidenceSpans(raw: unknown): EvidenceSpan[] {
  if (!raw) return [];
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  const arr = Array.isArray(obj) ? obj : [obj];
  const out: EvidenceSpan[] = [];
  for (const item of arr) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as { start?: unknown }).start === "number" &&
      typeof (item as { end?: unknown }).end === "number" &&
      typeof (item as { quote?: unknown }).quote === "string"
    ) {
      const span = item as EvidenceSpan;
      out.push({
        start: span.start,
        end: span.end,
        quote: span.quote,
        sourceId: span.sourceId,
        questionId: span.questionId,
      });
    }
  }
  return out;
}

export function verifyUtf16Spans(
  passage: string,
  items: Array<{ idx: number; evidence?: unknown; evidenceJson?: string | null }>
): VerifiedEvidenceSpan[] {
  const results: VerifiedEvidenceSpan[] = [];
  for (const item of items) {
    const spans = parseEvidenceSpans(item.evidence ?? item.evidenceJson);
    for (const span of spans) {
      const inBounds =
        Number.isInteger(span.start) &&
        Number.isInteger(span.end) &&
        span.start >= 0 &&
        span.start < span.end &&
        span.end <= passage.length &&
        !splitSurrogate(passage, span.start) &&
        !splitSurrogate(passage, span.end);

      if (!inBounds) {
        results.push({
          ...span,
          questionIdx: item.idx,
          valid: false,
          reason: "EVIDENCE_SPAN_INVALID: Out-of-bounds or split UTF-16 surrogate pair.",
        });
        continue;
      }

      const slice = passage.slice(span.start, span.end);
      if (slice !== span.quote) {
        results.push({
          ...span,
          questionIdx: item.idx,
          valid: false,
          reason: `EVIDENCE_SPAN_MISMATCH: Passage slice "${slice.slice(0, 40)}" != quote "${span.quote.slice(0, 40)}".`,
        });
        continue;
      }

      results.push({ ...span, questionIdx: item.idx, valid: true });
    }
  }
  return results;
}

function tokenizeWords(text: string): string[] {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function computeFkgl(text: string): { fkgl: number; estimatedCefr: string; words: number } {
  const sentences = Math.max(
    1,
    String(text || "")
      .split(/[.!?]+(?:\s|$)/)
      .filter((s) => s.trim().length > 0).length
  );
  const wordsArr = tokenizeWords(text);
  const words = Math.max(1, wordsArr.length);
  const syllables = wordsArr.reduce((sum, w) => sum + countSyllables(w), 0);
  const fkgl = Number((0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59).toFixed(2));
  const estimatedCefr = fkgl < 7.0 ? "B1" : fkgl < 10.5 ? "B2" : fkgl < 14.0 ? "C1" : "C2";
  return { fkgl, estimatedCefr, words };
}

export interface EvaluatableQuestion {
  id?: string;
  idx: number;
  type: string;
  difficulty?: number;
  promptMd?: string | null;
  explanationMd?: string | null;
  options?: Array<{ idx: number; contentMd: string; isCorrect?: boolean | null }>;
  blankAcceptTexts?: Record<string, string[] | null> | null;
  shortAnswerAcceptTexts?: string[] | null;
  matchPairs?: Record<string, string[] | null> | null;
  evidence?: unknown;
  evidenceJson?: string | null;
}

export function evaluateEightPsychometricGates(params: {
  passageMd: string;
  questions: EvaluatableQuestion[];
  ruleGates?: Record<string, { status: string; codes?: string[] }>;
  blindMatchRate?: number;
  abstainedCount?: number;
}): {
  gates: PsychometricGateBadge[];
  blindFlags: BlindSolverDiffFlag[];
} {
  const { passageMd, questions, ruleGates, blindMatchRate, abstainedCount } = params;

  // Gate 1: Passage Dependency
  const spans = verifyUtf16Spans(passageMd, questions);
  const invalidSpans = spans.filter((s) => !s.valid);
  const gate1: PsychometricGateBadge = {
    id: "GATE_1_PASSAGE_DEPENDENCY",
    name: "1. Passage Dependency",
    status:
      passageMd.trim().length === 0
        ? "UNVERIFIED"
        : invalidSpans.length > 0
        ? "FAIL"
        : spans.length > 0
        ? "PASS"
        : "UNVERIFIED",
    summary:
      spans.length > 0
        ? `${spans.length - invalidSpans.length}/${spans.length} UTF-16 spans verified`
        : "No explicit UTF-16 evidence spans attached",
    diagnostics: invalidSpans.map((s) => ({
      code: "EVIDENCE_SPAN_INVALID",
      message: s.reason || "Invalid evidence span",
      questionIdx: s.questionIdx,
    })),
  };

  // Gate 2: Cross-Family Blind Solver
  const gate2Status: PsychometricGateStatus =
    typeof blindMatchRate === "number"
      ? blindMatchRate >= 0.85 && (abstainedCount ?? 0) <= 1
        ? "PASS"
        : "FAIL"
      : ruleGates?.rules?.status === "PASS"
      ? "UNVERIFIED"
      : "UNVERIFIED";
  const gate2: PsychometricGateBadge = {
    id: "GATE_2_BLIND_SOLVER",
    name: "2. Blind Solver Parity",
    status: gate2Status,
    summary:
      typeof blindMatchRate === "number"
        ? `Match ${(blindMatchRate * 100).toFixed(0)}%, abstained ${abstainedCount ?? 0}`
        : "Blind cross-family solve pending live verifier receipt",
    diagnostics: [],
  };

  // Gate 3: Distractor Homogeneity
  const gate3Diags: PsychometricGateBadge["diagnostics"] = [];
  for (const q of questions) {
    const opts = q.options || [];
    if (opts.length >= 3) {
      const lengths = opts.map((o) => tokenizeWords(o.contentMd).length);
      const maxLen = Math.max(...lengths);
      const minLen = Math.max(1, Math.min(...lengths));
      if (maxLen / minLen > 4.5 && maxLen - minLen >= 10) {
        gate3Diags.push({
          code: "DISTRACTOR_LENGTH_SKEW",
          message: `Q${q.idx}: option word lengths range from ${minLen} to ${maxLen} words.`,
          questionIdx: q.idx,
        });
      }
      const normSet = new Set(opts.map((o) => o.contentMd.trim().toLowerCase()));
      if (normSet.size < opts.length) {
        gate3Diags.push({
          code: "DUPLICATE_OPTION",
          message: `Q${q.idx}: duplicate distractor text detected.`,
          questionIdx: q.idx,
        });
      }
    }
  }
  const gate3: PsychometricGateBadge = {
    id: "GATE_3_DISTRACTOR_HOMOGENEITY",
    name: "3. Distractor Homogeneity",
    status: questions.length === 0 ? "UNVERIFIED" : gate3Diags.length > 0 ? "FAIL" : "PASS",
    summary:
      gate3Diags.length > 0
        ? `${gate3Diags.length} distractor parity issue(s)`
        : "Option lengths & distinctness balanced",
    diagnostics: gate3Diags,
  };

  // Gate 4: Bloom Distribution
  const diffs = questions.map((q) => q.difficulty ?? 2);
  const uniqueDiffs = new Set(diffs);
  const gate4: PsychometricGateBadge = {
    id: "GATE_4_BLOOM_DISTRIBUTION",
    name: "4. Bloom Distribution",
    status:
      questions.length === 0
        ? "UNVERIFIED"
        : questions.length >= 4 && uniqueDiffs.size < 2
        ? "FAIL"
        : "PASS",
    summary: `${uniqueDiffs.size} difficulty band(s) across ${questions.length} item(s)`,
    diagnostics:
      questions.length >= 4 && uniqueDiffs.size < 2
        ? [{ code: "MONOTONIC_DIFFICULTY", message: "All items share identical difficulty level." }]
        : [],
  };

  // Gate 5: CEFR / FKGL Progression
  const fk = computeFkgl(passageMd);
  const gate5: PsychometricGateBadge = {
    id: "GATE_5_CEFR_FKGL",
    name: "5. CEFR / FKGL Level",
    status: passageMd.trim().length === 0 ? "UNVERIFIED" : fk.words >= 80 ? "PASS" : "FAIL",
    summary:
      passageMd.trim().length > 0
        ? `FKGL ${fk.fkgl} (${fk.estimatedCefr}, ${fk.words} words)`
        : "No passage text for readability check",
    diagnostics:
      passageMd.trim().length > 0 && fk.words < 80
        ? [{ code: "PASSAGE_TOO_SHORT", message: `Passage only ${fk.words} words.` }]
        : [],
  };

  // Gate 6: Key Balance
  const letterCounts: Record<string, number> = {};
  let mcqCount = 0;
  let keyedMcqCount = 0;
  for (const q of questions) {
    if (q.type === "MULTIPLE_CHOICE_SINGLE" && q.options && q.options.length >= 3) {
      mcqCount++;
      const corrIdx = q.options.findIndex((o) => o.isCorrect);
      if (corrIdx >= 0) {
        keyedMcqCount++;
        const key = String(corrIdx);
        letterCounts[key] = (letterCounts[key] ?? 0) + 1;
      }
    }
  }
  const hasKeys = keyedMcqCount > 0;
  const maxKeyShare =
    keyedMcqCount >= 4 ? Math.max(...Object.values(letterCounts), 0) / keyedMcqCount : 0;
  const gate6: PsychometricGateBadge = {
    id: "GATE_6_KEY_BALANCE",
    name: "6. Key Balance",
    status:
      mcqCount >= 4 && !hasKeys
        ? "UNVERIFIED"
        : keyedMcqCount < 4
        ? "PASS"
        : maxKeyShare > 0.65
        ? "FAIL"
        : "PASS",
    summary:
      mcqCount >= 4 && !hasKeys
        ? `${mcqCount} MCQs present (answer keys hidden in preview)`
        : keyedMcqCount >= 4
        ? `Max single-key share ${(maxKeyShare * 100).toFixed(0)}% across ${keyedMcqCount} MCQs`
        : `${keyedMcqCount} keyed MCQ(s) checked`,
    diagnostics:
      keyedMcqCount >= 4 && maxKeyShare > 0.65
        ? [{ code: "KEY_SKEW", message: `Single answer position exceeds 65% (${(maxKeyShare * 100).toFixed(0)}%).` }]
        : [],
  };

  // Gate 7: 8-gram Plagiarism Guard (internal passage/prompt verbatim copying check)
  const gate7Diags: PsychometricGateBadge["diagnostics"] = [];
  if (passageMd.trim().length > 0) {
    const pWords = tokenizeWords(passageMd);
    const p8 = new Set<string>();
    for (let i = 0; i <= pWords.length - 8; i++) p8.add(pWords.slice(i, i + 8).join(" "));
    for (const q of questions) {
      const qWords = tokenizeWords(q.promptMd || "");
      for (let i = 0; i <= qWords.length - 8; i++) {
        const gram = qWords.slice(i, i + 8).join(" ");
        if (p8.has(gram)) {
          gate7Diags.push({
            code: "VERBATIM_8GRAM_COPY",
            message: `Q${q.idx}: prompt copies 8+ verbatim words from passage ("${gram}").`,
            questionIdx: q.idx,
          });
          break;
        }
      }
    }
  }
  const gate7: PsychometricGateBadge = {
    id: "GATE_7_PLAGIARISM_GUARD",
    name: "7. 8-Gram Guard",
    status: questions.length === 0 ? "UNVERIFIED" : gate7Diags.length > 0 ? "FAIL" : "PASS",
    summary: gate7Diags.length > 0 ? `${gate7Diags.length} verbatim overlap(s)` : "No 8-gram stem copy detected",
    diagnostics: gate7Diags,
  };

  // Gate 8: Pedagogical Hygiene (absolute qualifiers & leakage)
  const gate8Diags: PsychometricGateBadge["diagnostics"] = [];
  const leakPattern = /\b(correct answer|answer key|isCorrect)\b/i;
  for (const q of questions) {
    if (leakPattern.test(q.promptMd || "")) {
      gate8Diags.push({
        code: "PROMPT_KEY_LEAK",
        message: `Q${q.idx}: prompt text contains answer-leakage phrasing.`,
        questionIdx: q.idx,
      });
    }
    if (!q.promptMd || !q.promptMd.trim()) {
      gate8Diags.push({
        code: "EMPTY_PROMPT",
        message: `Q${q.idx}: missing prompt text.`,
        questionIdx: q.idx,
      });
    }
  }
  const gate8: PsychometricGateBadge = {
    id: "GATE_8_PEDAGOGICAL_HYGIENE",
    name: "8. Pedagogical Hygiene",
    status: questions.length === 0 ? "UNVERIFIED" : gate8Diags.length > 0 ? "FAIL" : "PASS",
    summary: gate8Diags.length > 0 ? `${gate8Diags.length} hygiene flag(s)` : "Clean stems & zero key leaks",
    diagnostics: gate8Diags,
  };

  // Blind solver diff flags per question
  const blindFlags: BlindSolverDiffFlag[] = questions.map((q) => {
    const correctOpts = (q.options || []).filter((o) => o.isCorrect).map((o) => o.contentMd);
    const blankKeys = q.blankAcceptTexts
      ? Object.entries(q.blankAcceptTexts)
          .map(([k, v]) => `[${k}]: ${(v || []).join("/")}`)
          .join("; ")
      : "";
    const shortKeys = q.shortAnswerAcceptTexts ? q.shortAnswerAcceptTexts.join(" | ") : "";
    const matchKeys = q.matchPairs
      ? Object.entries(q.matchPairs)
          .map(([k, v]) => `${k}→${(v || [])[0] ?? ""}`)
          .join(", ")
      : "";
    const authorKey =
      correctOpts.join(", ") || blankKeys || shortKeys || matchKeys || "(no key set)";

    const hasLeak = leakPattern.test(q.promptMd || "");
    const hasEvidence = parseEvidenceSpans(q.evidence ?? q.evidenceJson).length > 0;
    const spanInvalid = invalidSpans.some((s) => s.questionIdx === q.idx);

    if (hasLeak) {
      return {
        questionIdx: q.idx,
        questionId: q.id,
        authorKey,
        blindStatus: "LEAK_RISK",
        note: "Prompt leaks key signal; blind solver invalid.",
      };
    }
    if (spanInvalid) {
      return {
        questionIdx: q.idx,
        questionId: q.id,
        authorKey,
        blindStatus: "DIFF",
        note: "UTF-16 evidence span mismatch against passage.",
      };
    }
    if (gate7Diags.some((d) => d.questionIdx === q.idx)) {
      return {
        questionIdx: q.idx,
        questionId: q.id,
        authorKey,
        blindStatus: "DIFF",
        note: "Verbatim 8-gram overlap with passage reduces discrimination.",
      };
    }
    if (!hasEvidence && passageMd.trim().length > 0) {
      return {
        questionIdx: q.idx,
        questionId: q.id,
        authorKey,
        blindStatus: "ABSTAINED",
        note: "No UTF-16 evidence span; requires reviewer verification.",
      };
    }
    return {
      questionIdx: q.idx,
      questionId: q.id,
      authorKey,
      blindStatus: hasEvidence ? "MATCH" : "UNVERIFIED",
      note: hasEvidence ? "Evidence span grounded & blind-safe." : "Pending evidence binding.",
    };
  });

  return {
    gates: [gate1, gate2, gate3, gate4, gate5, gate6, gate7, gate8],
    blindFlags,
  };
}

/**
 * Applies bounded RFC 6902 JSON Patch operations cleanly on a cloned object.
 */
export function applyRfc6902Patch<T>(doc: T, operations: Rfc6902Operation[]): T {
  const clone = JSON.parse(JSON.stringify(doc));
  for (const op of operations) {
    if (!op.path || !op.path.startsWith("/")) {
      throw new Error(`Invalid JSON Pointer path: ${op.path}`);
    }
    const segments = op.path
      .slice(1)
      .split("/")
      .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
    const last = segments.pop()!;
    let curr: any = clone;
    for (const seg of segments) {
      const idx = Array.isArray(curr) ? Number(seg) : seg;
      if (curr == null || !(idx in curr)) {
        throw new Error(`Path segment not found: ${op.path}`);
      }
      curr = curr[idx];
    }
    const targetKey = Array.isArray(curr) ? (last === "-" ? curr.length : Number(last)) : last;
    if (op.op === "replace" || op.op === "add") {
      curr[targetKey] = op.value;
    } else if (op.op === "remove") {
      if (Array.isArray(curr) && typeof targetKey === "number") {
        curr.splice(targetKey, 1);
      } else {
        delete curr[targetKey];
      }
    } else if (op.op === "test") {
      if (JSON.stringify(curr[targetKey]) !== JSON.stringify(op.value)) {
        throw new Error(`RFC 6902 test failed at ${op.path}`);
      }
    }
  }
  return clone as T;
}
