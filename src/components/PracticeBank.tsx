"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/ui/EmptyState";
import type { SkillId } from "./practice/colors";
import { PracticeCard } from "./practice/PracticeCard";
import { PracticeToolbar, type SortKey } from "./practice/PracticeToolbar";
import { SkeletonPracticeCard } from "./practice/SkeletonPracticeCard";
import type {
  CompletionFilter,
  PracticeFilterState,
} from "@/app/practice/components/practiceFilters";

export type PracticeItem = {
  id: string;
  title: string;
  summary: string;
  section?: string;
  thumb?: string;
  imageUrl?: string;
  attempts?: number;
  done: boolean;
  tags?: string[];
  skill?: string;
  slug: string;
  level?: string;
  durationMin?: number;
  questionTypes?: string[];
  questionTypeLabels?: string[];
  totalQuestions?: number;
  passages?: number;
  sections?: number;
  examMode?: string;
  partNumber?: number | null;
  unitLabel?: string;
  track?: string;
  sourceName?: string;
  source?: string;
  categoryLabel?: string;
  minWords?: number;
  lastScore?: number;
  createdAt?: string;
  examType?: number | string;
};

export type PracticeBankProps = {
  items?: PracticeItem[];
  pageSize?: number;
  className?: string;
  skill: string;
  activeFilters: PracticeFilterState;
  onClearFilter: (key: "mode" | "part" | "track" | "source" | "type" | "all", value?: string) => void;
  loading?: boolean;
};

function compareBySortKey(a: PracticeItem, b: PracticeItem, key: SortKey): number {
  let aHas = false;
  let bHas = false;
  let aN: number | undefined;
  let bN: number | undefined;
  let aS: string | undefined;
  let bS: string | undefined;

  if (key === "newest") {
    if (a.createdAt) {
      const t = Date.parse(a.createdAt);
      if (!Number.isNaN(t)) {
        aN = t;
        aHas = true;
      }
    }
    if (b.createdAt) {
      const t = Date.parse(b.createdAt);
      if (!Number.isNaN(t)) {
        bN = t;
        bHas = true;
      }
    }
  } else if (key === "most_attempted") {
    if (typeof a.attempts === "number") {
      aN = a.attempts;
      aHas = true;
    }
    if (typeof b.attempts === "number") {
      bN = b.attempts;
      bHas = true;
    }
  } else if (key === "shortest") {
    if (typeof a.durationMin === "number" && a.durationMin >= 1) {
      aN = a.durationMin;
      aHas = true;
    }
    if (typeof b.durationMin === "number" && b.durationMin >= 1) {
      bN = b.durationMin;
      bHas = true;
    }
  } else {
    const ap = a.questionTypes?.[0] ?? a.tags?.[0];
    if (ap) {
      aS = ap.toLowerCase();
      aHas = true;
    }
    const bp = b.questionTypes?.[0] ?? b.tags?.[0];
    if (bp) {
      bS = bp.toLowerCase();
      bHas = true;
    }
  }

  if (aHas && !bHas) return -1;
  if (!aHas && bHas) return 1;
  if (!aHas && !bHas) return 0;

  if (key === "newest" || key === "most_attempted") {
    return (bN as number) - (aN as number);
  }
  if (key === "shortest") {
    return (aN as number) - (bN as number);
  }
  const as = aS as string;
  const bs = bS as string;
  return as < bs ? -1 : as > bs ? 1 : 0;
}

