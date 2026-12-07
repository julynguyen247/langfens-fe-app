"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import remarkGfm from "remark-gfm";
import { getWrongAnswers } from "@/services/analytics";
import { getQuestionTypes } from "@/services/exams";
import PenguinLottie from "@/components/PenguinLottie";
import { RagFeedbackCard } from "@/components/rag/RagFeedbackCard";

const ReactMarkdown = dynamic(() => import("react-markdown"), {
  ssr: false,
  loading: () => <div className="h-6 w-3/4 rounded bg-[var(--border)] animate-pulse" />,
});

import { type WrongAnswersResult, type WrongAnswer } from "./types";
import {
  formatQuestionType,
  formatCorrectAnswer,
  formatPromptPreview,
  formatSkillLabel,
  formatUserAnswer,
  isUuidLike,
  normaliseWrongAnswers,
} from "./utils";
import {
  CANONICAL_QUESTION_TYPES,
  SKILLS,
  DATE_RANGES,
  SKILL_BADGE_STYLES,
} from "./constants";

const CORE_PRACTICE_SKILLS = new Set(["reading", "listening", "writing", "speaking"]);

function getPracticeLinkTarget(skill?: string | null): { href: string; label: string } {
  const slug = skill?.trim().toLowerCase() ?? "";
  if (CORE_PRACTICE_SKILLS.has(slug)) {
    const title = slug.charAt(0).toUpperCase() + slug.slice(1);
    return { href: `/practice/${slug}`, label: `Practice ${title}` };
  }
  if (slug === "grammar") {
    return { href: "/grammar", label: "Practice Grammar" };
  }
  return { href: "/practice", label: "Practice more" };
}

