"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { listExams, createExam, deleteExam } from "@/app/admin/_lib/adminApi";
import { getStoredAdminUser, isAdminRole } from "@/app/admin/_lib/adminAuth";
import {
  AdminExamListItem,
  AdminExamCreate,
  ExamCategory,
  ExamLevel,
  VisibilityScope,
} from "@/app/admin/_lib/types";
import Modal from "@/components/Modal";

function getErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    if ("response" in err && err.response && typeof err.response === "object") {
      const resp = err.response;
      if ("data" in resp && resp.data && typeof resp.data === "object") {
        const data = resp.data;
        if ("message" in data && typeof data.message === "string") {
          return data.message;
        }
      }
    }
    if ("message" in err && typeof err.message === "string") {
      return err.message;
    }
  }
  return "An unexpected error occurred";
}

function formatExamDate(updatedAt?: string | null, createdAt?: string | null): string {
  for (const raw of [updatedAt, createdAt]) {
    if (!raw) continue;
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() > 1) {
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
  }
  return "—";
}

const STATUS_FILTERS = ["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const;

export default function AdminExamsPage() {
  const router = useRouter();
  const [exams, setExams] = useState<AdminExamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");
  const [selectedScope, setSelectedScope] = useState<string>("ALL");
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    setIsAdminUser(isAdminRole(getStoredAdminUser()?.roles));
  }, []);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [formData, setFormData] = useState<AdminExamCreate>({
    Title: "",
    Slug: "",
    DescriptionMd: "",
    Category: ExamCategory.IELTS,
    Level: ExamLevel.B2,
    DurationMin: 60,
    ImageUrl: "",
  });

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteExam, setPendingDeleteExam] = useState<{ id: string; title: string } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadExams = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await listExams();
      setExams(data);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExams();
  }, []);

  const stats = useMemo(() => {
    const published = exams.filter((e) => e.status?.toUpperCase() === "PUBLISHED").length;
    const draft = exams.filter((e) => !e.status || e.status.toUpperCase() === "DRAFT").length;
    const grammar = exams.filter((e) => e.category?.toUpperCase() === "GRAMMAR").length;
    return { total: exams.length, published, draft, grammar };
  }, [exams]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      const matchesSearch =
        !q ||
        exam.title.toLowerCase().includes(q) ||
        exam.slug.toLowerCase().includes(q);
      const matchesCat =
        selectedCategory === "ALL" || exam.category.toUpperCase() === selectedCategory.toUpperCase();
      const status = (exam.status || "DRAFT").toUpperCase();
      const matchesStatus = selectedStatus === "ALL" || status === selectedStatus;
      const scope = (exam.visibilityScope || "PUBLIC").toUpperCase();
      const matchesScope = selectedScope === "ALL" || scope === selectedScope;
      return matchesSearch && matchesCat && matchesStatus && matchesScope;
    });
  }, [exams, searchQuery, selectedCategory, selectedStatus, selectedScope]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.Title.trim()) {
      setCreateError("Exam title is required");
      return;
    }

    try {
      setCreateSubmitting(true);
      setCreateError(null);
      const res = await createExam({
        ...formData,
        Slug: formData.Slug?.trim() || undefined,
        DescriptionMd: formData.DescriptionMd?.trim() || null,
        ImageUrl: formData.ImageUrl?.trim() || null,
        DurationMin: Number(formData.DurationMin) || 60,
      });

      setIsCreateModalOpen(false);
      setFormData({
        Title: "",
        Slug: "",
        DescriptionMd: "",
        Category: ExamCategory.IELTS,
        Level: ExamLevel.B2,
        DurationMin: 60,
        ImageUrl: "",
      });

      if (res?.id) {
        router.push(`/admin/exams/${res.id}`);
      } else {
        await loadExams();
      }
    } catch (err: unknown) {
      setCreateError(getErrorMessage(err));
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleDelete = (id: string, title: string) => {
    setDeleteError(null);
    setPendingDeleteExam({ id, title });
  };

  const confirmDeleteExam = async () => {
    if (!pendingDeleteExam) return;
    const { id } = pendingDeleteExam;
    try {
      setDeletingId(id);
      setDeleteError(null);
      await deleteExam(id);
      setExams((prev) => prev.filter((x) => x.id !== id));
      setPendingDeleteExam(null);
    } catch (err: unknown) {
      setDeleteError(getErrorMessage(err));
      setPendingDeleteExam(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b-2 border-[#E2E8F0]">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
            Admin • Exam Bank
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Exams
          </h1>
          <p className="mt-1 text-sm font-normal text-[#64748B]">
            Manage IELTS &amp; Grammar exams, inspect AI-generated drafts, and control publication.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/ai-workbench"
            className="duo-btn-secondary h-10 px-4 inline-flex items-center justify-center gap-2 text-sm"
          >
            <span>AI Workbench</span>
          </Link>
          <Link
            href="/admin/generate"
            className="duo-btn-primary h-10 px-4 inline-flex items-center justify-center gap-2 text-sm"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
            </svg>
            <span>Generate with AI</span>
          </Link>
          {isAdminUser && (
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="duo-btn-secondary h-10 px-4 inline-flex items-center justify-center gap-1.5 text-sm cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span>New Blank Exam</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: "Total Exams", tag: "Bank", value: stats.total, accent: "text-[#0F172A]", chip: "bg-[#F1F5F9] text-[#334155] border-[#CBD5E1] shadow-[0_2px_0_#E2E8F0]" },
          { label: "Published", tag: "Live", value: stats.published, accent: "text-[#15803D]", chip: "bg-[#F0FDF4] text-[#15803D] border-[#58CC02] shadow-[0_2px_0_#BBF7D0]" },
          { label: "Drafts in Review", tag: "Review", value: stats.draft, accent: "text-[#B45309]", chip: "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D] shadow-[0_2px_0_#FDE68A]" },
          { label: "Grammar Sets", tag: "Grammar", value: stats.grammar, accent: "text-[#1D4ED8]", chip: "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD] shadow-[0_2px_0_#BFDBFE]" },
        ].map((card) => (
          <div key={card.label} className="duo-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#64748B] min-w-0">{card.label}</span>
              <span className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border-2 shrink-0 ${card.chip}`}>
                {card.tag}
              </span>
            </div>
            <div className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${card.accent}`}>
              {loading ? "—" : card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Search & Filters Card */}
      <div className="duo-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
          <div className="relative w-full xl:w-96">
            <svg
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.9}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              placeholder="Search by title or slug..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="duo-input h-10 w-full pl-10 pr-4 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setSelectedStatus(st)}
                className={`h-8 px-3.5 text-xs font-bold rounded-full transition-all shrink-0 cursor-pointer border-2 ${
                  selectedStatus === st
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                    : "bg-white text-[#334155] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] border-[#E2E8F0] shadow-[0_2px_0_#E2E8F0]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t-2 border-[#F1F5F9]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mr-1 shrink-0">
            Category:
          </span>
          {["ALL", ...Object.values(ExamCategory)].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`h-8 px-3.5 text-xs font-bold rounded-full transition-all shrink-0 cursor-pointer border-2 ${
                selectedCategory.toUpperCase() === cat.toUpperCase()
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                  : "bg-white text-[#334155] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] border-[#E2E8F0] shadow-[0_2px_0_#E2E8F0]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mr-1 shrink-0">
            Visibility:
          </span>
          {["ALL", ...Object.values(VisibilityScope)].map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setSelectedScope(sc)}
              className={`h-8 px-3 text-xs font-bold rounded-full transition-all shrink-0 cursor-pointer border-2 ${
                selectedScope === sc
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                  : "bg-white text-[#334155] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] border-[#E2E8F0] shadow-[0_2px_0_#E2E8F0]"
              }`}
            >
              {sc}
            </button>
          ))}
        </div>
      </div>

      {deleteError && (
        <div
          role="alert"
          className="p-4 rounded-[16px] bg-[#FFF1F2] border-2 border-[#FDA4AF] shadow-[0_3px_0_#FECDD3] text-sm text-[#B91C1C] flex items-center justify-between gap-3"
        >
          <span className="font-bold">{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Table */}
      <div>
        {loading ? (
          <div className="duo-card p-14 text-center">
            <div className="w-9 h-9 mx-auto border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
            <p className="mt-3 text-sm font-medium text-[#64748B]">Loading exams...</p>
          </div>
        ) : error ? (
          <div className="duo-card !border-[#FDA4AF] !bg-[#FFF1F2] !shadow-[0_4px_0_#FECDD3] p-8 text-center space-y-3">
            <p className="text-sm font-bold text-[#B91C1C]">{error}</p>
            <button
              type="button"
              onClick={() => void loadExams()}
              className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredExams.length === 0 ? (
          <div className="duo-card p-14 text-center space-y-4">
            <p className="text-sm font-semibold text-[#64748B]">No exams match your current filters.</p>
            <Link
              href="/admin/generate"
              className="duo-btn-primary h-10 px-5 inline-flex items-center justify-center gap-2 text-sm"
            >
              Generate New Exam with AI
            </Link>
          </div>
        ) : (
          <>
            <div className="hidden xl:block duo-card overflow-x-auto">
              <table className="w-full text-left text-sm text-[#334155]">
                <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B] tracking-wider">
                  <tr>
                    <th className="px-4 py-3">Title &amp; Slug</th>
                    <th className="px-3 py-3 whitespace-nowrap">Category</th>
                    <th className="px-3 py-3 whitespace-nowrap">Level &amp; Time</th>
                    <th className="px-3 py-3 whitespace-nowrap">Status &amp; Scope</th>
                    <th className="px-3 py-3 whitespace-nowrap">Updated</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y-2 divide-[#F1F5F9]">
                  {filteredExams.map((exam) => {
                    const st = (exam.status || "DRAFT").toUpperCase();
                    const scopeLabel = exam.visibilityScope || "PUBLIC";
                    return (
                      <tr key={exam.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3 max-w-[260px]">
                          <Link
                            href={`/admin/exams/${exam.id}`}
                            className="block font-bold text-[#0F172A] hover:text-[#2563EB] transition-colors leading-snug break-words"
                          >
                            {exam.title}
                          </Link>
                          {exam.slug?.trim() && (
                            <div className="text-xs text-[#64748B] mt-0.5 truncate" title={exam.slug}>
                              {exam.slug}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-block px-2.5 py-0.5 text-xs font-bold rounded-full bg-[#F1F5F9] text-[#334155] border-2 border-[#E2E8F0]">
                            {exam.category}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className="inline-block px-2.5 py-0.5 text-xs font-bold rounded-full bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#93C5FD]">
                              {exam.level}
                            </span>
                            <span className="text-xs text-[#64748B] font-semibold tabular-nums">
                              {exam.durationMin} min
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold tracking-wide rounded-full border-2 whitespace-nowrap ${
                                st === "PUBLISHED"
                                  ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]"
                                  : st === "ARCHIVED"
                                  ? "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
                                  : "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  st === "PUBLISHED" ? "bg-[#58CC02]" : st === "ARCHIVED" ? "bg-[#FF4B4B]" : "bg-[#FF9600]"
                                }`}
                              />
                              {st}
                            </span>
                            <span
                              className="inline-block max-w-[155px] truncate px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1]"
                              title={scopeLabel}
                            >
                              {scopeLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-xs text-[#64748B] font-semibold tabular-nums">
                          {formatExamDate(exam.updatedAt, exam.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/admin/exams/${exam.id}`}
                              className="duo-btn-secondary h-8 px-3 inline-flex items-center justify-center text-xs"
                            >
                              Edit
                            </Link>
                            {isAdminUser && (
                              <button
                                type="button"
                                onClick={() => handleDelete(exam.id, exam.title)}
                                disabled={deletingId === exam.id}
                                className="h-8 px-3 inline-flex items-center justify-center text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] hover:bg-[#FFE4E6] border-2 border-[#FDA4AF] shadow-[0_2px_0_#FECDD3] active:translate-y-[1px] active:shadow-none transition-all disabled:translate-y-0 disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:shadow-none disabled:opacity-100 cursor-pointer disabled:cursor-not-allowed"
                              >
                                {deletingId === exam.id ? "..." : "Delete"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredExams.map((exam) => {
                const st = (exam.status || "DRAFT").toUpperCase();
                const scopeLabel = exam.visibilityScope || "PUBLIC";
                return (
                  <div key={exam.id} className="duo-card p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-3 min-w-0">
                      <div className="space-y-1 min-w-0">
                        <Link
                          href={`/admin/exams/${exam.id}`}
                          className="block font-bold text-sm text-[#0F172A] hover:text-[#2563EB] transition-colors leading-snug break-words"
                        >
                          {exam.title}
                        </Link>
                        {exam.slug?.trim() && (
                          <div className="text-xs text-[#64748B] break-all">
                            {exam.slug}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-block px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#F1F5F9] text-[#334155] border-2 border-[#E2E8F0]">
                          {exam.category}
                        </span>
                        <span className="inline-block px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#93C5FD]">
                          {exam.level}
                        </span>
                        <span className="inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1] tabular-nums">
                          {exam.durationMin} min
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-bold tracking-wide rounded-full border-2 ${
                            st === "PUBLISHED"
                              ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]"
                              : st === "ARCHIVED"
                              ? "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
                              : "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              st === "PUBLISHED" ? "bg-[#58CC02]" : st === "ARCHIVED" ? "bg-[#FF4B4B]" : "bg-[#FF9600]"
                            }`}
                          />
                          {st}
                        </span>
                        <span
                          className="inline-block max-w-full truncate px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#F8FAFC] text-[#475569] border border-[#CBD5E1]"
                          title={scopeLabel}
                        >
                          {scopeLabel}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
                      <span className="text-xs text-[#64748B] font-semibold tabular-nums">
                        Updated {formatExamDate(exam.updatedAt, exam.createdAt)}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/admin/exams/${exam.id}`}
                          className="duo-btn-secondary min-h-9 px-3.5 inline-flex items-center justify-center text-xs"
                        >
                          Edit
                        </Link>
                        {isAdminUser && (
                          <button
                            type="button"
                            onClick={() => handleDelete(exam.id, exam.title)}
                            disabled={deletingId === exam.id}
                            className="min-h-9 px-3.5 inline-flex items-center justify-center text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] hover:bg-[#FFE4E6] border-2 border-[#FDA4AF] shadow-[0_2px_0_#FECDD3] active:translate-y-[1px] active:shadow-none transition-all disabled:translate-y-0 disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:shadow-none disabled:opacity-100 cursor-pointer disabled:cursor-not-allowed"
                          >
                            {deletingId === exam.id ? "..." : "Delete"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* New Blank Exam Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="duo-card w-full max-w-lg p-6">
            <div className="flex items-center justify-between pb-4 border-b-2 border-[#E2E8F0]">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">Create New Exam</h2>
                <p className="text-xs text-[#64748B]">Starts in DRAFT status until reviewed and published.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                aria-label="Close modal"
                className="h-8 w-8 rounded-[10px] inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {createError && (
              <div role="alert" className="mt-4 p-3 rounded-[14px] bg-[#FFF1F2] border-2 border-[#FDA4AF] text-xs font-bold text-[#B91C1C]">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. IELTS Academic Reading Practice 1"
                  value={formData.Title}
                  onChange={(e) => setFormData({ ...formData, Title: e.target.value })}
                  className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Slug (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Auto-generated from title if blank"
                  value={formData.Slug || ""}
                  onChange={(e) => setFormData({ ...formData, Slug: e.target.value })}
                  className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Category
                  </label>
                  <div className="relative">
                    <select
                      value={formData.Category}
                      onChange={(e) => setFormData({ ...formData, Category: e.target.value })}
                      className="duo-input h-10 w-full appearance-none pl-3.5 pr-9 text-sm font-medium text-[#0F172A] cursor-pointer"
                    >
                      {Object.values(ExamCategory).map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <svg
                      className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Level
                  </label>
                  <div className="relative">
                    <select
                      value={formData.Level}
                      onChange={(e) => setFormData({ ...formData, Level: e.target.value })}
                      className="duo-input h-10 w-full appearance-none pl-3.5 pr-9 text-sm font-medium text-[#0F172A] cursor-pointer"
                    >
                      {Object.values(ExamLevel).map((lvl) => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </select>
                    <svg
                      className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={formData.DurationMin}
                    onChange={(e) => setFormData({ ...formData, DurationMin: Number(e.target.value) })}
                    className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A] tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                    Cover Image URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={formData.ImageUrl || ""}
                    onChange={(e) => setFormData({ ...formData, ImageUrl: e.target.value })}
                    className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Description (Markdown)
                </label>
                <textarea
                  rows={3}
                  placeholder="Exam summary, instructions, or overview..."
                  value={formData.DescriptionMd || ""}
                  onChange={(e) => setFormData({ ...formData, DescriptionMd: e.target.value })}
                  className="duo-input w-full px-4 py-3 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t-2 border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="duo-btn-secondary h-10 px-4 inline-flex items-center justify-center text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="duo-btn-primary h-10 px-5 inline-flex items-center justify-center text-sm cursor-pointer disabled:cursor-not-allowed"
                >
                  {createSubmitting ? "Creating..." : "Create Exam"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <Modal
        open={pendingDeleteExam !== null}
        onClose={() => !deletingId && setPendingDeleteExam(null)}
        title="Delete Exam?"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingDeleteExam(null)}
              disabled={Boolean(deletingId)}
              className="duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmDeleteExam()}
              disabled={Boolean(deletingId)}
              className="h-9 px-4 inline-flex items-center justify-center text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] hover:bg-[#EF4444] text-white shadow-[0_3px_0_#B91C1C] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {deletingId ? "Deleting..." : "Delete Exam"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#334155]">
          Delete &ldquo;{pendingDeleteExam?.title}&rdquo;? This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
