"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getCourses } from "@/services/courses";
import { EmptyState } from "@/components/ui/EmptyState";

type Course = {
  id: string;
  slug: string;
  title: string;
  descriptionMd?: string;
  category?: string;
  level?: string;
  status: string;
  lessonCount?: number;
  lessons?: { id: string; title: string }[];
};

const CATEGORIES = [
  "ALL",
  "GRAMMAR",
  "IELTS_GENERAL",
  "IELTS_ACADEMIC",
  "GENERAL_ENGLISH",
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  ALL: "All",
  GRAMMAR: "Grammar",
  IELTS_GENERAL: "IELTS General",
  IELTS_ACADEMIC: "IELTS Academic",
  GENERAL_ENGLISH: "General English",
  ACADEMIC_ENGLISH: "Academic English",
  BUSINESS_ENGLISH: "Business English",
  SKILL_READING: "Reading",
  SKILL_LISTENING: "Listening",
  SKILL_WRITING: "Writing",
  SKILL_SPEAKING: "Speaking",
  TOEIC: "TOEIC",
  TOEFL: "TOEFL",
};

const ACRONYMS = new Set(["IELTS", "TOEIC", "TOEFL"]);

function formatCategoryLabel(category?: string): string {
  if (!category) return "Course";
  const key = category.trim().toUpperCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  return key
    .replace(/^SKILL_/, "")
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) =>
      ACRONYMS.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(" ");
}

function formatLevelLabel(level?: string): string {
  if (!level) return "";
  const trimmed = level.trim();
  if (/^[ABC][12]$/i.test(trimmed)) return trimmed.toUpperCase();
  return trimmed
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function stripMarkdown(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\\n/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(^|\s)[-*+]\s+/g, "$1")
    .replace(/[#>*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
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

function CourseBookIcon() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 12;

  useEffect(() => {
    async function fetchCourses() {
      try {
        setLoading(true);
        const res = await getCourses({ status: "Published" });
        const data = (res as any)?.data?.data ?? [];
        setCourses(Array.isArray(data) ? data : []);
      } catch (e) {
        console.error("Failed to fetch courses:", e);
        setCourses([]);
      } finally {
        setLoading(false);
      }
    }
    fetchCourses();
  }, []);

  const filtered = useMemo(() => {
    let list = courses;

    if (categoryFilter !== "ALL") {
      list = list.filter(
        (c) => c.category?.trim().toUpperCase() === categoryFilter
      );
    }

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          stripMarkdown(c.descriptionMd).toLowerCase().includes(q)
      );
    }

    return list;
  }, [courses, categoryFilter, query]);

  const total = filtered.length;
  const maxPage = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, maxPage);
  const start = (current - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);

  const go = (p: number) => setPage(Math.min(Math.max(1, p), maxPage));

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
          <span className="ml-3 text-sm font-semibold text-[#64748B]">
            Loading courses...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="duo-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Courses
            </h1>
            <p className="mt-1 text-sm font-medium text-[#64748B]">
              Browse Grammar, IELTS, and General English courses.
            </p>
          </div>

          {/* Search */}
          <div className="relative w-full md:w-72">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]">
              <SearchIcon />
            </span>
            <input
              value={query}
              onChange={(e) => {
                setPage(1);
                setQuery(e.target.value);
              }}
              placeholder="Search courses..."
              className="duo-input h-11 w-full md:w-72 pl-10 pr-4 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
            />
          </div>
        </div>

        {/* Categories */}
        <div className="mt-4 flex flex-wrap gap-2.5">
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            const label = CATEGORY_LABELS[cat];
            return (
              <button
                type="button"
                key={cat}
                onClick={() => {
                  setCategoryFilter(cat);
                  setPage(1);
                }}
                className={`inline-flex h-9 items-center rounded-[12px] border-2 px-4 text-sm font-bold transition-all active:translate-y-[2px] ${
                  active
                    ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:shadow-[0_1px_0_#38BDF8]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:shadow-[0_1px_0_#CBD5E1]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid (rendered only when total > 0 to avoid double empty gap) */}
      {total > 0 && (
        <section className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {pageItems.map((c) => {
            const summary = stripMarkdown(c.descriptionMd);
            const levelLabel = formatLevelLabel(c.level);
            const lessonCount = Array.isArray(c.lessons)
              ? c.lessons.length
              : typeof c.lessonCount === "number"
                ? c.lessonCount
                : undefined;

            return (
              <article
                key={c.id}
                className="duo-card-interactive group flex h-full flex-col overflow-hidden"
              >
                <Link
                  href={`/courses/${c.slug}`}
                  className="flex h-full flex-col"
                >
                  <div className="flex h-32 items-center justify-center border-b-2 border-[#E2E8F0] bg-gradient-to-br from-[#EFF6FF] to-[#F8FAFC]">
                    <div className="flex h-12 w-12 items-center justify-center rounded-[14px] border-2 border-[#93C5FD] bg-white text-[#2563EB] shadow-[0_3px_0_#BFDBFE]">
                      <CourseBookIcon />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div>
                      <span className="mb-2 inline-block rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-extrabold text-[#1D4ED8]">
                        {formatCategoryLabel(c.category)}
                      </span>
                      <h2 className="line-clamp-2 text-base font-extrabold text-[#0F172A]">
                        {c.title}
                      </h2>
                      {summary && (
                        <p className="mt-1.5 line-clamp-2 text-xs font-medium text-[#64748B]">
                          {summary}
                        </p>
                      )}
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-3 pt-3 text-xs font-bold text-[#64748B] tabular-nums">
                      <div className="flex items-center gap-2.5">
                        {typeof lessonCount === "number" && (
                          <span>
                            {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}
                          </span>
                        )}
                        {levelLabel && (
                          <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-bold text-[#475569]">
                            {levelLabel}
                          </span>
                        )}
                      </div>
                      <span className="text-[#2563EB] group-hover:underline">
                        Open &rarr;
                      </span>
                    </div>
                  </div>
                </Link>
              </article>
            );
          })}
        </section>
      )}

      {/* Empty state */}
      {total === 0 && (
        <div className="duo-card mt-6">
          <EmptyState
            title={
              courses.length === 0
                ? "No courses available yet"
                : "No matching courses found"
            }
            subtitle={
              courses.length === 0
                ? "Check back soon or practice IELTS tests directly."
                : "Try adjusting your search query or category filter."
            }
            ctaText="Browse Practice Tests"
            ctaHref="/practice"
            icon={<CourseBookIcon />}
          />
        </div>
      )}

      {/* Pagination */}
      {total > 0 && maxPage > 1 && (
        <div className="mt-8 flex items-center justify-center gap-2.5 text-sm">
          <button
            type="button"
            onClick={() => go(current - 1)}
            disabled={current === 1}
            className="duo-btn-secondary h-10 px-4 text-[13.5px] disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            Prev
          </button>
          <span className="inline-flex h-10 min-w-10 items-center justify-center rounded-[12px] border-2 border-[#1D4ED8] bg-[#2563EB] px-3 text-[13.5px] font-extrabold leading-none pt-[1px] text-white shadow-[0_3px_0_#1D4ED8] tabular-nums">
            {current}
          </span>
          <span className="font-bold text-[#64748B] tabular-nums">
            / {maxPage}
          </span>
          <button
            type="button"
            onClick={() => go(current + 1)}
            disabled={current === maxPage}
            className="duo-btn-secondary h-10 px-4 text-[13.5px] disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
