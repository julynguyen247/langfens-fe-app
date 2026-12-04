"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { SkillId } from "./colors";
import { formatQuestionTypeLabel } from "./colors";

export type SortKey = "newest" | "most_attempted" | "shortest" | "by_type";

const SORT_LABELS: Record<SortKey, string> = {
  newest: "Newest",
  most_attempted: "Most attempted",
  shortest: "Shortest",
  by_type: "By question type",
};

const SORT_ORDER: SortKey[] = [
  "newest",
  "most_attempted",
  "shortest",
  "by_type",
];

type QuestionType = { type: string; count: number };

type PracticeToolbarProps = {
  skill: SkillId;
  query: string;
  onQueryChange: (q: string) => void;
  showFilter: boolean;
  onShowFilter: (b: boolean) => void;
  selectedTypes: string[];
  onSelectedTypesChange: (t: string[]) => void;
  questionTypes: QuestionType[];
  sort: SortKey;
  onSortChange: (s: SortKey) => void;
  total: number;
  visible: number;
};

function CaretDown() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function PracticeToolbar({
  query,
  onQueryChange,
  showFilter,
  onShowFilter,
  selectedTypes,
  onSelectedTypesChange,
  questionTypes,
  sort,
  onSortChange,
  total,
  visible,
}: PracticeToolbarProps) {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sortOpen) return;
    function onDown(e: MouseEvent) {
      if (!sortRef.current) return;
      if (!sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [sortOpen]);

  function toggleType(t: string) {
    if (selectedTypes.includes(t)) {
      onSelectedTypesChange(selectedTypes.filter((x) => x !== t));
    } else {
      onSelectedTypesChange([...selectedTypes, t]);
    }
  }

  return (
    <>
      {/* Top row: search + filter + sort (identical h-11 44px height & 1px border) */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full max-w-xl flex-1">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]">
            <SearchIcon />
          </span>
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search exams..."
            className="h-11 w-full rounded-full border border-[#E2E8F0] bg-white pl-11 pr-4 text-sm font-normal text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
          />
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          {questionTypes.length > 0 && (
            <button
              type="button"
              onClick={() => onShowFilter(!showFilter)}
              className={`inline-flex h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold transition-colors ${
                showFilter || selectedTypes.length > 0
                  ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                  : "border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]"
              }`}
            >
              <span>Filter</span>
              {selectedTypes.length > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563EB] px-1.5 text-xs font-bold text-white tabular-nums">
                  {selectedTypes.length}
                </span>
              )}
            </button>
          )}

          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => setSortOpen((v) => !v)}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-5 text-sm font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
            >
              <span>Sort: {SORT_LABELS[sort]}</span>
              <CaretDown />
            </button>

            <AnimatePresence>
              {sortOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12, ease: "easeOut" }}
                  className="absolute left-0 sm:left-auto sm:right-0 mt-2 z-30 min-w-[200px] overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white py-1 shadow-md"
                >
                  {SORT_ORDER.map((key) => {
                    const isActive = sort === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          onSortChange(key);
                          setSortOpen(false);
                        }}
                        className={`w-full px-4 py-2 text-left text-sm transition-colors ${
                          isActive
                            ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                            : "font-medium text-[#334155] hover:bg-[#F8FAFC]"
                        }`}
                      >
                        {SORT_LABELS[key]}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Filter panel */}
      <AnimatePresence>
        {showFilter && questionTypes.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-6 overflow-hidden"
          >
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-sm font-bold text-[#0F172A]">
                  Filter by question type
                </span>
                {selectedTypes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectedTypesChange([])}
                    className="text-xs font-semibold text-[#DC2626] transition-colors hover:text-[#B91C1C]"
                  >
                    Clear all
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {questionTypes.map((qt) => {
                  const isActive = selectedTypes.includes(qt.type);
                  return (
                    <button
                      type="button"
                      key={qt.type}
                      onClick={() => toggleType(qt.type)}
                      className={`inline-flex h-8 items-center rounded-full border px-3 text-xs font-semibold transition-colors ${
                        isActive
                          ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <span>{formatQuestionTypeLabel(qt.type)}</span>
                      <span className="ml-1.5 text-[#64748B] tabular-nums">
                        ({qt.count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active filter chips when panel is closed */}
      {selectedTypes.length > 0 && !showFilter && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#64748B]">
            Active filters:
          </span>
          {selectedTypes.map((type) => {
            const label = formatQuestionTypeLabel(type);
            return (
              <span
                key={type}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#2563EB] bg-[#EFF6FF] px-3 text-xs font-semibold text-[#1D4ED8]"
              >
                <span>{label}</span>
                <button
                  type="button"
                  onClick={() =>
                    onSelectedTypesChange(selectedTypes.filter((t) => t !== type))
                  }
                  className="inline-flex items-center justify-center text-[#1D4ED8] transition-opacity hover:opacity-70"
                  aria-label={`Remove ${label} filter`}
                >
                  <CloseIcon />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Results count */}
      <div className="mb-4 text-sm text-[#64748B] tabular-nums">
        Showing{" "}
        <span className="font-semibold text-[#0F172A]">{visible}</span> of{" "}
        <span className="font-semibold text-[#0F172A]">{total}</span> exams
      </div>
    </>
  );
}
