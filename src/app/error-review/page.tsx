"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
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
  formatSkillLabel,
  formatUserAnswer,
  isUuidLike,
  normaliseWrongAnswers,
} from "./utils";
import { SKILLS, DATE_RANGES, SKILL_BADGE_STYLES } from "./constants";

export default function ErrorReviewPage() {
  const [data, setData] = useState<WrongAnswersResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [questionTypes, setQuestionTypes] = useState<string[]>([]);

  const [skillFilter, setSkillFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [dateRange, setDateRange] = useState(30);
  const [page, setPage] = useState(1);

  const [selectedAnswer, setSelectedAnswer] = useState<WrongAnswer | null>(null);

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
    async function fetchErrors() {
      try {
        setLoading(true);
        const fromDate = new Date();
        fromDate.setDate(fromDate.getDate() - dateRange);

        const res = await getWrongAnswers({
          skill: skillFilter || undefined,
          questionType: typeFilter || undefined,
          fromDate: fromDate.toISOString(),
          page,
          pageSize: 20,
        });

        const result = (res as any)?.data?.data;
        setData(normaliseWrongAnswers(result));
      } catch (e) {
        console.error("Failed to fetch wrong answers:", e);
        setData(null);
      } finally {
        setLoading(false);
      }
    }
    fetchErrors();
  }, [skillFilter, typeFilter, dateRange, page]);

  const clearFilters = () => {
    setSkillFilter("");
    setTypeFilter("");
    setDateRange(30);
    setPage(1);
  };

  const totalErrors = data?.total ?? 0;
  const maxPage = Math.ceil(totalErrors / 20) || 1;

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC]">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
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
        {data?.statsByType && Object.keys(data.statsByType).length > 0 && (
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
              {Object.entries(data.statsByType).map(([type, count]) => (
                <span
                  key={type}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1F2] px-3.5 py-1.5 text-xs font-bold text-[#B91C1C] border-2 border-[#FDA4AF]"
                >
                  {formatQuestionType(type)}
                  <span className="px-2 py-0.5 bg-white rounded-full text-[#B91C1C] font-extrabold tabular-nums border border-[#FECDD3]">
                    {count}
                  </span>
                </span>
              ))}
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
              className="duo-input h-10 px-3.5 text-sm font-bold text-[#334155]"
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
              className="duo-input h-10 px-3.5 text-sm font-bold text-[#334155]"
            >
              <option value="">All Types</option>
              {questionTypes.map((t: any) => {
                const typeName = typeof t === "string" ? t : t.type || t.name || "";
                return (
                  <option key={typeName} value={typeName}>{formatQuestionType(String(typeName))}</option>
                );
              })}
            </select>

            <select
              value={dateRange}
              onChange={(e) => { setDateRange(Number(e.target.value)); setPage(1); }}
              aria-label="Filter by date range"
              className="duo-input h-10 px-3.5 text-sm font-bold text-[#334155]"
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
          </motion.div>
        ) : (
          <>
            {/* Error cards */}
            <div className="space-y-4">
              <AnimatePresence mode="popLayout">
                {data?.items.map((item, index) => (
                  <motion.article
                    key={item.answerId}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -50 }}
                    transition={{ delay: index * 0.03 }}
                    onClick={() => setSelectedAnswer(item)}
                    className="duo-card-interactive p-5 cursor-pointer"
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
                          {item.questionContent}
                        </p>

                        {/* Meta */}
                        <div className="flex items-center gap-4 text-xs font-bold text-[#64748B]">
                          <span>{item.sectionTitle}</span>
                          <span className="tabular-nums">
                            {new Date(item.attemptDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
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
              <div className="mt-10 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="duo-btn-secondary h-10 px-5 text-sm"
                >
                  &larr; Prev
                </button>

                <div className="flex items-center gap-2">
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
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-full border-2 pt-[1px] text-sm font-bold leading-none tabular-nums transition-all active:translate-y-[1px] ${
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
                  className="duo-btn-secondary h-10 px-5 text-sm"
                >
                  Next &rarr;
                </button>
              </div>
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
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="duo-card max-w-2xl w-full max-h-[85vh] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="sticky top-0 bg-white border-b-2 border-[#F1F5F9] p-5 flex items-center justify-between">
                  <h3 className="text-lg font-extrabold text-[#0F172A]">
                    Question Details
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedAnswer(null)}
                    className="duo-btn-secondary h-9 px-4 text-sm"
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
                    <Link
                      href={`/attempts/${selectedAnswer.attemptId}`}
                      className="duo-btn-primary inline-flex items-center h-9 px-4 text-xs"
                    >
                      View attempt &rarr;
                    </Link>
                  </div>

                  {/* Question Content */}
                  <div className="duo-card-sm prose prose-sm max-w-none mb-6 p-4 bg-[#F8FAFC]">
                    <ReactMarkdown>{selectedAnswer.questionContent}</ReactMarkdown>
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
                        <ReactMarkdown>{selectedAnswer.explanation}</ReactMarkdown>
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
      </main>
    </div>
  );
}
