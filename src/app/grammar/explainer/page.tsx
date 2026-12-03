"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { GrammarExplainerCard } from "@/app/attempts/[attemptId]/components/grammar/GrammarExplainerCard";
import { useGrammarAnalysis } from "@/hooks/useGrammarAnalysis";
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
      category: "tense",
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
      category: "article",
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

export default function GrammarExplainerPage() {
  const [text, setText] = useState("");
  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [showExamples, setShowExamples] = useState(false);
  const { analysis, refetch } = useGrammarAnalysis(
    submittedText ?? "",
    submittedText !== null,
    undefined,
    STUDIO_MAX_ERRORS,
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
  const visibleRows = selectedCategory === "all"
    ? rows
    : rows?.filter(({ explanation }) => explanation?.category === selectedCategory);
  const firstExplanationKey = visibleRows?.find(({ explanation }) => explanation)?.key;

  const updateText = (value: string) => {
    setText(value);
    setSubmittedText(null);
  };

  const runCheck = () => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    setSubmittedText(trimmed);
    setSelectedCategory("all");
    refetch();
  };

  return (
    <div className="min-h-screen w-full bg-[var(--background)]">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/grammar"
            className="rounded-full border-[2px] border-[var(--border)] bg-white px-4 py-2 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            Back to Grammar Studio
          </Link>

          <span className="rounded-full border-[2px] border-blue-200 bg-[var(--primary-light)] px-4 py-1.5 text-xs font-bold text-[var(--primary-dark)]">
            Live AI grammar explainer
          </span>
        </div>

        {/* Input Studio */}
        <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 sm:p-8">
          <h1
            className="text-2xl font-extrabold text-[var(--foreground)] sm:text-3xl"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            AI Grammar Checker & Explainer
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-body)] sm:text-base">
            Paste your English sentences or paragraph below. Our grammar engine highlights mistakes and breaks down the exact rule with corrected examples.
          </p>

          {/* Sample Sentence Chips */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-muted)]">Try sample:</span>
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => updateText(sample.text)}
                className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-body)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <textarea
            value={text}
            onChange={(e) => updateText(e.target.value)}
            placeholder="Write or paste English sentences here to detect grammar issues and generate rule cards..."
            aria-label="English sentences to check"
            className="mt-4 min-h-[160px] w-full resize-y rounded-2xl border-[2px] border-[var(--border)] bg-[var(--background)] p-4 text-base leading-relaxed text-[var(--foreground)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-white focus:outline-none sm:p-5"
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span
              className="text-xs font-bold text-[var(--text-muted)]"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {wordCount} words
            </span>

            <div className="flex flex-wrap items-center gap-2.5">
              {text && (
                <button
                  type="button"
                  onClick={() => updateText("")}
                  disabled={isLoading}
                  className="rounded-full border-[2px] border-[var(--border)] bg-white px-5 py-2.5 text-sm font-bold text-[var(--text-body)] hover:border-[var(--primary)] disabled:opacity-50"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={runCheck}
                disabled={!text.trim() || isLoading}
                className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-6 py-2.5 text-sm font-bold text-white transition-all hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-50"
                style={{ fontFamily: "var(--font-heading)" }}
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
            className="mt-6 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 text-center"
          >
            <p className="text-sm font-bold text-[var(--primary-dark)]">
              {phase === "detecting"
                ? "Scanning sentences for grammar patterns..."
                : "Building Error -> Rule -> Examples cards..."}
            </p>
          </div>
        )}

        {/* Zero-Error State */}
        {phase === "done" && analysis.rows.length === 0 && (
          <div role="status" className="mt-6 rounded-[2rem] border-[3px] border-emerald-200 bg-white p-6 sm:p-8">
            <h2
              className="mt-3 text-xl font-bold text-[var(--foreground)]"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Không phát hiện lỗi ngữ pháp
            </h2>
            <p className="mt-1 text-sm text-[var(--text-body)]">
              Bộ kiểm tra không tìm thấy lỗi trong đoạn văn này.
            </p>
          </div>
        )}

        {/* Live AI Results */}
        {phase === "done" && analysis.rows.length > 0 && (
          <section className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                className="text-xl font-bold text-[var(--foreground)]"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                {analysis.rows.length} grammar {analysis.rows.length === 1 ? "issue" : "issues"} found
              </h2>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  aria-pressed={selectedCategory === "all"}
                  className={`rounded-full border-[2px] px-3.5 py-1 text-xs font-bold ${
                    selectedCategory === "all"
                      ? "border-[var(--primary-dark)] bg-[var(--primary)] text-white"
                      : "border-[var(--border)] bg-white text-[var(--text-body)] hover:border-[var(--primary)]"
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
                    className={`rounded-full border-[2px] px-3.5 py-1 text-xs font-bold ${
                      selectedCategory === cat
                        ? "border-[var(--primary-dark)] bg-[var(--primary)] text-white"
                        : "border-[var(--border)] bg-white text-[var(--text-body)] hover:border-[var(--primary)]"
                    }`}
                  >
                    {cat} ({count})
                  </button>
                ))}
              </div>
            </div>

            {analysis.failedCount > 0 && (
              <p className="text-xs font-semibold text-[var(--text-muted)]">
                {analysis.failedCount} of {analysis.rows.length} issues could not be explained.
              </p>
            )}

            <div className="space-y-4">
              {visibleRows?.map(({ key, errorText, explanation }) => (
                <GrammarExplainerCard
                  key={key}
                  data={explanation}
                  errorText={errorText}
                  defaultExpanded={key === firstExplanationKey}
                />
              ))}
            </div>
          </section>
        )}

        {/* Error State with Retry + Offline Reference Cards */}
        {phase === "error" && (
          <div
            className="mt-6 rounded-[2rem] border-[3px] border-red-200 bg-white p-6 text-center"
          >
            <p role="alert" className="font-bold text-[var(--destructive)]">
              Phân tích thất bại
            </p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Không thể hoàn tất phân tích ngữ pháp. Hãy thử lại hoặc xem các ví dụ bên dưới.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={runCheck}
                className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2 text-sm font-bold text-white hover:bg-[var(--primary-hover)]"
              >
                Thử lại
              </button>
              <button
                type="button"
                onClick={() => setShowExamples(true)}
                className="rounded-full border-[2px] border-[var(--border)] bg-white px-5 py-2 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                View sample explanations
              </button>
            </div>
          </div>
        )}

        {/* Reference examples toggle when idle or explicitly requested */}
        {(phase === "idle" || showExamples) && (
          <section className="mt-8 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-lg font-bold text-[var(--foreground)]"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                Example grammar breakdowns
              </h2>
              <span className="text-xs font-bold text-[var(--text-muted)]">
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
