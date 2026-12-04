"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  getQuestionBankTypes,
  getQuestionBankQuestions,
} from "@/app/admin/_lib/adminApi";
import { QuestionSkill } from "@/app/admin/_lib/types";
import { MiniQuestionCard } from "./_components/MiniQuestionCard";
import { QuestionBankItem, QuestionTypeCount } from "./_components/types";

interface QuestionBankResultLocal {
  items: QuestionBankItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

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
  const [questionsResult, setQuestionsResult] = useState<QuestionBankResultLocal | null>(null);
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
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-6">
      <div className="pb-6 border-b border-slate-200">
        <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
          Admin • Repository
        </p>
        <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900">
          Question Bank
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Browse and inspect every question type indexed across active exams.
        </p>
      </div>

      {/* Skill Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1 shrink-0">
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
            className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition shrink-0 cursor-pointer border ${
              selectedSkill === s
                ? "bg-[#2563EB] text-white border-[#2563EB] shadow-sm shadow-blue-600/20"
                : "bg-white text-slate-600 hover:bg-slate-50 border-slate-200"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 items-start">
        {/* Left: Question Types */}
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 md:col-span-1 shadow-2xs">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Question Types
            </span>
            <span className="text-xs text-slate-500 font-mono font-semibold">
              {types.length}
            </span>
          </div>

          {typesLoading ? (
            <div className="p-6 text-center text-xs text-slate-400">Loading types...</div>
          ) : types.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">No questions found for this skill.</div>
          ) : (
            <div className="space-y-1 max-h-[70vh] overflow-y-auto pr-1">
              {types.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => {
                    setSelectedType(t.type);
                    setPage(1);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs transition flex items-center justify-between gap-2 cursor-pointer border ${
                    selectedType === t.type
                      ? "bg-blue-50 text-[#1D4ED8] border-blue-200 font-bold"
                      : "text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span className="truncate" title={t.type}>
                    {t.type.replace(/_/g, " ")}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      selectedType === t.type ? "bg-blue-100 text-[#1D4ED8]" : "bg-slate-100 text-slate-500"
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
        <div className="md:col-span-3 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                {selectedType ? selectedType.replace(/_/g, " ") : "Select a type"}
              </h2>
              {questionsResult && (
                <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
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
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-semibold transition cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-slate-500 font-mono font-semibold">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 font-semibold transition cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>

          {error && (
            <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {questionsLoading ? (
            <div className="p-12 text-center rounded-2xl bg-white border border-slate-200">
              <div className="w-8 h-8 mx-auto border-3 border-blue-200 border-t-[#2563EB] rounded-full animate-spin" />
              <p className="mt-3 text-xs font-medium text-slate-500">Loading questions...</p>
            </div>
          ) : !questionsResult || questionsResult.items.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white border border-dashed border-slate-300 text-xs text-slate-500">
              No questions found for this type and skill filter.
            </div>
          ) : (
            <div className="space-y-3">
              {questionsResult.items.map((item) => (
                <div
                  key={item.id}
                  className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 shadow-2xs transition space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#1D4ED8] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-lg">
                        Q{item.idx}
                      </span>
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                        {item.skill}
                      </span>
                      <span className="text-xs font-medium text-slate-500">
                        Difficulty: {item.difficulty}/5
                      </span>
                    </div>

                    <Link
                      href={`/admin/exams/${item.examId}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition"
                    >
                      <span>{item.examTitle || "Open Exam"}</span>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                      </svg>
                    </Link>
                  </div>

                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <span>Section:</span>
                    <span className="font-semibold text-slate-700">{item.sectionTitle}</span>
                  </div>

                  {item.promptMd && (
                    <div className="text-sm text-slate-800 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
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
