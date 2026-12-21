"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { formatQuestionTypeLabel, SKILL_THEMES, type SkillId } from "./colors";
import type {
  CompletionFilter,
  PracticeFilterState,
} from "@/app/practice/components/practiceFilters";
import { SKILL_UNIT_META } from "@/app/practice/components/practiceFilters";

export type SortKey = "newest" | "most_attempted" | "shortest" | "by_type";

const SORT_LABELS: Record<SortKey, string> = {
  newest: "Newest",
  most_attempted: "Most Attempted",
  shortest: "Shortest",
  by_type: "Question Type",
};

const SORT_ORDER: SortKey[] = [
  "newest",
  "most_attempted",
  "shortest",
  "by_type",
];

type PracticeToolbarProps = {
  skill: SkillId;
  query: string;
  onQueryChange: (q: string) => void;
  statusFilter: CompletionFilter;
  onStatusFilterChange: (s: CompletionFilter) => void;
  counts: { all: number; todo: number; done: number };
  activeFilters: PracticeFilterState;
  onClearFilter: (key: "mode" | "part" | "track" | "source" | "type" | "all", value?: string) => void;
  sort: SortKey;
  onSortChange: (s: SortKey) => void;
  total: number;
};

export function PracticeToolbar({
  skill,
  query,
  onQueryChange,
  statusFilter,
  onStatusFilterChange,
  counts,
  activeFilters,
  onClearFilter,
  sort,
  onSortChange,
  total,
}: PracticeToolbarProps) {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const theme = SKILL_THEMES[skill];
  const unitMeta = SKILL_UNIT_META[skill];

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

  const filterChips: Array<{
    key: "mode" | "part" | "track" | "source" | "type";
    value?: string;
    label: string;
  }> = [];

  if (activeFilters.mode === "full") {
    filterChips.push({ key: "mode", label: "Full Mock Tests" });
  } else if (activeFilters.mode === "single" && !activeFilters.part) {
    filterChips.push({ key: "mode", label: "Single Practice" });
  }
  if (activeFilters.part) {
    filterChips.push({
      key: "part",
      label: `${unitMeta.unitLabel} ${activeFilters.part}`,
    });
  }
  if (activeFilters.source) {
    filterChips.push({
      key: "source",
      label: activeFilters.source,
    });
  }
  if (activeFilters.track) {
    filterChips.push({
      key: "track",
      label: activeFilters.track === "ACADEMIC" ? "Academic" : "General Training",
    });
  }
  for (const t of activeFilters.types) {
    filterChips.push({
      key: "type",
      value: t,
      label: formatQuestionTypeLabel(t),
    });
  }

  const tabs: Array<{ id: CompletionFilter; label: string; count: number }> = [
    { id: "all", label: "All Exercises", count: counts.all },
    { id: "todo", label: "Not Started", count: counts.todo },
    { id: "done", label: "Completed", count: counts.done },
  ];

  return (
    <div className="mb-5 space-y-3">
      {/* Main Status Tabs + Search Strip (matches reference container) */}
      <div className="flex flex-col justify-between gap-3 rounded-[18px] border-2 border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-[0_3px_0_#E2E8F0] xl:flex-row xl:items-center">
        {/* Left Status Tabs */}
        <div
          role="tablist"
          aria-label="Filter exercises by completion status"
          className="flex flex-wrap items-center gap-1.5"
        >
          {tabs.map((tab) => {
            const isActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onStatusFilterChange(tab.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3.5 py-1.5 text-[13px] font-extrabold transition-all ${
                  isActive
                    ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText} shadow-[0_2px_0_rgba(15,23,42,0.08)]`
                    : "border-transparent text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                    isActive
                      ? "bg-white text-[#0F172A]"
                      : "bg-[#F1F5F9] text-[#475569]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Pill Search Input with Embedded Tactile Search Button */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          className="relative flex w-full items-center xl:w-[380px] xl:shrink-0"
        >
          <span className="pointer-events-none absolute left-3.5 text-[#64748B]">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </span>

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search by exercise title..."
            aria-label="Search by exercise title"
            className="h-10 w-full rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-24 text-[13.5px] font-semibold text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />

          <div className="absolute right-1.5 flex items-center gap-1">
            {query.trim() && (
              <button
                type="button"
                onClick={() => onQueryChange("")}
                aria-label="Clear search"
                className="flex h-6 w-6 items-center justify-center rounded-full text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#0F172A]"
              >
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            )}
            <button
              type="submit"
              className={`rounded-full border-2 px-3 py-1 text-xs font-extrabold transition-colors ${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText} hover:brightness-95`}
            >
              Search
            </button>
          </div>
        </form>
      </div>

      {/* Sub-Row: View Attempt History Link + Active Chips + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/history"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
          >
            <svg
              className="h-4 w-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M12 7v5l4 2" />
            </svg>
            <span>View Attempt History</span>
          </Link>

          {filterChips.length > 0 && (
            <>
              <span className="h-4 w-[1.5px] bg-[#CBD5E1]" aria-hidden="true" />
              <div className="flex flex-wrap items-center gap-1.5">
                {filterChips.map((chip) => (
                  <span
                    key={`${chip.key}-${chip.value ?? chip.label}`}
                    className={`inline-flex items-center gap-1 rounded-full border-2 px-2.5 py-0.5 text-xs font-extrabold ${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`}
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      onClick={() => onClearFilter(chip.key, chip.value)}
                      aria-label={`Remove ${chip.label} filter`}
                      className="inline-flex items-center justify-center rounded-full hover:opacity-75"
                    >
                      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M18 6 6 18" />
                        <path d="m6 6 12 12" />
                      </svg>
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => onClearFilter("all")}
                  className="text-xs font-extrabold text-[#B91C1C] hover:underline"
                >
                  Clear all
                </button>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-[#64748B] tabular-nums">
            {total} {total === 1 ? "exercise" : "exercises"}
          </span>

          <div className="relative" ref={sortRef}>
            <button
              type="button"
              onClick={() => setSortOpen((v) => !v)}
              aria-expanded={sortOpen}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border-2 border-[#E2E8F0] bg-white px-3 text-xs font-extrabold text-[#334155] shadow-[0_2px_0_#E2E8F0] transition-colors hover:border-[#CBD5E1] hover:text-[#0F172A]"
            >
              <span>Sort: {SORT_LABELS[sort]}</span>
              <svg
                className={`h-3.5 w-3.5 transition-transform ${sortOpen ? "rotate-180" : ""}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            <AnimatePresence>
              {sortOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.12 }}
                  className="absolute right-0 mt-2 z-30 min-w-[176px] overflow-hidden rounded-[14px] border-2 border-[#E2E8F0] bg-white py-1 shadow-[0_6px_0_rgba(15,23,42,0.08)]"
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
                        className={`w-full px-3.5 py-2 text-left text-xs font-bold transition-colors ${
                          isActive
                            ? `${theme.activeTabBg} ${theme.accentText}`
                            : "text-[#334155] hover:bg-[#F8FAFC]"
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
    </div>
  );
}
