'use client';

import { motion } from 'framer-motion';
import { GrammarExplainerCard, formatGrammarCategory } from './GrammarExplainerCard';
import type { GrammarAnalysisState } from '@/hooks/useGrammarAnalysis';
import type { GrammarError } from '../../types';

export interface GrammarRuleItem {
  id?: string;
  text: string;
  category?: string;
}

interface Props {
  analysis: GrammarAnalysisState;
  onRetry: () => void;
  graderComment?: string;
  graderBand?: number;
  essayErrors?: GrammarError[];
  grammarRules?: GrammarRuleItem[];
}

const SENTENCE_END_RE = /[.!?]["')\]]*(?=\s|$)/g;
const ABBREV_END_RE = /\b(?:e\.g|i\.e|vs|etc|dr|mr|mrs|ms|prof|fig|no)\.$/i;

// ponytail: backend grade_service slices grammar_rules at [:400], which can end mid-word; repair to a clean sentence or word boundary.
export function formatGrammarRuleSnippet(raw: string, maxLength = 380): string {
  const text = raw.trim();
  if (!text) return "";

  const endsWithSentence = /[.!?]["')\]]*$/.test(text);
  const findLastSentenceEnd = (input: string, minPos: number): number => {
    let lastEnd = -1;
    SENTENCE_END_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = SENTENCE_END_RE.exec(input)) !== null) {
      const endPos = match.index + match[0].length;
      if (endPos < minPos) continue;
      const prefix = input.slice(0, endPos);
      if (ABBREV_END_RE.test(prefix)) continue;
      lastEnd = endPos;
    }
    return lastEnd;
  };

  if (text.length <= maxLength && endsWithSentence) {
    return text;
  }

  const window = text.length > maxLength ? text.slice(0, maxLength) : text;
  const lastSentenceEnd = findLastSentenceEnd(window, 15);

  if (!endsWithSentence && lastSentenceEnd > 0) {
    return window.slice(0, lastSentenceEnd).trim();
  }

  if (text.length <= maxLength && text.length < 340) {
    return text;
  }

  if (lastSentenceEnd >= Math.floor(maxLength * 0.45)) {
    return window.slice(0, lastSentenceEnd).trim();
  }

  // Drop the potentially sliced final word so we never end mid-word.
  const cutBase = text.length > maxLength ? window : text.slice(0, text.length - 1);
  const wordTrimmed = cutBase
    .replace(/\s+\S*$/, "")
    .replace(/[,;:\-–—(\[]+$/, "")
    .trim();
  return wordTrimmed ? `${wordTrimmed}…` : text;
}

function LoadingSkeleton({ phase }: { phase: 'detecting' | 'explaining' }) {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className="duo-card p-4 sm:p-5 flex items-center gap-3 border-[#93C5FD] bg-[#EFF6FF]/60">
        <span
          className="h-5 w-5 shrink-0 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#0F172A] leading-tight">
            {phase === 'explaining'
              ? 'Generating rule explanations…'
              : 'Scanning your essay for grammar patterns…'}
          </p>
          <p className="mt-0.5 text-xs font-medium text-[#475569] leading-tight">
            {phase === 'explaining'
              ? 'Preparing examples and fixes for each detected issue.'
              : 'Running AI grammar detection — this usually takes a few seconds.'}
          </p>
        </div>
      </div>
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="duo-card p-5 sm:p-6 animate-pulse"
        >
          <div className="flex items-center gap-2 mb-3">
            <div className="h-5 w-20 bg-slate-200 rounded-[6px]" />
          </div>
          <div className="h-4 w-3/4 bg-slate-200 rounded-[6px] mb-2" />
          <div className="h-4 w-1/2 bg-slate-100 rounded-[6px]" />
        </div>
      ))}
    </div>
  );
}