export default function PracticeBank({
  items = [],
  pageSize = 12,
  className = "",
  skill,
  activeFilters,
  onClearFilter,
  loading = false,
}: PracticeBankProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CompletionFilter>("all");
  const [page, setPage] = useState(1);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("newest");

  const skillId: SkillId =
    skill === "reading" ||
    skill === "listening" ||
    skill === "writing" ||
    skill === "speaking"
      ? skill
      : "reading";

  // Search-filtered pool (used to compute accurate tab counts)
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    const arr = [...items];
    arr.sort((a, b) => compareBySortKey(a, b, sort));
    if (!q) return arr;
    return arr.filter((it) => {
      const hay = `${it.title} ${it.summary} ${it.sourceName ?? ""} ${it.unitLabel ?? ""} ${it.categoryLabel ?? ""} ${(it.questionTypes ?? []).join(" ")} ${(it.questionTypeLabels ?? []).join(" ")} ${(it.tags ?? []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query, sort]);

  const counts = useMemo(() => {
    let done = 0;
    for (const it of searched) {
      if (it.done) done += 1;
    }
    return {
      all: searched.length,
      done,
      todo: searched.length - done,
    };
  }, [searched]);

  const filtered = useMemo(() => {
    if (statusFilter === "done") return searched.filter((it) => it.done);
    if (statusFilter === "todo") return searched.filter((it) => !it.done);
    return searched;
  }, [searched, statusFilter]);

  const total = filtered.length;
  const maxPage = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, maxPage);
  const start = (currentPage - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);

  const goPage = (p: number) => setPage(Math.max(1, Math.min(p, maxPage)));

  function handleGoToExam(item: PracticeItem) {
    setLoadingId(item.id);
    router.push(`/do-test/${skillId}/start/${item.id}`);
  }

  return (
    <section className={`w-full ${className}`}>
      <PracticeToolbar
        skill={skillId}
        query={query}
        onQueryChange={(q) => {
          setQuery(q);
          setPage(1);
        }}
        statusFilter={statusFilter}
        onStatusFilterChange={(next) => {
          setStatusFilter(next);
          setPage(1);
        }}
        counts={counts}
        activeFilters={activeFilters}
        onClearFilter={(key, value) => {
          onClearFilter(key, value);
          setPage(1);
        }}
        sort={sort}
        onSortChange={setSort}
        total={total}
      />

      {/* 4-Column Tactile Exercise Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonPracticeCard key={i} />
          ))}
        </div>
      ) : pageItems.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {pageItems.map((it, index) => (
            <PracticeCard
              key={it.id}
              item={it}
              index={index}
              skill={skillId}
              onStart={() => handleGoToExam(it)}
              loading={loadingId === it.id}
            />
          ))}
        </div>
      ) : (
        <div className="duo-card pb-10">
          <EmptyState
            icon={
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.1}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            }
            title={
              statusFilter === "done"
                ? "No completed exercises yet"
                : "No exercises match your filters"
            }
            subtitle={
              statusFilter === "done"
                ? "Complete any exercise in this skill to track your finished tests and band scores here."
                : "Try clearing your search query or adjusting the passage, track, or question-type filters."
            }
          />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setStatusFilter("all");
                onClearFilter("all");
              }}
              className="duo-btn-secondary inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-extrabold"
            >
              Reset all filters
            </button>
          </div>
        </div>
      )}

      {/* Duolingo 3D Tactile Pagination */}
      {!loading && total > pageSize && (
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => goPage(currentPage - 1)}
            disabled={currentPage === 1}
            aria-label="Previous page"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:text-[#1D4ED8] active:translate-y-[1px] disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>

          {Array.from({ length: Math.min(5, maxPage) }, (_, i) => {
            let pageNum: number;
            if (maxPage <= 5) pageNum = i + 1;
            else if (currentPage <= 3) pageNum = i + 1;
            else if (currentPage >= maxPage - 2) pageNum = maxPage - 4 + i;
            else pageNum = currentPage - 2 + i;
            const active = pageNum === currentPage;
            return (
              <button
                type="button"
                key={pageNum}
                onClick={() => goPage(pageNum)}
                className={`inline-flex h-10 min-w-10 items-center justify-center rounded-full border-2 px-3 pt-[1px] text-sm font-extrabold leading-none tabular-nums transition-all active:translate-y-[1px] ${
                  active
                    ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#38BDF8] hover:text-[#1D4ED8]"
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => goPage(currentPage + 1)}
            disabled={currentPage === maxPage}
            aria-label="Next page"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:text-[#1D4ED8] active:translate-y-[1px] disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
