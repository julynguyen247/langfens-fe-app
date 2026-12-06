"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  getQuestionBankTypes,
  getQuestionBankQuestions,
  listExams,
  getSectionsByExam,
  getQuestionsBySection,
} from "@/app/admin/_lib/adminApi";
import { AdminQuestionItem, QuestionSkill } from "@/app/admin/_lib/types";
import { MiniQuestionCard } from "./_components/MiniQuestionCard";
import { QuestionBankResult, QuestionTypeCount } from "./_components/types";
import {
  AdminDegradedAiBanner,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface KcIndexedQuestion extends AdminQuestionItem {
  examId: string;
  examTitle: string;
  sectionTitle: string;
}

export default function AdminQuestionBankPage() {
  const [activeTab, setActiveTab] = useState<"question_bank" | "kc_browser">("question_bank");
  const [selectedSkill, setSelectedSkill] = useState<string>("ALL");
  const [types, setTypes] = useState<QuestionTypeCount[]>([]);
  const [typesLoading, setTypesLoading] = useState(true);

  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [questionsResult, setQuestionsResult] = useState<QuestionBankResult | null>(null);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // KC Tag Browser state
  const [kcLoading, setKcLoading] = useState(false);
  const [kcError, setKcError] = useState<string | null>(null);
  const [kcItems, setKcItems] = useState<KcIndexedQuestion[]>([]);
  const [kcFilter, setKcFilter] = useState<string>("ALL");
  const [kcSearch, setKcSearch] = useState("");
  const [kcLoadedOnce, setKcLoadedOnce] = useState(false);

  const fetchTypes = async () => {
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
      setError(extractApiError(err, "Failed to load question bank types"));
    } finally {
      setTypesLoading(false);
    }
  };

  useEffect(() => {
    void fetchTypes();
  }, [selectedSkill]);

  const fetchQuestions = async () => {
    if (!selectedType) {
      setQuestionsResult(null);
      return;
    }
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
      setError(extractApiError(err, "Failed to load question bank items"));
    } finally {
      setQuestionsLoading(false);
    }
  };

  useEffect(() => {
    void fetchQuestions();
  }, [selectedType, selectedSkill, page]);

  const loadKcIndex = async () => {
    setKcLoading(true);
    setKcError(null);
    try {
      const exams = await listExams();
      const targetExams = exams.slice(0, 25);
      const collected: KcIndexedQuestion[] = [];
      await Promise.all(
        targetExams.map(async (exam) => {
          const secs = await getSectionsByExam(exam.id).catch(() => []);
          await Promise.all(
            secs.map(async (sec) => {
              const qs = await getQuestionsBySection(sec.id).catch(() => []);
              for (const q of qs) {
                collected.push({
                  ...q,
                  examId: exam.id,
                  examTitle: exam.title,
                  sectionTitle: sec.title,
                });
              }
            })
          );
        })
      );
      setKcItems(collected);
      setKcLoadedOnce(true);
    } catch (err: unknown) {
      setKcError(extractApiError(err, "Failed to index KC tags across exams"));
    } finally {
      setKcLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "kc_browser" && !kcLoadedOnce && !kcLoading) {
      void loadKcIndex();
    }
  }, [activeTab]);

  const kcTagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const q of kcItems) {
      const tag = q.kcTag?.trim() || "(untagged)";
      map.set(tag, (map.get(tag) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [kcItems]);

  const filteredKcItems = useMemo(() => {
    const term = kcSearch.trim().toLowerCase();
    return kcItems.filter((item) => {
      const tag = item.kcTag?.trim() || "(untagged)";
      if (kcFilter !== "ALL" && tag !== kcFilter) return false;
      if (selectedSkill !== "ALL" && item.skill.toUpperCase() !== selectedSkill.toUpperCase()) return false;
      if (!term) return true;
      return (
        tag.toLowerCase().includes(term) ||
        (item.promptMd || "").toLowerCase().includes(term) ||
        item.examTitle.toLowerCase().includes(term)
      );
    });
  }, [kcItems, kcFilter, kcSearch, selectedSkill]);

  const totalPages = questionsResult
    ? Math.max(1, Math.ceil(questionsResult.totalCount / (questionsResult.pageSize || 15)))
    : 1;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <AdminPageHeader
        eyebrow="Editorial • Repository"
        title="Question Bank & KC Taxonomy"
        description="Browse published question types and inspect Knowledge Component (KC) tag coverage across exams."
        actions={
          <div className="duo-card-sm bg-[#F8FAFC] p-1 inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab("question_bank")}
              className={`h-8 px-3 rounded-[10px] text-xs border-2 transition-all cursor-pointer ${
                activeTab === "question_bank"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                  : "border-transparent text-[#334155] font-semibold"
              }`}
            >
              By Question Type
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("kc_browser")}
              className={`h-8 px-3 rounded-[10px] text-xs border-2 transition-all cursor-pointer ${
                activeTab === "kc_browser"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                  : "border-transparent text-[#334155] font-semibold"
              }`}
            >
              KC Tag Browser
            </button>
          </div>
        }
      />

      {error && (
        <AdminDegradedAiBanner
          message="Question Bank query returned an error; some filters may be unavailable."
          detail={error}
          onRetry={() => void fetchTypes()}
        />
      )}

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

      {activeTab === "question_bank" ? (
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
              <div className="p-4 text-center text-xs text-[#64748B]">
                No questions found for this skill.
              </div>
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

            {error ? (
              <AdminErrorState message={error} onRetry={() => void fetchQuestions()} />
            ) : questionsLoading ? (
              <AdminLoadingState label="Loading questions..." />
            ) : !questionsResult || questionsResult.items.length === 0 ? (
              <AdminEmptyState
                title="No questions found"
                description="No published questions match the selected type and skill filter."
              />
            ) : (
              <div className="space-y-3">
                {questionsResult.items.map((item) => (
                  <div key={item.id} className="duo-card p-5 space-y-3">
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
      ) : (
        /* KC Tag Browser */
        <div className="space-y-4">
          <div className="duo-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={kcSearch}
              onChange={(e) => setKcSearch(e.target.value)}
              placeholder="Search by KC tag, prompt, or exam title..."
              className="duo-input h-10 w-full sm:w-96 px-3.5 text-sm"
            />
            <button
              type="button"
              onClick={() => void loadKcIndex()}
              disabled={kcLoading}
              className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer shrink-0"
            >
              {kcLoading ? "Indexing..." : "Refresh KC Index"}
            </button>
          </div>

          {kcError ? (
            <AdminErrorState message={kcError} onRetry={() => void loadKcIndex()} />
          ) : kcLoading ? (
            <AdminLoadingState label="Indexing KC tags across exams..." />
          ) : kcItems.length === 0 ? (
            <AdminEmptyState
              title="No questions indexed yet"
              description="Create or import exams to inspect Knowledge Component (KC) tags."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
              <div className="duo-card p-4 space-y-2 max-h-[70vh] overflow-y-auto">
                <div className="flex items-center justify-between pb-2 border-b-2 border-[#E2E8F0]">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    KC Taxonomy ({kcTagCounts.length})
                  </span>
                  <span className="text-xs font-bold text-[#64748B] tabular-nums">{kcItems.length}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setKcFilter("ALL")}
                  className={`w-full text-left px-3 py-2 rounded-[12px] text-xs flex items-center justify-between border-2 cursor-pointer ${
                    kcFilter === "ALL"
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                      : "border-transparent text-[#334155] hover:bg-[#F8FAFC] font-semibold"
                  }`}
                >
                  <span>All KC Tags</span>
                  <span className="tabular-nums">{kcItems.length}</span>
                </button>
                {kcTagCounts.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setKcFilter(tag)}
                    className={`w-full text-left px-3 py-2 rounded-[12px] text-xs flex items-center justify-between gap-2 border-2 cursor-pointer ${
                      kcFilter === tag
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                        : "border-transparent text-[#334155] hover:bg-[#F8FAFC] font-semibold"
                    }`}
                  >
                    <span className="truncate font-mono">{tag}</span>
                    <span className="tabular-nums shrink-0 px-1.5 py-0.5 rounded-full bg-[#F1F5F9] text-[11px]">
                      {count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {filteredKcItems.length === 0 ? (
                  <AdminEmptyState
                    title="No matching KC items"
                    description="Adjust your KC tag or skill filter."
                  />
                ) : (
                  filteredKcItems.slice(0, 50).map((q) => (
                    <div key={q.id} className="duo-card p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#1D4ED8] bg-[#EFF6FF] border border-[#93C5FD] px-2 py-0.5 rounded-full">
                            Q{q.idx}
                          </span>
                          <span className="text-xs font-mono font-bold text-[#7C3AED] bg-[#F5F3FF] border border-[#C4B5FD] px-2 py-0.5 rounded-full">
                            {q.kcTag?.trim() || "untagged"}
                          </span>
                          <span className="text-[11px] font-bold text-[#475569] bg-[#F1F5F9] px-2 py-0.5 rounded-full">
                            {q.type}
                          </span>
                          {q.evidenceJson && (
                            <span className="text-[11px] font-bold text-[#15803D] bg-[#F0FDF4] border border-[#58CC02] px-2 py-0.5 rounded-full">
                              Evidence Span
                            </span>
                          )}
                        </div>
                        <Link
                          href={`/admin/exams/${q.examId}`}
                          className="text-xs font-bold text-[#2563EB] hover:underline"
                        >
                          {q.examTitle} →
                        </Link>
                      </div>
                      <p className="text-xs text-[#64748B]">Section: {q.sectionTitle}</p>
                      {q.promptMd && (
                        <p className="text-sm text-[#1E293B] bg-[#F8FAFC] p-3 rounded-[12px] border border-[#E2E8F0]">
                          {q.promptMd}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