export default function ErrorReviewPage() {
  const [data, setData] = useState<WrongAnswersResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [questionTypes, setQuestionTypes] = useState<string[]>([]);

  const [skillFilter, setSkillFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [dateRange, setDateRange] = useState(30);
  const [page, setPage] = useState(1);
  const [showAllTypes, setShowAllTypes] = useState(false);

  const [selectedAnswer, setSelectedAnswer] = useState<WrongAnswer | null>(null);

  useEffect(() => {
    if (!selectedAnswer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedAnswer(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedAnswer]);

  useEffect(() => {
    async function fetchTypes() {
      try {
        const res = await getQuestionTypes();
        const types = (res as any)?.data?.data ?? [];
        setQuestionTypes(Array.isArray(types) ? types : []);
      } catch (e) {
        console.error("Failed to fetch question types:", e);
      }
    }
    fetchTypes();
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function fetchErrors() {
      try {
        setLoading(true);
        setError(null);
        const fromDate = new Date();
        fromDate.setDate(fromDate.getDate() - dateRange);

        const res = await getWrongAnswers({
          skill: skillFilter || undefined,
          questionType: typeFilter || undefined,
          fromDate: fromDate.toISOString(),
          page,
          pageSize: 20,
        });

        if (cancelled) return;
        const result = (res as any)?.data?.data ?? (res as any)?.data;
        setData(normaliseWrongAnswers(result));
      } catch (e) {
        console.error("Failed to fetch wrong answers:", e);
        if (!cancelled) {
          setError("Could not load your error review right now. Please try again.");
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchErrors();
    return () => {
      cancelled = true;
    };
  }, [skillFilter, typeFilter, dateRange, page, reloadNonce]);

  const clearFilters = () => {
    setSkillFilter("");
    setTypeFilter("");
    setDateRange(30);
    setPage(1);
  };

  const availableQuestionTypes = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const add = (raw: unknown) => {
      const name =
        typeof raw === "string"
          ? raw.trim()
          : raw && typeof raw === "object"
            ? String((raw as { type?: unknown; name?: unknown }).type ?? (raw as { name?: unknown }).name ?? "").trim()
            : "";
      if (!name) return;
      const key = name.toUpperCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(key);
    };
    for (const t of CANONICAL_QUESTION_TYPES) add(t);
    for (const t of questionTypes) add(t);
    for (const t of Object.keys(data?.statsByType ?? {})) add(t);
    return out;
  }, [questionTypes, data?.statsByType]);

  const sortedStatsByType = useMemo(() => {
    if (!data?.statsByType) return [];
    return Object.entries(data.statsByType).sort(([typeA, countA], [typeB, countB]) => {
      if (countB !== countA) return countB - countA;
      const labelCmp = formatQuestionType(typeA).localeCompare(formatQuestionType(typeB));
      return labelCmp !== 0 ? labelCmp : typeA.localeCompare(typeB);
    });
  }, [data?.statsByType]);

  const hasExtraTypes = sortedStatsByType.length > 6;

  const visibleStatsByType = useMemo(() => {
    if (showAllTypes || !hasExtraTypes) return sortedStatsByType;
    const topSix = sortedStatsByType.slice(0, 6);
    if (!typeFilter) return topSix;
    const normalized = typeFilter.toUpperCase();
    if (topSix.some(([t]) => t.toUpperCase() === normalized)) return topSix;
    const selectedEntry = sortedStatsByType.find(([t]) => t.toUpperCase() === normalized);
    return selectedEntry ? [...topSix, selectedEntry] : topSix;
  }, [sortedStatsByType, showAllTypes, hasExtraTypes, typeFilter]);

  const totalErrors = data?.total ?? 0;
  const maxPage = Math.ceil(totalErrors / 20) || 1;
  const detailPracticeTarget = selectedAnswer ? getPracticeLinkTarget(selectedAnswer.skill) : null;

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* PAGE HEADER */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Error Review
              </h1>
              <p className="text-[#64748B] text-sm font-medium mt-1">
                Review wrong answers to avoid repeating mistakes
              </p>
            </div>
            <div className="rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-5 py-3 text-center shadow-[0_4px_0_#FECDD3]">
              <div className="text-2xl font-extrabold tabular-nums text-[#B91C1C]">
                {totalErrors}
              </div>
              <div className="text-xs font-bold text-[#7F1D1D]">wrong answers</div>
            </div>
          </div>
        </motion.div>

        {/* STATS BY TYPE */}
        {sortedStatsByType.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="duo-card p-5 mb-6"
          >
            <span className="text-sm font-extrabold text-[#0F172A] mb-3 block">
              Errors by Type
            </span>
            <div className="flex flex-wrap gap-2">
              {visibleStatsByType.map(([type, count]) => {
                const isSelected = typeFilter.toUpperCase() === type.toUpperCase();
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setTypeFilter(isSelected ? "" : type);
                      setPage(1);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                      isSelected
                        ? "bg-[#2563EB] text-white border-[#1D4ED8] shadow-[0_3px_0_#1D4ED8]"
                        : "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF] hover:border-[#FB7185] hover:bg-[#FFE4E6]"
                    }`}
                  >
                    {formatQuestionType(type)}
                    <span
                      className={`px-2 py-0.5 rounded-full font-extrabold tabular-nums border ${
                        isSelected
                          ? "bg-white/20 text-white border-white/30"
                          : "bg-white text-[#B91C1C] border-[#FECDD3]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
              {hasExtraTypes && (
                <button
                  type="button"
                  aria-expanded={showAllTypes}
                  onClick={() => setShowAllTypes((prev) => !prev)}
                  className="inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-bold border-2 border-[#E2E8F0] bg-white text-[#334155] hover:border-[#38BDF8] hover:text-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 transition-all cursor-pointer"
                >
                  {showAllTypes
                    ? "Show fewer"
                    : `Show all ${sortedStatsByType.length} types`}
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* FILTERS */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="duo-card p-5 mb-6"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#64748B]">
              Filters:
            </span>

            <select
              value={skillFilter}
              onChange={(e) => { setSkillFilter(e.target.value); setPage(1); }}
              aria-label="Filter by skill"
              className="duo-input h-10 max-w-full px-3.5 text-sm font-bold text-[#334155]"
            >
              <option value="">All Skills</option>
              {SKILLS.map((s) => (
                <option key={s} value={s}>{formatSkillLabel(s)}</option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
              aria-label="Filter by question type"
              className="duo-input h-10 max-w-full px-3.5 text-sm font-bold text-[#334155]"
            >
              <option value="">All Types</option>
              {availableQuestionTypes.map((typeName) => (
                <option key={typeName} value={typeName}>
                  {formatQuestionType(typeName)}
                </option>
              ))}
            </select>

            <select
              value={dateRange}
              onChange={(e) => { setDateRange(Number(e.target.value)); setPage(1); }}
              aria-label="Filter by date range"
              className="duo-input h-10 max-w-full px-3.5 text-sm font-bold text-[#334155]"
            >
              {DATE_RANGES.map((r) => (
                <option key={r.days} value={r.days}>{r.label}</option>
              ))}
            </select>

            {(skillFilter || typeFilter) && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-10 text-sm font-bold text-[#B91C1C] bg-[#FFF1F2] px-4 rounded-[14px] border-2 border-[#FDA4AF] shadow-[0_3px_0_#FECDD3] hover:bg-[#DC2626] hover:text-white hover:border-[#B91C1C] hover:shadow-[0_3px_0_#B91C1C] active:translate-y-[2px] active:shadow-[0_1px_0_#B91C1C] transition-all"
              >
                Clear filters
              </button>
            )}
          </div>
        </motion.div>

        {/* CONTENT */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin h-10 w-10 border-2 border-[#DBEAFE] border-t-[#1CB0F6] rounded-full" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center shadow-[0_4px_0_#FECDD3] space-y-4"
          >
            <h3 className="text-base font-extrabold text-[#B91C1C]">
              Failed to load error review
            </h3>
            <p className="text-sm font-medium text-[#7F1D1D]">{error}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="duo-btn-primary h-10 px-5 text-sm"
            >
              Retry
            </button>
          </div>
        ) : totalErrors === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="duo-card p-12 text-center"
          >
            <div className="w-32 h-32 mx-auto mb-6">
              <PenguinLottie />
            </div>
            <h3 className="text-xl font-extrabold text-[#0F172A] mb-2">
              {skillFilter || typeFilter ? "No errors match your filters" : "Great job!"}
            </h3>
            <p className="text-[#64748B] font-medium max-w-md mx-auto">
              {skillFilter || typeFilter
                ? "Try adjusting your filters to see more results"
                : "You haven't made any mistakes in this time period. Keep it up!"
              }
            </p>
            <div className="mt-6 flex justify-center">
              {skillFilter || typeFilter ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="duo-btn-secondary inline-flex items-center h-10 px-5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 cursor-pointer"
                >
                  Clear filters
                </button>
              ) : (
                <Link
                  href="/practice"
                  className="duo-btn-primary inline-flex items-center h-10 px-6 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                >
                  Start Practicing
                </Link>
              )}
            </div>
          </motion.div>
        ) : (
          <>
            {/* Error cards */}
            <div className="space-y-4">
              <AnimatePresence mode="popLayout">
                {data?.items.map((item, index) => (
                  <motion.article
                    key={item.answerId}
                    role="button"
                    tabIndex={0}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -50 }}
                    transition={{ delay: index * 0.03 }}
                    onClick={() => setSelectedAnswer(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedAnswer(item);
                      }
                    }}
                    className="duo-card-interactive p-5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        {/* Tags */}
                        <div className="flex items-center gap-2 mb-3 flex-wrap">
                          <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold border-2 ${SKILL_BADGE_STYLES[item.skill?.toUpperCase()] || "bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]"}`}>
                            {formatSkillLabel(item.skill)}
                          </span>
                          <span className="inline-flex rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8] border-2 border-[#93C5FD]">
                            {formatQuestionType(item.questionType)}
                          </span>
                        </div>

                        {/* Question Content */}
                        <p className="text-sm font-bold text-[#0F172A] line-clamp-2 mb-3">
                          {formatPromptPreview(item.questionContent) || item.questionContent}
                        </p>

                        {/* Meta */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-[#64748B]">
                          <span className="min-w-0 break-words">{item.sectionTitle}</span>
                          <span className="tabular-nums shrink-0 whitespace-nowrap">
                            {new Date(item.attemptDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </span>
                          <span className="text-[#1D4ED8] shrink-0 whitespace-nowrap">
                            View details &rarr;
                          </span>
                        </div>
                      </div>

                      {/* Answer Comparison */}
                      <div className="sm:text-right flex-shrink-0 space-y-2">
                        <div>
                          <div className="text-xs font-bold text-[#64748B] mb-0.5">Your answer:</div>
                          <div
                            className={`inline-block text-sm font-bold text-[#B91C1C] bg-[#FFF1F2] px-3 py-1 rounded-full border-2 border-[#FDA4AF] ${
                              item.userAnswer?.trim() && !isUuidLike(item.userAnswer)
                                ? "line-through"
                                : ""
                            }`}
                          >
                            {formatUserAnswer(item.userAnswer)}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#64748B] mb-0.5">Correct:</div>
                          <div className="inline-block text-sm font-bold text-[#15803D] bg-[#F0FDF4] px-3 py-1 rounded-full border-2 border-[#86EFAC]">
                            {formatCorrectAnswer(item.correctAnswer, item.questionType)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </AnimatePresence>
            </div>

            {/* Pagination */}
            {maxPage > 1 && (
              <nav
                aria-label="Error review pagination"
                className="mt-10 pb-12 sm:pb-0 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  aria-label="Previous page"
                  className="duo-btn-secondary h-9 px-3 text-xs sm:h-10 sm:px-5 sm:text-sm"
                >
                  &larr;<span className="hidden sm:inline"> Prev</span>
                </button>

                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                  {Array.from({ length: Math.min(5, maxPage) }, (_, i) => {
                    let pageNum = i + 1;
                    if (maxPage > 5) {
                      if (page <= 3) pageNum = i + 1;
                      else if (page >= maxPage - 2) pageNum = maxPage - 4 + i;
                      else pageNum = page - 2 + i;
                    }
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setPage(pageNum)}
                        aria-current={pageNum === page ? "page" : undefined}
                        className={`inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border-2 pt-[1px] text-xs sm:text-sm font-bold leading-none tabular-nums transition-all active:translate-y-[1px] ${
                          pageNum === page
                            ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8]"
                            : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#38BDF8] hover:text-[#1D4ED8]"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setPage(Math.min(maxPage, page + 1))}
                  disabled={page === maxPage}
                  aria-label="Next page"
                  className="duo-btn-secondary h-9 px-3 text-xs sm:h-10 sm:px-5 sm:text-sm"
                >
                  <span className="hidden sm:inline">Next </span>&rarr;
                </button>
              </nav>
            )}
          </>
        )}

        {/* DETAIL MODAL */}
        <AnimatePresence>
          {selectedAnswer && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#0F172A]/45 flex items-center justify-center z-50 p-4"
              onClick={() => setSelectedAnswer(null)}
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="error-detail-modal-title"
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="duo-card max-w-2xl w-full max-h-[85vh] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="sticky top-0 bg-white border-b-2 border-[#F1F5F9] p-5 flex items-center justify-between">
                  <h3 id="error-detail-modal-title" className="text-lg font-extrabold text-[#0F172A]">
                    Question Details
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedAnswer(null)}
                    className="duo-btn-secondary h-9 px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    Close
                  </button>
                </div>

                {/* Modal Body */}
                <div className="p-6 overflow-y-auto max-h-[calc(85vh-80px)]">
                  {/* Tags */}
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold border-2 ${SKILL_BADGE_STYLES[selectedAnswer.skill?.toUpperCase()] || "bg-[#F8FAFC] text-[#334155] border-[#E2E8F0]"}`}>
                        {formatSkillLabel(selectedAnswer.skill)}
                      </span>
                      <span className="inline-flex rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#1D4ED8] border-2 border-[#93C5FD]">
                        {formatQuestionType(selectedAnswer.questionType)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {detailPracticeTarget && (
                        <Link
                          href={detailPracticeTarget.href}
                          className="duo-btn-secondary inline-flex items-center h-9 px-4 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                        >
                          {detailPracticeTarget.label}
                        </Link>
                      )}
                      <Link
                        href={`/attempts/${selectedAnswer.attemptId}`}
                        className="duo-btn-primary inline-flex items-center h-9 px-4 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                      >
                        View attempt &rarr;
                      </Link>
                    </div>
                  </div>

                  {/* Question Content */}
                  <div className="duo-card-sm prose prose-sm max-w-none mb-6 p-4 bg-[#F8FAFC] overflow-x-auto">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {selectedAnswer.questionContent}
                    </ReactMarkdown>
                  </div>

                  {/* Answer Comparison */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                    <div className="rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-4 shadow-[0_3px_0_#FECDD3]">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-[#B91C1C] mb-1.5">
                        Your Answer
                      </div>
                      <div className="text-sm font-bold text-[#B91C1C]">
                        {formatUserAnswer(selectedAnswer.userAnswer)}
                      </div>
                    </div>
                    <div className="rounded-[16px] border-2 border-[#86EFAC] bg-[#F0FDF4] p-4 shadow-[0_3px_0_#BBF7D0]">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-[#15803D] mb-1.5">
                        Correct Answer
                      </div>
                      <div className="text-sm font-bold text-[#15803D]">
                        {formatCorrectAnswer(selectedAnswer.correctAnswer, selectedAnswer.questionType)}
                      </div>
                    </div>
                  </div>

                  {/* Explanation */}
                  {selectedAnswer.explanation && (
                    <div className="rounded-[16px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-4 shadow-[0_3px_0_#DBEAFE]">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-[#1D4ED8] mb-1.5">
                        Explanation
                      </div>
                      <div className="prose prose-sm max-w-none text-[#334155]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {selectedAnswer.explanation}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}

                  {/* RAG feedback */}
                  {selectedAnswer.ragFeedback && (
                    <div className="mt-4">
                      <RagFeedbackCard envelope={selectedAnswer.ragFeedback} />
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
