"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  getQuestionBankTypes,
  getQuestionBankQuestions,
} from "@/app/admin/_lib/adminApi";
import { QuestionSkill } from "@/app/admin/_lib/types";
import { MiniQuestionCard } from "./_components/MiniQuestionCard";
import { QuestionBankResult, QuestionTypeCount } from "./_components/types";

function parseErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    if ("response" in err && err.response && typeof err.response === "object") {
      const resp = err.response;
      if ("data" in resp && resp.data && typeof resp.data === "object") {
        const data = resp.data;
        if ("message" in data && typeof data.message === "string") {
          return data.message;
        }
      }
    } else if ("message" in err && typeof err.message === "string") {
      return err.message;
    }
  }
  return "Failed to load question bank data";
}

export default function AdminQuestionBankPage() {
  const [selectedSkill, setSelectedSkill] = useState<string>("ALL");
  const [types, setTypes] = useState<QuestionTypeCount[]>([]);
  const [typesLoading, setTypesLoading] = useState(true);

  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [questionsResult, setQuestionsResult] = useState<QuestionBankResult | null>(null);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchTypes() {
      try {
        setTypesLoading(true);
        setError(null);
        const skillParam = selectedSkill === "ALL" ? undefined : selectedSkill;
        const res = await getQuestionBankTypes(skillParam);

        const list: QuestionTypeCount[] = Array.isArray(res)
          ? res
              .map((item) => {
                if (item && typeof item === "object") {
                  const t = "type" in item && typeof item.type === "string" ? item.type : "";
                  const c = "count" in item && typeof item.count === "number" ? item.count : 0;
                  return { type: t, count: c };
                }
                return { type: "", count: 0 };
              })
              .filter((x) => Boolean(x.type))
          : [];

        setTypes(list);
        if (list.length > 0) {
          if (!selectedType || !list.some((x) => x.type === selectedType)) {
            setSelectedType(list[0].type);
          }
        } else {
          setSelectedType(null);
        }
      } catch (err: unknown) {
        setError(parseErrorMessage(err));
      } finally {
        setTypesLoading(false);
      }
    }

    void fetchTypes();
  }, [selectedSkill]);

  useEffect(() => {
    if (!selectedType) {
      setQuestionsResult(null);
      return;
    }

    async function fetchQuestions() {
      try {
        setQuestionsLoading(true);
        setError(null);
        const skillParam = selectedSkill === "ALL" ? undefined : selectedSkill;
        const res = await getQuestionBankQuestions({
          type: selectedType || "",
          skill: skillParam,
          page,
          pageSize: 15,
        });

        if (res && typeof res === "object" && "items" in res && Array.isArray(res.items)) {
          setQuestionsResult({
            items: res.items,
            totalCount: typeof res.totalCount === "number" ? res.totalCount : res.items.length,
            page: typeof res.page === "number" ? res.page : page,
            pageSize: typeof res.pageSize === "number" ? res.pageSize : 15,
          });
        } else {
          setQuestionsResult({ items: [], totalCount: 0, page: 1, pageSize: 15 });
        }
      } catch (err: unknown) {
        setError(parseErrorMessage(err));
      } finally {
        setQuestionsLoading(false);
      }
    }

    void fetchQuestions();
  }, [selectedType, selectedSkill, page]);

  const totalPages = questionsResult
    ? Math.max(1, Math.ceil(questionsResult.totalCount / (questionsResult.pageSize || 15)))
    : 1;

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="pb-6 border-b-2 border-[#E2E8F0]">
        <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
          Admin • Repository
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Question Bank
        </h1>
        <p className="mt-1 text-sm font-normal text-[#64748B]">
          Browse and inspect every question type indexed across active exams.
        </p>
      </div>

      {/* Skill Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-xs font-bold text-[#64748B] uppercase tracking-wider mr-1 shrink-0">
          Skill:
        </span>
        {["ALL", ...Object.values(QuestionSkill)].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setSelectedSkill(s);
              setPage(1);
            }}
            className={`h-9 px-3.5 text-xs font-bold rounded-full transition-all shrink-0 cursor-pointer border-2 ${
              selectedSkill === s
                ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                : "bg-white text-[#334155] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] border-[#E2E8F0] shadow-[0_2px_0_#E2E8F0]"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[270px_minmax(0,1fr)] gap-6 items-start">
        {/* Left: Question Types */}
        <div className="duo-card p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between pb-2.5 border-b-2 border-[#E2E8F0]">
            <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Question Types
            </span>
            <span className="text-xs text-[#64748B] tabular-nums font-bold">
              {types.length}
            </span>
          </div>

          {typesLoading ? (
            <div className="p-6 text-center text-xs text-[#64748B]">Loading types...</div>
          ) : types.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#64748B]">No questions found for this skill.</div>
          ) : (
            <div className="space-y-1.5 max-h-[70vh] overflow-y-auto pr-1">
              {types.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => {
                    setSelectedType(t.type);
                    setPage(1);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-[12px] text-xs transition-all flex items-center justify-between gap-2 cursor-pointer border-2 ${
                    selectedType === t.type
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold shadow-[0_2px_0_#38BDF8]"
                      : "text-[#334155] border-transparent hover:text-[#0F172A] hover:bg-[#F8FAFC] font-semibold"
                  }`}
                >
                  <span className="truncate" title={t.type}>
                    {t.type.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-full text-[11px] font-bold leading-none pt-[1px] tabular-nums shrink-0 ${
                      selectedType === t.type ? "bg-[#2563EB] text-white" : "bg-[#F1F5F9] text-[#64748B]"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Questions List */}
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">
                {selectedType ? selectedType.replace(/_/g, " ") : "Select a type"}
              </h2>
              {questionsResult && (
                <span className="text-xs font-bold text-[#64748B] bg-[#F1F5F9] border-2 border-[#E2E8F0] px-2.5 py-0.5 rounded-full tabular-nums">
                  {questionsResult.totalCount} total
                </span>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="duo-btn-secondary h-9 px-3.5 text-xs cursor-pointer disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <span className="text-[#64748B] tabular-nums font-bold">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="duo-btn-secondary h-9 px-3.5 text-xs cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {error && (
            <div role="alert" className="p-4 rounded-[14px] bg-[#FFF1F2] border-2 border-[#FDA4AF] text-xs font-bold text-[#B91C1C]">
              {error}
            </div>
          )}

          {questionsLoading ? (
            <div className="duo-card p-12 text-center">
              <div className="w-8 h-8 mx-auto border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
              <p className="mt-3 text-xs font-medium text-[#64748B]">Loading questions...</p>
            </div>
          ) : !questionsResult || questionsResult.items.length === 0 ? (
            <div className="duo-card p-12 text-center text-xs font-medium text-[#64748B]">
              No questions found for this type and skill filter.
            </div>
          ) : (
            <div className="space-y-3">
              {questionsResult.items.map((item) => (
                <div
                  key={item.id}
                  className="duo-card p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-xs font-bold text-[#1D4ED8] bg-[#EFF6FF] border-2 border-[#93C5FD] px-2.5 py-0.5 rounded-full">
                        Q{item.idx}
                      </span>
                      <span className="text-[11px] uppercase font-bold tracking-wider px-2.5 py-0.5 rounded-full bg-[#F1F5F9] border-2 border-[#E2E8F0] text-[#334155]">
                        {item.skill}
                      </span>
                      <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                        Difficulty: {item.difficulty}/5
                      </span>
                    </div>

                    <Link
                      href={`/admin/exams/${item.examId}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                    >
                      <span>{item.examTitle || "Open Exam"}</span>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                      </svg>
                    </Link>
                  </div>

                  <div className="text-xs text-[#64748B] flex items-center gap-1.5">
                    <span>Section:</span>
                    <span className="font-bold text-[#334155]">{item.sectionTitle}</span>
                  </div>

                  {item.promptMd && (
                    <div className="text-sm text-[#1E293B] leading-relaxed bg-[#F8FAFC] p-3.5 rounded-[14px] border-2 border-[#E2E8F0]">
                      {item.promptMd}
                    </div>
                  )}

                  <MiniQuestionCard item={item} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