function EssayErrorsPanel({ errors }: { errors: GrammarError[] }) {
  if (errors.length === 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.1, ease: 'easeOut' }}
      className="duo-card p-5 sm:p-6"
    >
      <div className="flex items-center gap-3 mb-4">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]">
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01" />
          </svg>
        </span>
        <div>
          <p className="text-sm font-bold text-[#0F172A] leading-tight">
            Grammar issues in your essay
          </p>
          <p className="mt-0.5 text-xs font-medium tabular-nums text-[#64748B] leading-tight">
            {errors.length} {errors.length === 1 ? 'issue' : 'issues'} the grader spotted in your submission
          </p>
        </div>
      </div>
      <div className="space-y-3">
        {errors.map((e, i) => (
          <div
            key={i}
            className="duo-card-sm bg-[#F8FAFC] p-4 space-y-2"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[11.5px] font-bold text-[#1D4ED8]">
                {formatGrammarCategory(e.category || 'grammar')}
              </span>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-[#1E293B]">
                <span className="font-semibold text-[#DC2626]">You wrote: </span>
                <span className="italic">&ldquo;{e.quote}&rdquo;</span>
              </p>
              <p className="text-sm text-[#1E293B]">
                <span className="font-semibold text-[#1D4ED8]">Suggested: </span>
                <span className="italic">&ldquo;{e.fix}&rdquo;</span>
              </p>
            </div>
            {e.reason && (
              <p className="text-xs text-[#64748B] pt-2 border-t border-[#E2E8F0]">
                <span className="font-semibold text-[#334155]">Why: </span>
                {e.reason}
              </p>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function GraderAnalysisPanel({ comment, band }: { comment: string; band?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.05, ease: 'easeOut' }}
      className="duo-card p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-xs font-bold text-[#1D4ED8] uppercase tracking-wider">
          Grader&apos;s analysis
        </p>
        {typeof band === 'number' && (
          <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums text-[#1D4ED8]">
            Band {band.toFixed(1)}
          </span>
        )}
      </div>
      <p className="text-sm sm:text-[15px] text-[#334155] leading-relaxed">
        {comment}
      </p>
    </motion.div>
  );
}

function GrammarRulesPanel({ rules }: { rules: GrammarRuleItem[] }) {
  if (rules.length === 0) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: 0.12, ease: 'easeOut' }}
      className="duo-card p-5 sm:p-6"
    >
      <div className="mb-4">
        <p className="text-sm font-bold text-[#0F172A] leading-tight">
          Matched grammar rules
        </p>
        <p className="mt-0.5 text-xs font-medium text-[#64748B] leading-tight">
          Reference rules retrieved for your grammatical range &amp; accuracy review
        </p>
      </div>
      <div className="space-y-3">
        {rules.map((rule, i) => (
          <div key={rule.id || i} className="duo-card-sm bg-[#F8FAFC] p-4 space-y-1.5">
            {rule.category && (
              <span className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[11.5px] font-bold text-[#1D4ED8]">
                {formatGrammarCategory(rule.category)}
              </span>
            )}
            <p className="text-sm text-[#1E293B] leading-relaxed whitespace-pre-wrap">
              {formatGrammarRuleSnippet(rule.text)}
            </p>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export function GrammarBatchView({
  analysis,
  onRetry,
  graderComment,
  graderBand,
  essayErrors = [],
  grammarRules = [],
}: Props) {
  const validRules = grammarRules.filter((r) => typeof r?.text === 'string' && r.text.trim().length > 0);

  return (
    <div className="space-y-5">
      <motion.div
        className="flex items-center gap-3"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
      >
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]">
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h7m7-4l2 2 4-4" />
          </svg>
        </span>
        <div>
          <p className="text-base font-bold text-[#0F172A] leading-tight">
            Grammar
          </p>
          <p className="mt-0.5 text-xs font-medium text-[#64748B] leading-tight">
            {analysis.phase === 'detecting'
              ? 'Detecting grammar patterns in your essay...'
              : analysis.phase === 'explaining'
                ? 'Generating rule explanations for detected issues...'
                : 'Grammar issues and rule explanations found in your essay.'}
          </p>
        </div>
      </motion.div>

      {(analysis.phase === 'detecting' || analysis.phase === 'explaining') && (
        <LoadingSkeleton phase={analysis.phase} />
      )}

      {analysis.phase === 'error' && (
        <div className="duo-card !border-[#FDA4AF] !shadow-[0_4px_0_#FECDD3] p-6 text-center">
          <p role="alert" className="text-sm font-bold text-[#B91C1C] mb-4">
            Analysis failed
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {graderComment && <GraderAnalysisPanel comment={graderComment} band={graderBand} />}
      {essayErrors.length > 0 && <EssayErrorsPanel errors={essayErrors} />}

      {analysis.phase === 'done' && analysis.rows.length > 0 && (
        <>
          <motion.div
            className="flex items-center justify-between flex-wrap gap-3"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
          >
            <h3 className="text-base font-bold tabular-nums text-[#0F172A]">
              {analysis.rows.length} grammar {analysis.rows.length === 1 ? 'issue' : 'issues'} found
            </h3>
            <div className="flex gap-2 flex-wrap">
              {Object.entries(analysis.categoryCounts).map(([cat, count]) => (
                <span
                  key={cat}
                  className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums text-[#1D4ED8]"
                >
                  {formatGrammarCategory(cat)}: {count}
                </span>
              ))}
            </div>
          </motion.div>

          {analysis.failedCount > 0 && (
            <p className="text-xs font-medium tabular-nums text-[#64748B]">
              {analysis.failedCount} of {analysis.rows.length} issues could not be explained.
            </p>
          )}

          <div className="space-y-4">
            {analysis.rows.map(({ key, errorText, explanation }, i) => (
              <GrammarExplainerCard
                key={key}
                data={explanation}
                errorText={errorText}
                defaultExpanded={i < 2}
              />
            ))}
          </div>
        </>
      )}

      {analysis.phase === 'done' && analysis.rows.length === 0 && (
        <div
          role="status"
          className="duo-card !border-[#86EFAC] bg-[#F0FDF4]/60 p-6 text-center"
        >
          <p className="text-sm font-bold text-[#15803D]">No grammar issues detected</p>
          <p className="mt-1 text-sm text-[#334155]">
            {essayErrors.length > 0
              ? "The AI grammar checker runs independently of the grader's feedback above."
              : 'No inline grammar errors detected in this essay.'}
          </p>
        </div>
      )}

      {validRules.length > 0 && <GrammarRulesPanel rules={validRules} />}

      {analysis.phase === 'idle' && !graderComment && essayErrors.length === 0 && validRules.length === 0 && (
        <div role="status" className="duo-card p-6 text-center">
          <p className="text-sm font-semibold text-[#334155]">
            No inline grammar errors detected in this essay.
          </p>
        </div>
      )}
    </div>
  );
}
