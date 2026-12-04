"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  GrammarExplainerCard,
  formatGrammarCategory,
} from "@/app/attempts/[attemptId]/components/grammar/GrammarExplainerCard";
import { WordDiff } from "@/app/attempts/[attemptId]/components/WordDiff";
import { useGrammarAnalysis, type GrammarAnalysisRow } from "@/hooks/useGrammarAnalysis";
import type { GrammarExplainResponse } from "@/types/writing";
import { GRAMMAR_EXPLAIN_SEED_KEY } from "../_lib/grammarData";

const SAMPLE_PROMPTS: Array<{ label: string; text: string }> = [
  {
    label: "Subject-verb & tense",
    text: "The number of students who chooses remote courses have grown rapidly since last year.",
  },
  {
    label: "Stative verb & articles",
    text: "I am strongly agree that governments should provide a free public transport in big city.",
  },
  {
    label: "Prepositions & collocations",
    text: "Traffic congestion has a serious effect to residents who depend of underground trains.",
  },
  {
    label: "Conditionals & passive",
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
  };

  const runCheck = () => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    setSubmittedText(trimmed);
    setSelectedCategory("all");
    setPreviewMode("highlighted");
    setCopiedCorrected(false);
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
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/grammar"
            className="duo-btn-secondary inline-flex h-10 items-center px-4 text-[13.5px]"
          >
            &larr; Back to Grammar Studio
          </Link>

          <span className="inline-flex h-8 items-center gap-2 rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 text-[12px] font-bold text-[#1D4ED8] shadow-[0_2px_0_#DBEAFE]">
            <span className="h-2 w-2 rounded-full bg-[#1CB0F6]" aria-hidden="true" />
            Live AI grammar explainer
          </span>
        </div>

        {/* Input Studio */}
        <section className="duo-card p-5 sm:p-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            AI Grammar Checker &amp; Explainer
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm font-medium leading-relaxed text-[#475569]">
            Paste your English sentences or paragraph below. Our grammar engine highlights mistakes inline, builds a corrected version, and breaks down every rule.
          </p>

          {/* Sample Sentence Chips */}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start">
            <span className="shrink-0 pt-1.5 text-[12px] font-bold text-[#64748B]">
              Try sample:
            </span>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => updateText(sample.text)}
                  className="duo-chip inline-flex h-8 items-center px-3 text-[12px] font-bold text-[#334155]"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => updateText(e.target.value)}
            placeholder="Write or paste English sentences here to detect grammar issues and generate rule cards..."
            aria-label="English sentences to check"
            className="duo-input mt-4 min-h-[150px] w-full resize-none px-4 py-3 text-[15px] leading-[1.65] text-[#0F172A] placeholder:text-[#64748B]"
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12.5px] font-bold tabular-nums text-[#64748B]">
              {wordCount} words
            </span>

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
              <h2 className="text-base font-extrabold tabular-nums text-[#0F172A]">
                {analysis.rows.length} grammar {analysis.rows.length === 1 ? "issue" : "issues"} found
              </h2>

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
                  <GrammarExplainerCard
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
              <h2 className="text-base font-bold text-[#0F172A]">
                Example grammar breakdowns
              </h2>
              <span className="text-[12.5px] font-medium text-[#64748B]">
                Click any card to expand
              </span>
            </div>
            <div className="space-y-4">
              {FALLBACK_EXAMPLES.map((ex, idx) => (
                <GrammarExplainerCard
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
