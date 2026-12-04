"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GrammarExplainerCard } from "../grammar/GrammarExplainerCard";
import { WordDiff } from "../WordDiff";
import { useGrammarSingleExplain } from "@/hooks/useGrammarExplain";
import type { SentenceComparison } from "@/types/writing";

interface Props {
  comparisons: SentenceComparison[];
}

function ComparisonRow({ sc }: { sc: SentenceComparison }) {
  const [showExplain, setShowExplain] = useState(false);
  const { data, isLoading, isError, explain } = useGrammarSingleExplain();

  const handleExplain = () => {
    if (showExplain) {
      setShowExplain(false);
      return;
    }
    setShowExplain(true);
    if (!data) {
      explain({
        error_text: sc.original,
        context: sc.original,
        correct_form: sc.improved,
      });
    }
  };

  return (
    <div
      className="duo-card p-5 space-y-3"
      data-testid="sentence-comparison-row"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-[14px] border-2 border-[#FDA4AF]/70 bg-[#FFF1F2]/50 p-3.5">
          <p className="text-xs font-bold text-[#B91C1C] mb-1">Original</p>
          <p className="text-sm text-[#1E293B] leading-relaxed break-words">
            <WordDiff original={sc.original} improved={sc.improved} side="left" />
          </p>
        </div>
        <div className="rounded-[14px] border-2 border-[#86EFAC] bg-[#F0FDF4]/60 p-3.5">
          <p className="text-xs font-bold text-[#15803D] mb-1">Improved</p>
          <p className="text-sm text-[#1E293B] leading-relaxed break-words">
            <WordDiff original={sc.original} improved={sc.improved} side="right" />
          </p>
        </div>
      </div>

      <p className="text-sm text-[#64748B] leading-relaxed">{sc.explanation}</p>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center h-6 px-2.5 rounded-full text-xs font-bold border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] capitalize">
          {sc.category}
        </span>
        {sc.severity && (
          <span
            className={`inline-flex items-center h-6 px-2.5 rounded-full text-xs font-bold border-2 capitalize ${
              sc.severity === "high"
                ? "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
                : sc.severity === "medium"
                  ? "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
                  : "bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]"
            }`}
          >
            {sc.severity}
          </span>
        )}
        {sc.category === "grammar" && (
          <button
            type="button"
            onClick={handleExplain}
            className="duo-btn-primary ml-auto h-9 px-3.5 text-xs cursor-pointer"
          >
            {showExplain ? "Hide explanation" : "Explain this error"}
          </button>
        )}
      </div>

      <AnimatePresence>
        {showExplain && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden pt-2"
          >
            {isLoading && (
              <div className="rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 animate-pulse">
                <div className="h-4 w-3/4 bg-[#E2E8F0] rounded-[6px] mb-2" />
                <div className="h-4 w-1/2 bg-[#E2E8F0] rounded-[6px]" />
              </div>
            )}
            {isError && (
              <p className="text-sm text-[#DC2626]">Failed to load explanation.</p>
            )}
            {data && (
              <GrammarExplainerCard data={data} errorText={sc.original} defaultExpanded />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function SentenceComparisonTable({ comparisons }: Props) {
  if (comparisons.length === 0) {
    return (
      <div className="duo-card p-8 text-center">
        <p className="text-sm font-medium text-[#64748B]">
          No sentence comparisons available.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="sentence-comparison-table">
      <h2 className="text-base font-bold text-[#0F172A]">
        Sentence-by-sentence improvements
      </h2>
      {comparisons.map((sc, i) => (
        <ComparisonRow key={i} sc={sc} />
      ))}
    </div>
  );
}
