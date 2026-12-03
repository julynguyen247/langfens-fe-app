'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WordDiff } from '../WordDiff';
import type { GrammarExplainResponse } from '@/types/writing';

const CATEGORY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  tense: { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200' },
  'subject-verb': { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  'word-order': { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' },
  article: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  preposition: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' },
  pronoun: { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-200' },
  collocation: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  other: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' },
};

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
        className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6"
        data-testid="grammar-explainer-card"
      >
        <p className="break-words text-sm font-semibold text-[var(--text-body)]">{errorText}</p>
        <p className="mt-2 text-sm text-[var(--text-muted)]">Không thể giải thích lỗi này</p>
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
      className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white overflow-hidden hover:-translate-y-[2px] hover:border-[var(--primary)] transition-all duration-150"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      data-testid="grammar-explainer-card"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="w-full p-6 text-left flex items-start justify-between gap-4"
      >
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className={`px-3 py-1 rounded-full text-xs font-bold border-[2px] ${colors.bg} ${colors.text} ${colors.border}`}>
              {data.category}
            </span>
            <span className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-3 py-1 text-xs font-bold text-[var(--text-body)]">
              {citations?.length ? 'Có căn cứ KB' : 'Chưa đủ nguồn KB'}
            </span>
          </div>
          <p className="text-sm text-[var(--text-body)]">
            <WordDiff original={errorText} improved={data.correct_form} side="inline" />
          </p>
        </div>
        <span
          aria-hidden="true"
          className="text-[var(--text-muted)] text-lg transition-transform duration-200"
          style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
        >
          ▾
        </span>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="px-6 pb-6 space-y-4">
              <div className="rounded-[1.5rem] border-[2px] border-blue-200 bg-blue-50 p-4">
                <p
                  className="text-xs font-bold text-blue-800 mb-1"
                  style={{ fontFamily: 'var(--font-heading)' }}
                >
                  Grammar Rule
                </p>
                <p className="text-sm text-blue-900 leading-relaxed">{data.rule_description}</p>
              </div>

              <div>
                <p
                  className="text-xs font-bold text-[var(--text-muted)] mb-1"
                  style={{ fontFamily: 'var(--font-heading)' }}
                >
                  Explanation
                </p>
                <p className="text-sm text-[var(--text-body)] leading-relaxed">{data.explanation}</p>
              </div>

              {!!citations?.length && (
                <div className="rounded-[1.5rem] border-[2px] border-[var(--border)] bg-[var(--background)] p-4">
                  <p className="mb-2 text-xs font-bold text-[var(--text-muted)]">Nguồn tham khảo</p>
                  <ul className="space-y-3">
                    {citations.map(({ id, source, text }) => (
                      <li key={id} className="break-words text-sm text-[var(--text-body)]">
                        <p className="font-semibold">{source}</p>
                        <blockquote className="mt-1 whitespace-pre-wrap">{text}</blockquote>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.evidence_status === 'kb_unavailable' && (
                <p className="text-sm text-[var(--text-muted)]">
                  Không thể truy cập kho kiến thức lúc này.
                </p>
              )}

              {data.examples.length > 0 && (
                <div>
                  <p
                    className="text-xs font-bold text-[var(--text-muted)] mb-2"
                    style={{ fontFamily: 'var(--font-heading)' }}
                  >
                    Examples
                  </p>
                  <ol className="space-y-1.5">
                    {data.examples.map((ex, i) => (
                      <li key={i} className="text-sm text-[var(--text-body)] flex gap-2">
                        <span
                          className="text-[var(--text-muted)] font-bold min-w-[1.5rem]"
                          style={{ fontFamily: 'var(--font-mono)' }}
                        >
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
