"use client";

import { useMemo, useState } from "react";
import { InternalDeliveryOption } from "@/app/admin/_lib/types";

interface MatchingInformationEditorProps {
  matchPairs?: Record<string, string[] | null> | null;
  options: InternalDeliveryOption[];
  promptMd?: string | null;
  onChange: (
    pairs: Record<string, string[] | null>,
    options: InternalDeliveryOption[]
  ) => void;
}

const PARAGRAPH_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function extractQuestions(pairs: Record<string, string[] | null>): string[] {
  const known = Object.keys(pairs).filter((k) => /^\d+$/.test(k));
  if (known.length > 0) return known.sort((a, b) => Number(a) - Number(b));
  const lettered = Object.keys(pairs).filter((k) => /^[A-Z]$/.test(k));
  return lettered.sort();
}

function parseQuestionsFromPrompt(prompt: string | null | undefined): Record<string, string> {
  if (!prompt) return {};
  const out: Record<string, string> = {};
  const re = /^(\d+)\.\s+(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(prompt)) !== null) {
    out[m[1]] = m[2].trim();
  }
  return out;
}

export function MatchingInformationEditor({
  matchPairs,
  options,
  promptMd,
  onChange,
}: MatchingInformationEditorProps) {
  const pairs = matchPairs || {};
  const questions = useMemo(() => extractQuestions(pairs), [pairs]);

  const [questionTexts, setQuestionTexts] = useState<Record<string, string>>(() => {
    const fromPrompt = parseQuestionsFromPrompt(promptMd);
    const out: Record<string, string> = {};
    for (const q of questions) {
      out[q] = fromPrompt[q] || "";
    }
    return out;
  });

  const persist = (nextQuestions: string[], nextTexts: Record<string, string>) => {
    const nextPairs: Record<string, string[] | null> = {};
    for (const q of nextQuestions) {
      const ans = pairs[q]?.[0] || "";
      const display = nextTexts[q] || "";
      nextPairs[q] = ans ? [ans, display] : null;
    }
    onChange(nextPairs, options);
  };

  const handleAddQuestion = () => {
    const existing = questions.map(Number).filter((n) => !isNaN(n));
    const next = existing.length > 0 ? Math.max(...existing) + 1 : 14;
    const key = String(next);
    const newQuestions = [...questions, key];
    setQuestionTexts({ ...questionTexts, [key]: "" });
    persist(newQuestions, { ...questionTexts, [key]: "" });
  };

  const handleUpdateQuestionText = (key: string, text: string) => {
    const next = { ...questionTexts, [key]: text };
    setQuestionTexts(next);
    persist(questions, next);
  };

  const handleRemoveQuestion = (key: string) => {
    const next = questions.filter((q) => q !== key);
    const nextTexts = { ...questionTexts };
    delete nextTexts[key];
    setQuestionTexts(nextTexts);
    const nextPairs = { ...pairs };
    delete nextPairs[key];
    onChange(nextPairs, options);
  };

  // ponytail: keep Paragraph Choice Pool options (A..H) persisted so MatchingCard always renders selectable paragraph choices
  const ensureParagraphOptions = (
    currentOptions: InternalDeliveryOption[],
    assignedLetters: string[]
  ): InternalDeliveryOption[] => {
    const existingLetters = new Set(
      currentOptions
        .map((o) => o.contentMd.trim().match(/^([A-H])\b/i)?.[1]?.toUpperCase())
        .filter((x): x is string => Boolean(x))
    );
    const maxNeededIdx = Math.max(
      3, // default A..D when empty
      ...assignedLetters.map((l) => PARAGRAPH_LETTERS.indexOf(l.toUpperCase())),
      ...Array.from(existingLetters).map((l) => PARAGRAPH_LETTERS.indexOf(l))
    );
    if (currentOptions.length > 0 && assignedLetters.every((l) => existingLetters.has(l.toUpperCase()))) {
      return currentOptions;
    }
    const next = [...currentOptions];
    for (let i = 0; i <= maxNeededIdx; i++) {
      const letter = PARAGRAPH_LETTERS[i];
      if (!existingLetters.has(letter)) {
        next.push({
          id: `temp-para-${letter}-${Date.now()}-${i + 1}`,
          idx: next.length + 1,
          contentMd: `${letter}. Paragraph ${letter}`,
          isCorrect: false,
        });
      }
    }
    return next.sort((a, b) => a.contentMd.localeCompare(b.contentMd)).map((o, idx) => ({ ...o, idx: idx + 1 }));
  };

  const activePoolLetters = useMemo(() => {
    const set = new Set<string>();
    for (const o of options) {
      const m = o.contentMd.trim().match(/^([A-H])\b/i);
      if (m) set.add(m[1].toUpperCase());
    }
    return set;
  }, [options]);

  const handleTogglePoolLetter = (letter: string) => {
    const exists = activePoolLetters.has(letter);
    const nextOptions = exists
      ? options
          .filter((o) => o.contentMd.trim().match(/^([A-H])\b/i)?.[1]?.toUpperCase() !== letter)
          .map((o, idx) => ({ ...o, idx: idx + 1 }))
      : [
          ...options,
          {
            id: `temp-para-${letter}-${Date.now()}`,
            idx: options.length + 1,
            contentMd: `${letter}. Paragraph ${letter}`,
            isCorrect: false,
          },
        ]
          .sort((a, b) => a.contentMd.localeCompare(b.contentMd))
          .map((o, idx) => ({ ...o, idx: idx + 1 }));
    onChange(pairs, nextOptions);
  };

  const handleAssign = (qKey: string, paragraphLetter: string) => {
    const nextPairs = { ...pairs };
    if (nextPairs[qKey]?.[0] === paragraphLetter) {
      nextPairs[qKey] = null;
    } else {
      nextPairs[qKey] = [paragraphLetter, questionTexts[qKey] || ""];
    }
    const assigned = Object.values(nextPairs)
      .map((v) => v?.[0])
      .filter((x): x is string => Boolean(x));
    onChange(nextPairs, ensureParagraphOptions(options, assigned));
  };

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-[#1E40AF]">
        Each question maps to the paragraph that contains the matching information.
        Select the available paragraph letters below so candidates see them as choices.
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Paragraph Choices ({activePoolLetters.size})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {PARAGRAPH_LETTERS.map((letter) => {
            const active = activePoolLetters.has(letter);
            return (
              <button
                key={letter}
                type="button"
                onClick={() => handleTogglePoolLetter(letter)}
                className={`h-7 w-7 rounded-md text-xs font-bold border transition ${
                  active
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-600 border-slate-300 hover:border-blue-400"
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Questions ({questions.length})
          </span>
          <button
            type="button"
            onClick={handleAddQuestion}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition"
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Add Question
          </button>
        </div>

        {questions.length === 0 ? (
          <div className="p-4 text-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
            No questions yet. Add questions like Q14, Q15, Q16, … to the prompt
            or click &ldquo;Add Question&rdquo;.
          </div>
        ) : (
          questions.map((qKey) => {
            const ans = pairs[qKey]?.[0] || "";
            return (
              <div
                key={qKey}
                className="p-3 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <span className="shrink-0 inline-flex items-center justify-center px-2.5 py-0.5 rounded-md bg-blue-50 text-[#2563EB] border border-blue-200 font-mono text-xs font-bold">
                  Q{qKey}
                </span>
                <input
                  type="text"
                  value={questionTexts[qKey] || ""}
                  onChange={(e) => handleUpdateQuestionText(qKey, e.target.value)}
                  placeholder="Question text / which paragraph contains…?"
                  className="flex-1 bg-transparent text-xs text-slate-800 placeholder-slate-400 focus:outline-none border-b border-transparent hover:border-slate-300 focus:border-blue-300"
                />
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-500">PARAGRAPH</span>
                  <select
                    value={ans}
                    onChange={(e) => handleAssign(qKey, e.target.value)}
                    className="bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 focus:outline-none focus:border-blue-300"
                  >
                    <option value="">—</option>
                    {PARAGRAPH_LETTERS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(qKey)}
                    className="p-1 text-slate-500 hover:text-rose-600 transition"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
