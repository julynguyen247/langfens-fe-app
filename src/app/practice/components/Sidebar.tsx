"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getQuestionTypes } from "@/services/exams";
import {
  formatQuestionTypeLabel,
  SKILL_THEMES,
  type SkillId,
} from "@/components/practice/colors";
import {
  buildPracticeUrl,
  normalizeSkillId,
  parsePracticeSearchParams,
  PRACTICE_SOURCES,
  SKILL_ORDER,
  SKILL_UNIT_META,
  type PartFilter,
  type TrackFilter,
} from "./practiceFilters";

type QuestionTypeOption = {
  type: string;
  count: number;
  label?: string;
  examCount?: number;
};

function SkillIcon({ skill }: { skill: SkillId }) {
  if (skill === "reading") {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    );
  }
  if (skill === "listening") {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
      </svg>
    );
  }
  if (skill === "writing") {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="22" />
    </svg>
  );
}

function GridMiniIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="5" height="5" rx="1.2" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" />
      <rect x="9.5" y="1.5" width="5" height="5" rx="1.2" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" />
      <rect x="1.5" y="9.5" width="5" height="5" rx="1.2" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="1.2" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function ChevronIcon({ open = false, direction = "down" }: { open?: boolean; direction?: "down" | "right" }) {
  if (direction === "right") {
    return (
      <svg
        className={`h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform duration-150 ${open ? "rotate-90" : ""}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m9 6 6 6-6 6" />
      </svg>
    );
  }
  return (
    <svg
      className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-150 ${open ? "rotate-180" : ""}`}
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
  );
}

export default function PracticeSidebar({
  className = "",
}: {
  className?: string;
}) {
  const params = useParams<{ group?: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const currentSkill = normalizeSkillId(params?.group);
  const filters = parsePracticeSearchParams(searchParams, currentSkill);
  const unitMeta = SKILL_UNIT_META[currentSkill];

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openPicker, setOpenPicker] = useState<
    "part" | "source" | "track" | "types" | "fullSource" | "fullTrack" | null
  >(null);
  const [questionTypes, setQuestionTypes] = useState<QuestionTypeOption[]>([]);

  useEffect(() => {
    setOpenPicker(null);
  }, [currentSkill]);

  useEffect(() => {
    if (!SKILL_UNIT_META[currentSkill].hasQuestionTypes) {
      setQuestionTypes([]);
      return;
    }
    let cancelled = false;
    getQuestionTypes(currentSkill)
      .then((res) => {
        if (cancelled) return;
        const data = (res as { data?: { data?: QuestionTypeOption[] } })?.data?.data;
        if (Array.isArray(data)) {
          setQuestionTypes(data);
        }
      })
      .catch(() => {
        if (!cancelled) setQuestionTypes([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentSkill]);

  const applyFilters = (patch: Partial<typeof filters>) => {
    const next = { ...filters, ...patch };
    router.replace(buildPracticeUrl(currentSkill, next), { scroll: false });
  };

  const toggleQuestionType = (type: string) => {
    const exists = filters.types.includes(type);
    const nextTypes = exists
      ? filters.types.filter((t) => t !== type)
      : [...filters.types, type];
    applyFilters({ types: nextTypes });
  };

  const activeFilterCount =
    (filters.mode === "full" || (filters.mode === "single" && !filters.part) ? 1 : 0) +
    (filters.part ? 1 : 0) +
    (filters.source ? 1 : 0) +
    (filters.track ? 1 : 0) +
    filters.types.length;

  const hasAnyFilter = activeFilterCount > 0;

  const sourceDisplay = filters.source || "All";
  const trackDisplay =
    filters.track === "ACADEMIC"
      ? "Academic"
      : filters.track === "GENERAL"
        ? "General"
        : "All";

  const partDisplay = filters.part ? `${unitMeta.unitLabel} ${filters.part}` : "All";
  const typesDisplay =
    filters.types.length === 0
      ? "All"
      : filters.types.length === 1
        ? formatQuestionTypeLabel(filters.types[0])
        : `${filters.types.length} selected`;

  // Compact icon rail when collapsed on desktop
  if (collapsed) {
    return (
      <aside
        className={`hidden lg:flex w-[58px] shrink-0 flex-col items-center gap-3 sticky top-24 ${className}`}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Expand filters sidebar"
          className="flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#E2E8F0] bg-white text-[#475569] shadow-[0_3px_0_#E2E8F0] transition-all hover:border-[#93C5FD] hover:text-[#1D4ED8]"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
        </button>

        {SKILL_ORDER.map((skill) => {
          const theme = SKILL_THEMES[skill];
          const isActive = skill === currentSkill;
          return (
            <Link
              key={skill}
              href={`/practice/${skill}`}
              aria-label={theme.label}
              title={theme.label}
              className={`flex h-11 w-11 items-center justify-center rounded-[14px] border-2 transition-all ${
                isActive
                  ? `${theme.activeCardBorder} ${theme.activeTabBg} ${theme.accentText} ${theme.activeCardShadow}`
                  : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_3px_0_#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]"
              }`}
            >
              <SkillIcon skill={skill} />
            </Link>
          );
        })}
      </aside>
    );
  }

  return (
    <aside
      className={`w-full lg:w-[264px] lg:shrink-0 lg:sticky lg:top-24 flex flex-col gap-3 ${className}`}
    >
      {/* Top Filter Toggle Bar */}
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          className="inline-flex items-center gap-2 text-sm font-extrabold text-[#334155] lg:cursor-default"
        >
          <svg className="h-4 w-4 text-[#2563EB]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
          <span>Filters</span>
          {hasAnyFilter && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563EB] px-1.5 text-[11px] font-extrabold text-white tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2">
          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => router.replace(`/practice/${currentSkill}`, { scroll: false })}
              className="text-xs font-extrabold text-[#2563EB] hover:underline"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden rounded-full border-2 border-[#CBD5E1] bg-white px-3 py-1 text-xs font-extrabold text-[#334155] shadow-[0_2px_0_#CBD5E1]"
          >
            {mobileOpen ? "Hide" : "Show"}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse filters sidebar"
            title="Collapse filters"
            className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-transparent text-[#64748B] transition-colors hover:border-[#E2E8F0] hover:bg-white hover:text-[#0F172A]"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Collapsible Filter Body */}
      <div className={`${mobileOpen ? "flex" : "hidden"} lg:flex flex-col gap-3`}>
        {/* Curated Exam Bank Featured Pill Card */}
        <button
          type="button"
          onClick={() => router.replace(`/practice/${currentSkill}`, { scroll: false })}
          className={`w-full text-left rounded-[16px] border-2 bg-white px-3.5 py-3 transition-all flex items-center gap-3 ${
            !hasAnyFilter
              ? "border-[#93C5FD] shadow-[0_3px_0_#DBEAFE]"
              : "border-[#E2E8F0] shadow-[0_3px_0_#E2E8F0] hover:border-[#93C5FD]"
          }`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#38BDF8] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#BAE6FD]">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2Z" />
            </svg>
          </span>
          <div className="min-w-0">
            <span className="block text-[13.5px] font-extrabold leading-tight text-[#0F172A]">
              Langfens Exam Bank
            </span>
            <span className="block text-[11.5px] font-semibold text-[#64748B] mt-0.5">
              Curated IELTS Practice
            </span>
          </div>
        </button>

        {/* 4-Skill Accordion Cards */}
        {SKILL_ORDER.map((skill) => {
          const isActive = skill === currentSkill;
          const theme = SKILL_THEMES[skill];
          const meta = SKILL_UNIT_META[skill];

          if (!isActive) {
            return (
              <Link
                key={skill}
                href={`/practice/${skill}`}
                className="flex items-center justify-between gap-2.5 rounded-[16px] border-2 border-[#E2E8F0] bg-white px-3.5 py-3 shadow-[0_3px_0_#E2E8F0] transition-all hover:-translate-y-[1px] hover:border-[#CBD5E1] hover:shadow-[0_4px_0_#CBD5E1]"
              >
                <span className="flex items-center gap-2.5">
                  <span className={theme.iconText}>
                    <SkillIcon skill={skill} />
                  </span>
                  <span className="text-sm font-extrabold text-[#334155]">
                    {theme.label}
                  </span>
                </span>
                <ChevronIcon />
              </Link>
            );
          }

          return (
            <div
              key={skill}
              className={`overflow-hidden rounded-[18px] border-2 bg-white ${theme.activeCardBorder} ${theme.activeCardShadow}`}
            >
              {/* Active Skill Header */}
              <div
                className={`flex items-center justify-between gap-2.5 px-3.5 py-3 ${theme.headerBg}`}
              >
                <span className={`flex items-center gap-2.5 font-extrabold text-sm ${theme.accentText}`}>
                  <SkillIcon skill={skill} />
                  <span>{theme.label}</span>
                </span>
                <ChevronIcon open />
              </div>

              {/* Filter Tree Body */}
              <div className="p-3 space-y-3.5">
                {/* Branch 1: Single Practice */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      applyFilters({
                        mode: filters.mode === "single" ? "all" : "single",
                      })
                    }
                    className={`flex w-full items-center gap-2 text-left text-[13px] font-extrabold transition-colors ${
                      filters.mode !== "full"
                        ? theme.accentText
                        : "text-[#64748B] hover:text-[#0F172A]"
                    }`}
                  >
                    <GridMiniIcon filled={filters.mode !== "full"} />
                    <span>Single Practice</span>
                  </button>

                  <div className="ml-[6px] mt-2 border-l-2 border-[#E2E8F0] pl-3.5 space-y-1.5">
                    {/* Unit Row: Passage / Section / Task / Part */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPicker((p) => (p === "part" ? null : "part"))
                        }
                        aria-expanded={openPicker === "part"}
                        className="flex w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-[12.5px] font-bold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                      >
                        <span className="truncate">
                          <span className="text-[#64748B] font-semibold">
                            {meta.unitLabel}:{" "}
                          </span>
                          <span className={filters.part ? theme.accentText : "text-[#0F172A]"}>
                            {partDisplay}
                          </span>
                        </span>
                        <ChevronIcon direction="right" open={openPicker === "part"} />
                      </button>

                      {openPicker === "part" && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 px-1 pb-1">
                          <button
                            type="button"
                            onClick={() => applyFilters({ mode: "single", part: "" })}
                            className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-extrabold transition-colors ${
                              !filters.part && filters.mode !== "full"
                                ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`
                                : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                            }`}
                          >
                            All
                          </button>
                          {meta.parts.map((num) => {
                            const selected = filters.part === num && filters.mode !== "full";
                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() =>
                                  applyFilters({
                                    mode: "single",
                                    part: (selected ? "" : num) as PartFilter,
                                  })
                                }
                                className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-extrabold transition-colors ${
                                  selected
                                    ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`
                                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                                }`}
                              >
                                {meta.unitLabel} {num}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Source Row: Exam Collection / Nguồn đề */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPicker((p) => (p === "source" ? null : "source"))
                        }
                        aria-expanded={openPicker === "source"}
                        className="flex w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-[12.5px] font-bold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                      >
                        <span className="truncate">
                          <span className="text-[#64748B] font-semibold">Source: </span>
                          <span className={filters.source ? theme.accentText : "text-[#0F172A]"}>
                            {sourceDisplay}
                          </span>
                        </span>
                        <ChevronIcon direction="right" open={openPicker === "source"} />
                      </button>

                      {openPicker === "source" && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 px-1 pb-1">
                          {PRACTICE_SOURCES.map((opt) => {
                            const selected = filters.source === opt.id;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => applyFilters({ source: opt.id })}
                                className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-extrabold transition-colors ${
                                  selected
                                    ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`
                                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Track Row: Academic / General */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenPicker((p) => (p === "track" ? null : "track"))
                        }
                        aria-expanded={openPicker === "track"}
                        className="flex w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-[12.5px] font-bold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                      >
                        <span className="truncate">
                          <span className="text-[#64748B] font-semibold">Track: </span>
                          <span className={filters.track ? theme.accentText : "text-[#0F172A]"}>
                            {trackDisplay}
                          </span>
                        </span>
                        <ChevronIcon direction="right" open={openPicker === "track"} />
                      </button>

                      {openPicker === "track" && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 px-1 pb-1">
                          {(
                            [
                              { id: "", label: "All" },
                              { id: "ACADEMIC", label: "Academic" },
                              { id: "GENERAL", label: "General" },
                            ] as Array<{ id: TrackFilter; label: string }>
                          ).map((opt) => {
                            const selected = filters.track === opt.id;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => applyFilters({ track: opt.id })}
                                className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-extrabold transition-colors ${
                                  selected
                                    ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`
                                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Question Type Row (Reading & Listening) */}
                    {meta.hasQuestionTypes && (
                      <div
                        onKeyDown={(event) => {
                          if (event.key !== "Escape" || openPicker !== "types") return;
                          event.preventDefault();
                          event.stopPropagation();
                          event.currentTarget
                            .querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
                            ?.focus();
                          setOpenPicker(null);
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenPicker((p) => (p === "types" ? null : "types"))
                          }
                          aria-expanded={openPicker === "types"}
                          className="flex w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-[12.5px] font-bold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                        >
                          <span className="truncate">
                            <span className="text-[#64748B] font-semibold">
                              Question Type:{" "}
                            </span>
                            <span
                              className={
                                filters.types.length > 0
                                  ? theme.accentText
                                  : "text-[#0F172A]"
                              }
                            >
                              {typesDisplay}
                            </span>
                          </span>
                          <ChevronIcon direction="right" open={openPicker === "types"} />
                        </button>

                        {openPicker === "types" && (
                          <div className="mt-1.5 flex flex-col gap-1 px-1 pb-1 max-h-52 overflow-y-auto">
                            {questionTypes.length === 0 ? (
                              <span className="px-2 py-1 text-xs font-medium text-[#64748B]">
                                No question types available
                              </span>
                            ) : (
                              questionTypes.map((qt) => {
                                const selected = filters.types.includes(qt.type);
                                return (
                                  <button
                                    key={qt.type}
                                    type="button"
                                    onClick={() => toggleQuestionType(qt.type)}
                                    className={`flex items-center justify-between gap-2 rounded-[10px] border-2 px-2.5 py-1.5 text-left text-[11.5px] font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                                      selected
                                        ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`
                                        : "border-transparent bg-[#F8FAFC] text-[#334155] hover:border-[#E2E8F0]"
                                    }`}
                                  >
                                    <span className="leading-snug">
                                      {qt.label || formatQuestionTypeLabel(qt.type)}
                                    </span>
                                    <span className="shrink-0 whitespace-nowrap text-[10.5px] font-extrabold text-[#64748B] tabular-nums">
                                      {typeof qt.examCount === "number" && qt.examCount > 0
                                        ? `${qt.examCount} ${qt.examCount === 1 ? "test" : "tests"}`
                                        : `${qt.count} Qs`}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Branch 2: Full Mock Tests (Reading & Listening) */}
                {meta.hasFullTests && (
                  <div className="border-t-2 border-[#F1F5F9] pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        applyFilters({
                          mode: filters.mode === "full" ? "all" : "full",
                          part: "",
                        })
                      }
                      className={`flex w-full items-center gap-2 text-left text-[13px] font-extrabold transition-colors ${
                        filters.mode === "full"
                          ? theme.accentText
                          : "text-[#64748B] hover:text-[#0F172A]"
                      }`}
                    >
                      <GridMiniIcon filled={filters.mode === "full"} />
                      <span>Full Mock Tests</span>
                    </button>

                    <div className="ml-[6px] mt-1.5 border-l-2 border-[#E2E8F0] pl-3.5 space-y-1.5">
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            applyFilters({ mode: "full", part: "" });
                            setOpenPicker((p) => (p === "fullSource" ? null : "fullSource"));
                          }}
                          aria-expanded={openPicker === "fullSource"}
                          className="flex w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-[12.5px] font-bold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                        >
                          <span className="truncate">
                            <span className="text-[#64748B] font-semibold">Source: </span>
                            <span className={filters.mode === "full" && filters.source ? theme.accentText : "text-[#0F172A]"}>
                              {filters.mode === "full" ? sourceDisplay : "All"}
                            </span>
                          </span>
                          <ChevronIcon direction="right" open={openPicker === "fullSource"} />
                        </button>

                        {openPicker === "fullSource" && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 px-1 pb-1">
                            {PRACTICE_SOURCES.map((opt) => {
                              const selected = filters.mode === "full" && filters.source === opt.id;
                              return (
                                <button
                                  key={opt.label}
                                  type="button"
                                  onClick={() =>
                                    applyFilters({ mode: "full", part: "", source: opt.id })
                                  }
                                  className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-extrabold transition-colors ${
                                    selected
                                      ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`
                                      : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            applyFilters({ mode: "full", part: "" });
                            setOpenPicker((p) => (p === "fullTrack" ? null : "fullTrack"));
                          }}
                          aria-expanded={openPicker === "fullTrack"}
                          className="flex w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-[12.5px] font-bold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                        >
                          <span className="truncate">
                            <span className="text-[#64748B] font-semibold">Track: </span>
                            <span className={filters.mode === "full" && filters.track ? theme.accentText : "text-[#0F172A]"}>
                              {filters.mode === "full" ? trackDisplay : "All"}
                            </span>
                          </span>
                          <ChevronIcon direction="right" open={openPicker === "fullTrack"} />
                        </button>

                        {openPicker === "fullTrack" && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 px-1 pb-1">
                            {(
                              [
                                { id: "", label: "All" },
                                { id: "ACADEMIC", label: "Academic" },
                                { id: "GENERAL", label: "General" },
                              ] as Array<{ id: TrackFilter; label: string }>
                            ).map((opt) => {
                              const selected = filters.mode === "full" && filters.track === opt.id;
                              return (
                                <button
                                  key={opt.label}
                                  type="button"
                                  onClick={() =>
                                    applyFilters({ mode: "full", part: "", track: opt.id })
                                  }
                                  className={`rounded-full border-2 px-2.5 py-0.5 text-[11.5px] font-extrabold transition-colors ${
                                    selected
                                      ? `${theme.pillActiveBorder} ${theme.pillActiveBg} ${theme.pillActiveText}`
                                      : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
