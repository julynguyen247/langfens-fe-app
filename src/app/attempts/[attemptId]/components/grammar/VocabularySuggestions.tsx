'use client';

import { motion } from 'framer-motion';
import { WordDiff } from '../WordDiff';
import type { SentenceComparison } from '@/types/writing';

interface Props {
  sentenceComparisons: SentenceComparison[];
  vocabularyFeedback: string;
  keyImprovements: string[];
  studentBand?: number;
  stepUpBand?: number;
  targetBand?: number;
}

const MAX_SUGGESTIONS = 5;

export function VocabularySuggestions({
  sentenceComparisons,
  vocabularyFeedback,
  keyImprovements,
  studentBand,
  stepUpBand,
  targetBand,
}: Props) {
  const vocabItems = sentenceComparisons
    .filter((sc) => sc.category === 'vocabulary')
    .slice(0, MAX_SUGGESTIONS);

  const hasBands = studentBand !== undefined && stepUpBand !== undefined && targetBand !== undefined;
  const journeyLabel = hasBands
    ? `Path to Band ${targetBand!.toFixed(1)} — start at ${studentBand!.toFixed(1)}, aim first for ${stepUpBand!.toFixed(1)}`
    : 'Key improvements';

  if (vocabItems.length === 0 && !vocabularyFeedback && keyImprovements.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4" data-testid="vocabulary-suggestions">
      <h3 className="text-base font-bold text-[#0F172A]">
        Vocabulary suggestions
      </h3>

      {vocabularyFeedback && (
        <motion.div
          className="rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF]/70 p-5 shadow-[0_4px_0_#BFDBFE]"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        >
          <p className="text-sm text-[#1E293B] leading-relaxed">{vocabularyFeedback}</p>
        </motion.div>
      )}

      {vocabItems.length > 0 && (
        <div className="space-y-3">
          {vocabItems.map((item, i) => (
            <motion.div
              key={i}
              className="duo-card p-5"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.05, ease: 'easeOut' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
                <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <p className="text-xs font-bold text-[#64748B] mb-1">Current</p>
                  <p className="text-sm text-[#1E293B] break-words">
                    <WordDiff original={item.original} improved={item.improved} side="left" />
                  </p>
                </div>
                <div className="rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF]/50 p-3.5">
                  <p className="text-xs font-bold text-[#1D4ED8] mb-1">Suggested</p>
                  <p className="text-sm text-[#1E293B] break-words">
                    <WordDiff original={item.original} improved={item.improved} side="right" />
                  </p>
                </div>
              </div>
              {item.explanation && (
                <p className="mt-2.5 text-sm text-[#475569] leading-relaxed">{item.explanation}</p>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {keyImprovements.length > 0 && (
        <motion.div
          className="duo-card p-5"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.1, ease: 'easeOut' }}
        >
          <p
            className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-1"
            data-testid="key-improvements-label"
          >
            Key improvements
          </p>
          <p
            className="text-xs font-medium tabular-nums text-[#64748B] mb-3"
            data-testid="key-improvements-journey"
          >
            {journeyLabel}
          </p>
          <ul className="space-y-2">
            {keyImprovements.map((item, i) => (
              <li key={i} className="text-sm text-[#1E293B] flex gap-2">
                <span className="min-w-[1.5rem] font-semibold tabular-nums text-[#2563EB]">
                  {i + 1}.
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      )}
    </div>
  );
}
