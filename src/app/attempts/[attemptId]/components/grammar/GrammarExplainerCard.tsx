'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WordDiff } from '../WordDiff';
import type { GrammarExplainResponse } from '@/types/writing';

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  tense: { bg: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]', border: 'border-[#BFDBFE]' },
  'subject-verb': { bg: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]', border: 'border-[#BFDBFE]' },
  'word-order': { bg: 'bg-[#F8FAFC]', text: 'text-[#475569]', border: 'border-[#E2E8F0]' },
  'verb-form': { bg: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]', border: 'border-[#BFDBFE]' },
  article: { bg: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]', border: 'border-[#BFDBFE]' },
  preposition: { bg: 'bg-[#F8FAFC]', text: 'text-[#475569]', border: 'border-[#E2E8F0]' },
  pronoun: { bg: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]', border: 'border-[#BFDBFE]' },
  collocation: { bg: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]', border: 'border-[#BFDBFE]' },
  other: { bg: 'bg-[#F8FAFC]', text: 'text-[#475569]', border: 'border-[#E2E8F0]' },
};

const GRAMMAR_CATEGORY_LABELS: Record<string, string> = {
  tense: 'Tense',
  'subject-verb': 'Subject-verb',
  'word-order': 'Word order',
  'verb-form': 'Verb form',
  article: 'Article',
  preposition: 'Preposition',
  pronoun: 'Pronoun',
  collocation: 'Collocation',
  punctuation: 'Punctuation',
  spelling: 'Spelling',
  other: 'Other',
};

const SOURCE_LABELS: Record<string, string> = {
  grammar_rules: 'Grammar Reference',
  ielts_rubric: 'IELTS Band Descriptors',
  writing_rubric: 'IELTS Writing Criteria',
  style_guide: 'Academic Style Guide',
};

export function formatGrammarCategory(category?: string): string {
  if (!category) return 'Grammar';
  const key = category.trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (GRAMMAR_CATEGORY_LABELS[key]) return GRAMMAR_CATEGORY_LABELS[key];
  const words = category.trim().replace(/[_-]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

function formatSourceLabel(source: string): string {
  const key = source.trim().toLowerCase();
  if (SOURCE_LABELS[key]) return SOURCE_LABELS[key];
  return source
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

interface Props {
  data: GrammarExplainResponse | null;
  errorText: string;
  defaultExpanded?: boolean;
}

export function GrammarExplainerCard({ data, errorText, defaultExpanded = false }: Props) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  if (!data) {
    return (
      <article
        className="duo-card p-5 sm:p-6"
        data-testid="grammar-explainer-card"
      >
        <p className="break-words text-sm font-semibold text-[#1E293B]">{errorText}</p>
        <p className="mt-1.5 text-sm text-[#64748B]">Could not explain this issue</p>
      </article>
    );
  }

  const citations = data.evidence_status === 'grounded' && Array.isArray(data.citations)
    ? data.citations.filter((citation) => typeof citation?.id === 'string' && citation.id.trim()
      && typeof citation.source === 'string' && citation.source.trim()
      && typeof citation.text === 'string' && citation.text.trim())
    : null;
  const colors = CATEGORY_COLORS[data.category] || CATEGORY_COLORS.other;

  return (
    <motion.div
      className="duo-card overflow-hidden"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      data-testid="grammar-explainer-card"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="w-full p-5 sm:p-6 text-left flex items-start justify-between gap-4 transition-colors hover:bg-[#F8FAFC]/60 cursor-pointer"
      >
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-bold ${colors.bg} ${colors.text} ${colors.border}`}>
              {formatGrammarCategory(data.category)}
            </span>
            <span
              className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-bold ${
                citations?.length
                  ? 'border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#BBF7D0]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
              }`}
            >
              {citations?.length ? 'Rule reference' : 'AI explanation'}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#1E293B]">
            <WordDiff original={errorText} improved={data.correct_form} side="inline" />
          </p>
        </div>
        <span
          aria-hidden="true"
          className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#64748B] transition-transform duration-200 ${
            expanded ? 'rotate-180' : 'rotate-0'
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
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="border-t-2 border-[#F1F5F9] px-5 pb-5 pt-4 sm:px-6 sm:pb-6 space-y-4">
              <div className="rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF]/70 p-4">
                <p className="mb-1 text-xs font-bold text-[#1D4ED8]">
                  Grammar Rule
                </p>
                <p className="text-sm text-[#1E293B] leading-relaxed">{data.rule_description}</p>
              </div>

              <div>
                <p className="mb-1 text-xs font-bold text-[#64748B]">
                  Explanation
                </p>
                <p className="text-sm text-[#334155] leading-relaxed">{data.explanation}</p>
              </div>

              {!!citations?.length && (
                <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <p className="mb-2 text-xs font-bold text-[#64748B]">Sources</p>
                  <ul className="space-y-3">
                    {citations.map(({ id, source, text }) => (
                      <li key={id} className="break-words text-sm text-[#334155]">
                        <p className="font-semibold text-[#0F172A]">{formatSourceLabel(source)}</p>
                        <blockquote className="mt-1 whitespace-pre-wrap text-[#475569]">{text}</blockquote>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.evidence_status === 'kb_unavailable' && (
                <p className="text-sm text-[#64748B]">
                  Reference notes unavailable.
                </p>
              )}

              {data.examples.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold text-[#64748B]">
                    Examples
                  </p>
                  <ol className="space-y-1.5">
                    {data.examples.map((ex, i) => (
                      <li key={i} className="text-sm text-[#334155] flex gap-2">
                        <span className="min-w-[1.5rem] font-semibold tabular-nums text-[#64748B]">
                          {i + 1}.
                        </span>
                        <span>{ex}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
