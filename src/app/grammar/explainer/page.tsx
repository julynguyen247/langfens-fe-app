"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatGrammarCategory } from "@/app/attempts/[attemptId]/components/grammar/GrammarExplainerCard";
import { WordDiff } from "@/app/attempts/[attemptId]/components/WordDiff";
import { cleanCitationExcerpt, inferCitationCategory } from "@/app/assistant/assistantFormat";
import { useGrammarAnalysis, type GrammarAnalysisRow } from "@/hooks/useGrammarAnalysis";
import type { GrammarExplainResponse } from "@/types/writing";
import { GRAMMAR_EXPLAIN_SEED_KEY } from "../_lib/grammarData";

const SAMPLE_PROMPTS: Array<{ label: string; hint: string; text: string }> = [
  {
    label: "Subject-verb & tense",
    hint: "Spot singular/plural verb agreement and present perfect tense mistakes",
    text: "The number of students who chooses remote courses have grown rapidly since last year.",
  },
  {
    label: "Stative verb & articles",
    hint: "Fix 'am agree' and missing or incorrect articles before nouns",
    text: "I am strongly agree that governments should provide a free public transport in big city.",
  },
  {
    label: "Prepositions & collocations",
    hint: "Check natural preposition pairings like 'effect on' and 'depend on'",
    text: "Traffic congestion has a serious effect to residents who depend of underground trains.",
  },
  {
    label: "Conditionals & passive",
    hint: "Fix if-clause verb forms and passive voice constructions",
    text: "If authorities invest more in solar panels, electricity bills would be reduce significantly.",
  },
];

const FALLBACK_EXAMPLES: Array<{ errorText: string; data: GrammarExplainResponse }> = [
  {
    errorText: "She go to the library every weekend.",
    data: {
      category: "subject-verb",
      correct_form: "She goes to the library every weekend.",
      rule_description: "Third-person singular subjects in the present simple require verb + -s/-es.",
      explanation:
        "Because 'she' is a singular third-person subject and 'every weekend' describes a regular habit, the main verb changes from base form 'go' to 'goes'.",
      examples: [
        "He studies English every evening.",
        "This policy reduces urban congestion.",
      ],
    },
  },
  {
    errorText: "I am agree with this opinion.",
    data: {
      category: "word-order",
      correct_form: "I agree with this opinion.",
      rule_description: "Use 'agree' as a main stative verb without an extra 'be' auxiliary.",
      explanation:
        "'Agree' is already a full verb, not an adjective. Pairing 'am' + base verb is a common L1 transfer error in IELTS Speaking and Writing.",
      examples: [
        "I completely agree with your proposal.",
        "Most researchers agree that early intervention helps.",
      ],
    },
  },
  {
    errorText: "People should reduce use plastic bags.",
    data: {
      category: "preposition",
      correct_form: "People should reduce their use of plastic bags.",
      rule_description: "Insert a determiner + 'of' when linking a transitive noun like 'use' to its object.",
      explanation:
        "'Reduce' takes a noun phrase object ('their use of plastic bags') rather than two bare nouns in sequence.",
      examples: [
        "Cities must limit their use of fossil fuels.",
        "Schools are encouraging a wider use of digital textbooks.",
      ],
    },
  },
];

const STUDIO_MAX_ERRORS = 15;

const SOURCE_LABELS: Record<string, string> = {
  grammar_rules: "Grammar Reference",
  grammar_knowledge: "Grammar Reference",
  ielts_rubric: "IELTS Band Descriptors",
  writing_rubric: "IELTS Writing Criteria",
  style_guide: "Academic Style Guide",
};

const GRAMMAR_TOPIC_PREFIXES: Array<[RegExp, string]> = [
  [/^gram-tense-/i, "Tense"],
  [/^gram-sv-/i, "Subject-verb"],
  [/^gram-wo-/i, "Word order"],
  [/^gram-art-/i, "Article"],
  [/^gram-prep-/i, "Preposition"],
  [/^gram-pron-/i, "Pronoun"],
  [/^gram-coll-/i, "Collocation"],
  [/^gram-vn-/i, "Vietnamese L1"],
];

