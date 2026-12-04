"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { listExams, createExam, deleteExam } from "@/app/admin/_lib/adminApi";
import {
  AdminExamListItem,
  AdminExamCreate,
  ExamCategory,
  ExamLevel,
} from "@/app/admin/_lib/types";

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

const STATUS_FILTERS = ["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as const;

export default function AdminExamsPage() {
  const router = useRouter();
  const [exams, setExams] = useState<AdminExamListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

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
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [exams, searchQuery, selectedCategory, selectedStatus]);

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

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Delete "${title}"? This action cannot be undone.`)) {
      return;
    }

    try {
      setDeletingId(id);
      await deleteExam(id);
      setExams((prev) => prev.filter((x) => x.id !== id));
    } catch (err: unknown) {
      alert(getErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
            Admin • Exam Bank
          </p>
          <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900">
            Exams
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage IELTS & Grammar exams, inspect AI-generated drafts, and control publication.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/generate"
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-md shadow-blue-600/25 transition active:scale-[0.99]"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
            </svg>
            <span>Generate with AI</span>
          </Link>
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400 transition cursor-pointer"
          >
            <span>+ New Blank Exam</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Exams", value: stats.total, accent: "text-slate-900", chip: "bg-slate-100 text-slate-600" },
          { label: "Published", value: stats.published, accent: "text-emerald-700", chip: "bg-emerald-50 text-emerald-700" },
          { label: "Drafts in Review", value: stats.draft, accent: "text-amber-700", chip: "bg-amber-50 text-amber-700" },
          { label: "Grammar Sets", value: stats.grammar, accent: "text-[#2563EB]", chip: "bg-blue-50 text-[#2563EB]" },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">{card.label}</span>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${card.chip}`}>
                Live
              </span>
            </div>
            <div className={`mt-2 text-2xl font-extrabold tracking-tight ${card.accent}`}>
              {loading ? "—" : card.value}
            </div>
          </div>
        ))}
      </div>

      {/* Search & Filters Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative w-full md:w-96">
            <svg
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              placeholder="Search by title or slug..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 transition"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setSelectedStatus(st)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition shrink-0 cursor-pointer border ${
                  selectedStatus === st
                    ? "bg-[#2563EB] text-white border-[#2563EB]"
                    : "bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 shrink-0">
            Category:
          </span>
          {["ALL", ...Object.values(ExamCategory)].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition shrink-0 cursor-pointer border ${
                selectedCategory.toUpperCase() === cat.toUpperCase()
                  ? "bg-blue-50 text-[#1D4ED8] border-blue-200"
                  : "bg-white text-slate-600 hover:bg-slate-50 border-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Table */}
      <div>
        {loading ? (
          <div className="p-14 text-center rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <div className="w-9 h-9 mx-auto border-3 border-blue-200 border-t-[#2563EB] rounded-full animate-spin" />
            <p className="mt-3 text-sm font-medium text-slate-500">Loading exams...</p>
          </div>
        ) : error ? (
          <div className="p-8 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-700">{error}</p>
            <button
              type="button"
              onClick={() => void loadExams()}
              className="px-4 py-2 text-xs font-bold bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-xl transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredExams.length === 0 ? (
          <div className="p-14 text-center rounded-2xl bg-white border border-dashed border-slate-300 space-y-4">
            <p className="text-sm font-medium text-slate-500">No exams match your current filters.</p>
            <Link
              href="/admin/generate"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-md shadow-blue-600/20 transition"
            >
              Generate New Exam with AI
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 overflow-x-auto bg-white shadow-2xs">
            <table className="w-full text-left text-sm text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Title & Slug</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">Level</th>
                  <th className="px-5 py-3.5">Duration</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Updated</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExams.map((exam) => {
                  const st = (exam.status || "DRAFT").toUpperCase();
                  return (
                    <tr key={exam.id} className="hover:bg-blue-50/35 transition">
                      <td className="px-6 py-4">
                        <Link
                          href={`/admin/exams/${exam.id}`}
                          className="font-bold text-slate-900 hover:text-[#2563EB] transition"
                        >
                          {exam.title}
                        </Link>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          {exam.slug}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-block px-2.5 py-0.5 text-xs font-bold rounded-lg bg-slate-100 text-slate-700 border border-slate-200">
                          {exam.category}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-block px-2 py-0.5 text-xs font-bold rounded-md bg-blue-50 text-[#1D4ED8]">
                          {exam.level}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-500 font-medium">
                        {exam.durationMin} min
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold tracking-wide rounded-full border ${
                            st === "PUBLISHED"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : st === "ARCHIVED"
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              st === "PUBLISHED" ? "bg-emerald-500" : st === "ARCHIVED" ? "bg-rose-500" : "bg-amber-500"
                            }`}
                          />
                          {st}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-500">
                        {new Date(exam.updatedAt || exam.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/admin/exams/${exam.id}`}
                            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-blue-50 text-[#1D4ED8] hover:bg-blue-100 border border-blue-200 transition"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDelete(exam.id, exam.title)}
                            disabled={deletingId === exam.id}
                            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition disabled:opacity-50 cursor-pointer"
                          >
                            {deletingId === exam.id ? "..." : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Blank Exam Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Create New Exam</h2>
                <p className="text-xs text-slate-500">Starts in DRAFT status until reviewed and published.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {createError && (
              <div role="alert" className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. IELTS Academic Reading Practice 1"
                  value={formData.Title}
                  onChange={(e) => setFormData({ ...formData, Title: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Slug (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Auto-generated from title if blank"
                  value={formData.Slug || ""}
                  onChange={(e) => setFormData({ ...formData, Slug: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Category
                  </label>
                  <select
                    value={formData.Category}
                    onChange={(e) => setFormData({ ...formData, Category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  >
                    {Object.values(ExamCategory).map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Level
                  </label>
                  <select
                    value={formData.Level}
                    onChange={(e) => setFormData({ ...formData, Level: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  >
                    {Object.values(ExamLevel).map((lvl) => (
                      <option key={lvl} value={lvl}>{lvl}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={formData.DurationMin}
                    onChange={(e) => setFormData({ ...formData, DurationMin: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Cover Image URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={formData.ImageUrl || ""}
                    onChange={(e) => setFormData({ ...formData, ImageUrl: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Description (Markdown)
                </label>
                <textarea
                  rows={3}
                  placeholder="Exam summary, instructions, or overview..."
                  value={formData.DescriptionMd || ""}
                  onChange={(e) => setFormData({ ...formData, DescriptionMd: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-md shadow-blue-600/20 transition disabled:opacity-50 cursor-pointer"
                >
                  {createSubmitting ? "Creating..." : "Create Exam"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
