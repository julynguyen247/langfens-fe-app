'use client';

import { motion } from 'framer-motion';
import { GrammarExplainerCard, formatGrammarCategory } from './GrammarExplainerCard';
import type { GrammarAnalysisState } from '@/hooks/useGrammarAnalysis';
import type { GrammarError } from '../../types';

interface Props {
  analysis: GrammarAnalysisState;
  onRetry: () => void;
  graderComment?: string;
  graderBand?: number;
  essayErrors?: GrammarError[];
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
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

export function GrammarBatchView({
  analysis,
  onRetry,
  graderComment,
  graderBand,
  essayErrors = [],
}: Props) {
  const isLoading = analysis.phase === 'detecting' || analysis.phase === 'explaining';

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
            {isLoading
              ? 'Detecting grammar patterns in your essay...'
              : 'Grammar issues and rule explanations found in your essay.'}
          </p>
        </div>
      </motion.div>

      {isLoading && <LoadingSkeleton />}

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
          className="duo-card p-6 text-center"
        >
          <p className="text-sm font-bold text-[#334155]">No grammar issues detected</p>
          {essayErrors.length > 0 && (
            <p className="mt-1 text-sm text-[#64748B]">
              The AI grammar checker runs independently of the grader&apos;s feedback above.
            </p>
          )}
        </div>
      )}

      {analysis.phase === 'idle' && !graderComment && essayErrors.length === 0 && (
        <div className="duo-card p-6 text-center">
          <p className="text-sm font-semibold text-[#64748B]">No grammar data available.</p>
        </div>
      )}
    </div>
  );
}