function formatSourceLabel(source: string): string {
  const key = source.trim().toLowerCase();
  if (SOURCE_LABELS[key]) return SOURCE_LABELS[key];
  return source
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function inferGrammarSourceTopic(id: string, rawText: string): string {
  const trimmed = id.trim();
  for (const [pattern, label] of GRAMMAR_TOPIC_PREFIXES) {
    if (pattern.test(trimmed)) return label;
  }
  return inferCitationCategory(id, rawText);
}

function parseGrammarSource(id: string, source: string, rawText: string): {
  sourceLabel: string;
  topicBadge: string;
  summary: string;
  examplePair: string | null;
  examples: string | null;
} {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  const ruleMatch = normalized.match(
    /(?:^|\n)\s*Rule:\s*([\s\S]*?)(?=\n\s*(?:Error|Correction|Examples?):|\s+(?:Error|Examples?):|$)/i
  );
  const errorMatch = normalized.match(
    /(?:^|\n|\s)Error:\s*([\s\S]*?)(?=\n\s*Examples?:|\s+Examples?:|$)/i
  );
  const examplesMatch = normalized.match(/(?:^|\n|\s)Examples?:\s*([\s\S]*)$/i);

  const rawRule = ruleMatch ? ruleMatch[1].trim() : normalized;
  return {
    sourceLabel: formatSourceLabel(source),
    topicBadge: inferGrammarSourceTopic(id, normalized),
    summary: cleanCitationExcerpt(rawRule, 190),
    examplePair: errorMatch ? errorMatch[1].replace(/\s+/g, " ").trim() : null,
    examples: examplesMatch ? examplesMatch[1].replace(/\s+/g, " ").trim() : null,
  };
}

function ExplainerRuleCard({
  data,
  errorText,
  defaultExpanded = false,
}: {
  data: GrammarExplainResponse | null;
  errorText: string;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!data) {
    return (
      <article className="duo-card p-4 sm:p-6" data-testid="grammar-explainer-card">
        <p className="break-words text-sm font-semibold text-[#1E293B]">{errorText}</p>
        <p className="mt-1.5 text-sm text-[#64748B]">Could not explain this issue</p>
      </article>
    );
  }

  const citations =
    data.evidence_status === "grounded" && Array.isArray(data.citations)
      ? data.citations.filter(
          (c) =>
            typeof c?.id === "string" &&
            c.id.trim() &&
            typeof c.source === "string" &&
            c.source.trim() &&
            typeof c.text === "string" &&
            c.text.trim()
        )
      : null;

  const isNeutralCategory =
    data.category === "word-order" ||
    data.category === "preposition" ||
    data.category === "other";

  return (
    <article className="duo-card" data-testid="grammar-explainer-card">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="w-full p-4 sm:p-6 text-left flex items-start justify-between gap-3 sm:gap-4 transition-colors hover:bg-[#F8FAFC]/60 cursor-pointer"
      >
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-bold ${
                isNeutralCategory
                  ? "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                  : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
              }`}
            >
              {formatGrammarCategory(data.category)}
            </span>
            <span
              className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-bold ${
                citations?.length
                  ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#BBF7D0]"
                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
              }`}
            >
              {citations?.length ? "Rule reference" : "AI explanation"}
            </span>
          </div>
          <p className="break-words text-sm leading-relaxed text-[#1E293B]">
            <WordDiff original={errorText} improved={data.correct_form} side="inline" />
          </p>
        </div>
        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 text-[#64748B]">
          <span className="hidden text-[12px] font-bold text-[#475569] sm:inline">
            {expanded ? "Hide rule" : "Show rule"}
          </span>
          <span
            aria-hidden="true"
            className={`inline-flex h-7 w-7 items-center justify-center rounded-[8px] transition-transform duration-200 ${
              expanded ? "rotate-180" : "rotate-0"
            }`}
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
            </svg>
          </span>
        </span>
      </button>

      {/* No max-h or overflow-hidden wrapper so wrapped text never clips vertically on 375px mobile */}
      {expanded && (
        <div className="border-t-2 border-[#F1F5F9] px-4 pb-5 pt-4 sm:px-6 sm:pb-6 space-y-4">
          <div className="rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF]/70 p-4">
            <p className="mb-1 text-xs font-bold text-[#1D4ED8]">Grammar Rule</p>
            <p className="break-words text-sm text-[#1E293B] leading-relaxed">
              {data.rule_description}
            </p>
          </div>

          <div>
            <p className="mb-1 text-xs font-bold text-[#64748B]">Explanation</p>
            <p className="break-words text-sm text-[#334155] leading-relaxed">
              {data.explanation}
            </p>
          </div>

          {!!citations?.length && (
            <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-4">
              <p className="mb-2 text-xs font-bold text-[#64748B]">Sources</p>
              <ul className="space-y-3">
                {citations.map(({ id, source, text }) => {
                  const parsed = parseGrammarSource(id, source, text);
                  const hasDetails = Boolean(parsed.examplePair || parsed.examples);
                  return (
                    <li
                      key={id}
                      className="break-words rounded-[10px] border border-[#E2E8F0] bg-white p-3 text-sm text-[#334155] space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                          {parsed.topicBadge}
                        </span>
                        <span className="text-xs font-semibold text-[#475569]">
                          {parsed.sourceLabel}
                        </span>
                      </div>
                      <p className="leading-relaxed text-[#334155]">{parsed.summary}</p>
                      {hasDetails && (
                        <details className="pt-0.5 text-xs text-[#64748B]">
                          <summary className="cursor-pointer font-bold text-[#475569] hover:text-[#1D4ED8] select-none">
                            View full reference details
                          </summary>
                          <div className="mt-1.5 space-y-1 border-t border-[#F1F5F9] pt-1.5 leading-relaxed">
                            {parsed.examplePair && (
                              <p>
                                <span className="font-semibold text-[#334155]">Contrast: </span>
                                {parsed.examplePair}
                              </p>
                            )}
                            {parsed.examples && (
                              <p>
                                <span className="font-semibold text-[#334155]">Examples: </span>
                                {parsed.examples}
                              </p>
                            )}
                          </div>
                        </details>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {data.evidence_status === "kb_unavailable" && (
            <p className="text-sm text-[#64748B]">Reference notes unavailable.</p>
          )}

          {data.examples.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold text-[#64748B]">Examples</p>
              <ol className="space-y-1.5">
                {data.examples.map((ex, i) => (
                  <li key={i} className="break-words text-sm text-[#334155] flex gap-2">
                    <span className="min-w-[1.5rem] shrink-0 font-semibold tabular-nums text-[#64748B]">
                      {i + 1}.
                    </span>
                    <span className="min-w-0">{ex}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

interface TextSpanMatch {
  key: string;
  start: number;
  end: number;
  errorText: string;
  correction: string;
}

function buildAnnotatedSpans(
  source: string,
  rows: readonly GrammarAnalysisRow[]
): {
  segments: Array<{ kind: "plain"; text: string } | { kind: "error"; span: TextSpanMatch }>;
  correctedText: string;
} {
  const candidates: TextSpanMatch[] = [];
  let cursor = 0;

  for (const row of rows) {
    const edit = row.edit;
    const correction = row.explanation?.correct_form || edit?.correct_form || row.errorText;
    let start = -1;
    let end = -1;

    if (
      edit &&
      typeof edit.span_start === "number" &&
      typeof edit.span_end === "number" &&
      edit.span_start >= 0 &&
      edit.span_end > edit.span_start &&
      edit.span_end <= source.length
    ) {
      start = edit.span_start;
      end = edit.span_end;
    } else if (row.errorText.trim()) {
      const idx = source.indexOf(row.errorText, cursor);
      const fallbackIdx = idx >= 0 ? idx : source.indexOf(row.errorText);
      if (fallbackIdx >= 0) {
        start = fallbackIdx;
        end = fallbackIdx + row.errorText.length;
        cursor = end;
      }
    }

    if (start >= 0 && end > start) {
      candidates.push({
        key: row.key,
        start,
        end,
        errorText: source.slice(start, end),
        correction,
      });
    }
  }

  candidates.sort((a, b) => a.start - b.start || b.end - a.end);
  const nonOverlapping: TextSpanMatch[] = [];
  let lastEnd = 0;
  for (const span of candidates) {
    if (span.start < lastEnd) continue;
    nonOverlapping.push(span);
    lastEnd = span.end;
  }

  const segments: Array<
    { kind: "plain"; text: string } | { kind: "error"; span: TextSpanMatch }
  > = [];
  let pos = 0;
  let corrected = "";
  for (const span of nonOverlapping) {
    if (span.start > pos) {
      const plain = source.slice(pos, span.start);
      segments.push({ kind: "plain", text: plain });
      corrected += plain;
    }
    segments.push({ kind: "error", span });
    corrected += span.correction;
    pos = span.end;
  }
  if (pos < source.length) {
    const tail = source.slice(pos);
    segments.push({ kind: "plain", text: tail });
    corrected += tail;
  }

  return { segments, correctedText: corrected };
}

export default function GrammarExplainerPage() {
  const [text, setText] = useState("");
  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [showExamples, setShowExamples] = useState(false);
  const [previewMode, setPreviewMode] = useState<"highlighted" | "corrected">("highlighted");
  const [copiedCorrected, setCopiedCorrected] = useState(false);
  const [seededFromStudio, setSeededFromStudio] = useState(false);

  const { analysis, refetch } = useGrammarAnalysis(
    submittedText ?? "",
    submittedText !== null,
    undefined,
    STUDIO_MAX_ERRORS
  );
  const { phase } = analysis;
  const isLoading = phase === "detecting" || phase === "explaining";

  useEffect(() => {
    try {
      const seeded = sessionStorage.getItem(GRAMMAR_EXPLAIN_SEED_KEY);
      if (seeded) {
        setText(seeded);
        setSeededFromStudio(true);
        sessionStorage.removeItem(GRAMMAR_EXPLAIN_SEED_KEY);
      }
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const wordCount = useMemo(
    () => (text.trim() ? text.trim().split(/\s+/).length : 0),
    [text]
  );

  const rows = phase === "done" ? analysis.rows : undefined;
  const visibleRows =
    selectedCategory === "all"
      ? rows
      : rows?.filter(({ explanation }) => explanation?.category === selectedCategory);
  const firstExplanationKey = visibleRows?.find(({ explanation }) => explanation)?.key;

  const annotated = useMemo(() => {
    if (!submittedText || !rows?.length) return null;
    return buildAnnotatedSpans(submittedText, rows);
  }, [submittedText, rows]);

  const updateText = (value: string) => {
    setText(value);
    setSubmittedText(null);
    setCopiedCorrected(false);
    setSeededFromStudio(false);
  };

  const runCheck = () => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    setSubmittedText(trimmed);
    setSelectedCategory("all");
    setPreviewMode("highlighted");
    setCopiedCorrected(false);
    setSeededFromStudio(false);
    refetch();
  };

  const handleCopyCorrected = async () => {
    if (!annotated?.correctedText) return;
    try {
      await navigator.clipboard.writeText(annotated.correctedText);
      setCopiedCorrected(true);
      setTimeout(() => setCopiedCorrected(false), 2000);
    } catch {
      /* ignore clipboard error */
    }
  };

  const scrollToRuleCard = (key: string) => {
    setSelectedCategory("all");
    requestAnimationFrame(() => {
      document.getElementById(`grammar-row-${key}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
  };

  return (
    <div className="academic-ui w-full">
      <div className="mx-auto max-w-7xl px-4 pt-5 pb-24 sm:px-6 sm:pt-8 lg:px-8">
        <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
          <Link
            href="/grammar"
            className="duo-btn-secondary inline-flex h-10 shrink-0 items-center px-4 text-[13.5px]"
          >
            &larr; Back to Grammar Studio
          </Link>

          <span className="hidden h-8 items-center gap-2 rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 text-[12px] font-bold text-[#1D4ED8] shadow-[0_2px_0_#DBEAFE] sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-[#1CB0F6]" aria-hidden="true" />
            Live AI grammar explainer
          </span>
        </div>

        {/* Input Studio */}
        <section className="duo-card p-4 sm:p-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            AI Grammar Checker &amp; Explainer
          </h1>
          <p className="mt-1 max-w-2xl text-sm font-medium leading-relaxed text-[#475569]">
            Paste your English sentences to spot mistakes inline, see a corrected version, and learn each rule.
          </p>
          <p className="mt-2 hidden text-[12.5px] font-bold text-[#1D4ED8] sm:block">
            1. Write or pick a sample &rarr; 2. Check grammar &rarr; 3. Expand cards for rules
          </p>

          {/* Sample Sentence Chips */}
          <div className="mt-3.5 flex flex-col gap-2 sm:mt-4 sm:flex-row sm:items-start">
            <span className="shrink-0 text-[12px] font-bold text-[#64748B] sm:pt-1.5">
              Try sample:
            </span>
            <div className="min-w-0 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0">
              {SAMPLE_PROMPTS.map((sample) => {
                const isSelected = text.trim() === sample.text;
                return (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => updateText(sample.text)}
                    title={sample.hint}
                    aria-pressed={isSelected}
                    className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap px-3 text-[12px] font-bold ${
                      isSelected ? "duo-chip-active" : "duo-chip text-[#334155]"
                    }`}
                  >
                    {sample.label}
                  </button>
                );
              })}
            </div>
          </div>

          {seededFromStudio && (
            <div
              role="status"
              className="mt-3 flex items-center justify-between gap-2 rounded-[12px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2 text-[12.5px] font-semibold text-[#1D4ED8]"
            >
              <span>Loaded from Grammar Studio — click Check grammar to analyze.</span>
              <button
                type="button"
                onClick={() => setSeededFromStudio(false)}
                aria-label="Dismiss notice"
                className="shrink-0 rounded-[8px] px-2 py-0.5 text-[12px] font-bold text-[#1D4ED8] hover:bg-[#DBEAFE]"
              >
                Dismiss
              </button>
            </div>
          )}

          <textarea
            value={text}
            onChange={(e) => updateText(e.target.value)}
            placeholder="Write or paste English sentences here to detect grammar issues and generate rule cards..."
            aria-label="English sentences to check"
            className="duo-input mt-3.5 min-h-[120px] w-full resize-none px-4 py-3 text-[15px] leading-[1.65] text-[#0F172A] placeholder:text-[#64748B] sm:mt-4 sm:min-h-[150px]"
          />

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 sm:mt-4">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="text-[12.5px] font-bold tabular-nums text-[#64748B]">
                {wordCount} words
              </span>
              {!text.trim() && (
                <span className="text-[12px] font-medium text-[#64748B]">
                  Type a sentence or tap a sample above to start
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {text && (
                <button
                  type="button"
                  onClick={() => updateText("")}
                  disabled={isLoading}
                  className="duo-btn-secondary inline-flex h-10 items-center justify-center px-5 text-[13.5px]"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={runCheck}
                disabled={!text.trim() || isLoading}
                className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-[13.5px]"
              >
                {phase === "detecting"
                  ? "Detecting issues..."
                  : phase === "explaining"
                    ? "Generating rule cards..."
                    : "Check grammar"}
              </button>
            </div>
          </div>
        </section>

        {/* Loading State */}
        {isLoading && (
          <div
            role="status"
            className="duo-card mt-6 p-6 text-center"
          >
            <p className="text-sm font-bold text-[#1D4ED8]">
              {phase === "detecting"
                ? "Scanning sentences for grammar patterns..."
                : "Building Error → Rule → Examples cards..."}
            </p>
          </div>
        )}

        {/* Zero-Error State */}
        {phase === "done" && analysis.rows.length === 0 && (
          <div
            role="status"
            className="mt-6 rounded-[20px] border-2 border-[#58CC02] bg-[#F0FDF4] p-5 sm:p-6 shadow-[0_4px_0_#86EFAC]"
          >
            <h2 className="text-base font-extrabold text-[#15803D]">
              No grammar issues detected
            </h2>
            <p className="mt-1 text-sm font-medium text-[#166534]">
              The checker did not find any grammar issues in this passage.
            </p>
          </div>
        )}

        {/* Live AI Results */}
        {phase === "done" && analysis.rows.length > 0 && (
          <section className="mt-6 space-y-5">
            {/* Interactive Annotated Passage + Corrected Version */}
            {annotated && submittedText && (
              <div className="duo-card space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1 rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-1">
                    {(
                      [
                        { id: "highlighted", label: "Highlighted errors" },
                        { id: "corrected", label: "Corrected version" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPreviewMode(m.id)}
                        aria-pressed={previewMode === m.id}
                        className={`inline-flex h-8 items-center rounded-[10px] border-2 px-3.5 text-[12.5px] font-bold transition-all ${
                          previewMode === m.id
                            ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_2px_0_#1D4ED8]"
                            : "border-transparent text-[#64748B] hover:text-[#0F172A]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyCorrected()}
                      className="duo-btn-secondary inline-flex h-9 items-center px-4 text-[13px]"
                    >
                      {copiedCorrected ? "Copied!" : "Copy corrected text"}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateText(annotated.correctedText)}
                      className="duo-btn-secondary inline-flex h-9 items-center border-[#93C5FD] bg-[#EFF6FF] px-4 text-[13px] text-[#1D4ED8] shadow-[0_4px_0_#BFDBFE]"
                    >
                      Apply to editor
                    </button>
                  </div>
                </div>

                {previewMode === "highlighted" ? (
                  <p className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm sm:text-base leading-[1.9] text-[#0F172A] whitespace-pre-wrap">
                    {annotated.segments.map((seg, idx) => {
                      if (seg.kind === "plain") {
                        return <span key={idx}>{seg.text}</span>;
                      }
                      return (
                        <button
                          key={seg.span.key}
                          type="button"
                          onClick={() => scrollToRuleCard(seg.span.key)}
                          title={`Suggested: ${seg.span.correction}`}
                          className="mx-0.5 inline rounded-[8px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-1.5 py-0.5 font-bold text-[#B91C1C] underline decoration-[#FF4B4B] decoration-wavy underline-offset-2 transition-colors hover:bg-[#FFE4E6]"
                        >
                          {seg.span.errorText}
                        </button>
                      );
                    })}
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="rounded-[14px] border-2 border-[#86EFAC] bg-[#F0FDF4] p-4 text-sm sm:text-base leading-[1.9] text-[#0F172A] whitespace-pre-wrap">
                      {annotated.correctedText}
                    </div>
                    <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm leading-relaxed">
                      <span className="mr-2 text-xs font-extrabold uppercase tracking-wide text-[#64748B]">
                        Changes:
                      </span>
                      <WordDiff
                        original={submittedText}
                        improved={annotated.correctedText}
                        side="inline"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold tabular-nums text-[#0F172A]">
                  {analysis.rows.length} grammar {analysis.rows.length === 1 ? "issue" : "issues"} found
                </h2>
                <p className="mt-0.5 text-[12px] font-medium text-[#64748B]">
                  <span className="font-semibold text-[#DC2626] line-through decoration-[#DC2626]/80 decoration-2">
                    Red strikethrough
                  </span>{" "}
                  = mistake &middot;{" "}
                  <span className="font-semibold text-emerald-700 underline decoration-emerald-600/80 decoration-2 underline-offset-2">
                    Green underline
                  </span>{" "}
                  = fix
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  aria-pressed={selectedCategory === "all"}
                  className={`inline-flex h-8 items-center rounded-full border-2 px-3.5 text-[12px] font-bold tabular-nums transition-all active:translate-y-[1px] ${
                    selectedCategory === "all"
                      ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                      : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#7DD3FC] hover:text-[#0F172A]"
                  }`}
                >
                  All ({analysis.rows.length})
                </button>
                {Object.entries(analysis.categoryCounts).map(([cat, count]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    aria-pressed={selectedCategory === cat}
                    className={`inline-flex h-8 items-center rounded-full border-2 px-3.5 text-[12px] font-bold tabular-nums transition-all active:translate-y-[1px] ${
                      selectedCategory === cat
                        ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                        : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#7DD3FC] hover:text-[#0F172A]"
                    }`}
                  >
                    {formatGrammarCategory(cat)} ({count})
                  </button>
                ))}
              </div>
            </div>

            {analysis.failedCount > 0 && (
              <p className="text-xs font-bold tabular-nums text-[#64748B]">
                {analysis.failedCount} of {analysis.rows.length} issues could not be explained.
              </p>
            )}

            <div className="space-y-4">
              {visibleRows?.map(({ key, errorText, explanation }) => (
                <div key={key} id={`grammar-row-${key}`} className="scroll-mt-24">
                  <ExplainerRuleCard
                    data={explanation}
                    errorText={errorText}
                    defaultExpanded={key === firstExplanationKey}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Error State with Retry + Offline Reference Cards */}
        {phase === "error" && (
          <div className="mt-6 rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-6 text-center shadow-[0_4px_0_#FECDD3]">
            <p role="alert" className="text-base font-extrabold text-[#B91C1C]">
              Analysis failed
            </p>
            <p className="mt-1 text-sm font-medium text-[#7F1D1D]">
              Could not complete grammar analysis. Please try again or view the sample explanations below.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={runCheck}
                className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-[13.5px]"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setShowExamples(true)}
                className="duo-btn-secondary inline-flex h-10 items-center justify-center px-5 text-[13.5px]"
              >
                View sample explanations
              </button>
            </div>
          </div>
        )}

        {/* Reference examples toggle when idle or explicitly requested */}
        {(phase === "idle" || showExamples) && (
          <section className="mt-8 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Example grammar breakdowns
                </h2>
                <p className="mt-0.5 text-[12px] font-medium text-[#64748B]">
                  <span className="font-semibold text-[#DC2626] line-through decoration-[#DC2626]/80 decoration-2">
                    Red strikethrough
                  </span>{" "}
                  = mistake &middot;{" "}
                  <span className="font-semibold text-emerald-700 underline decoration-emerald-600/80 decoration-2 underline-offset-2">
                    Green underline
                  </span>{" "}
                  = fix
                </p>
              </div>
              <span className="text-[12.5px] font-medium text-[#64748B]">
                Click any card to expand
              </span>
            </div>
            <div className="space-y-4">
              {FALLBACK_EXAMPLES.map((ex, idx) => (
                <ExplainerRuleCard
                  key={ex.errorText}
                  data={ex.data}
                  errorText={ex.errorText}
                  defaultExpanded={idx === 0}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
