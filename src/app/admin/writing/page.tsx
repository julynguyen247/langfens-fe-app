"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apisAi, apisWriting } from "@/utils/api.customize";
import { getStoredAdminUser, isAdminRole } from "@/app/admin/_lib/adminAuth";
import { uploadExamImage } from "@/app/admin/_lib/adminApi";
import Modal from "@/components/Modal";
import {
  AdminDegradedAiBanner,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  AdminToast,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface WritingExamItem {
  id: string;
  title: string;
  slug: string;
  taskText: string;
  examType: number | string;
  level?: string | null;
  tag?: string | null;
  modelAnswers?: string[] | null;
  imageUrl?: string | null;
  createdAt: string;
  chartDescription?: string | null;
  chartDataSpecJson?: string | null;
}

const WRITING_TYPES = [
  { value: 1, label: "WRITING_TASK1 (Task 1)" },
  { value: 2, label: "WRITING_TASK2 (Task 2)" },
  { value: 0, label: "TOEIC Writing" },
] as const;

function formatWritingType(val: number | string): string {
  if (val === 1 || val === "WRITING_TASK1") return "WRITING_TASK1";
  if (val === 2 || val === "WRITING_TASK2") return "WRITING_TASK2";
  if (val === 0 || val === "TOEIC") return "TOEIC";
  return String(val);
}

function normalizeWritingTypeNum(val: number | string): number {
  if (val === 1 || val === "WRITING_TASK1") return 1;
  if (val === 0 || val === "TOEIC") return 0;
  return 2;
}

const SAMPLE_RQ2_WRITING = JSON.stringify(
  {
    exams: [
      {
        title: "RQ2 Task 2: Urban Public Transit Investment",
        taskText:
          "Some cities invest heavily in expanding underground rail networks while others prioritize electric bus fleets. Discuss both approaches and give your opinion.",
        taskType: "TASK_2",
        level: "B2",
        tag: "urban-transport",
        modelAnswers: [],
      },
    ],
  },
  null,
  2
);

export default function AdminWritingPage() {
  const [exams, setExams] = useState<WritingExamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiDegraded, setAiDegraded] = useState(false);
  const [search, setSearch] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  const [editing, setEditing] = useState<WritingExamItem | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [form, setForm] = useState({
    title: "",
    slug: "",
    taskText: "",
    examType: 2,
    level: "B2",
    tag: "",
    imageUrl: "",
    modelAnswersText: "",
    chartDescription: "",
    chartDataSpecJson: "",
  });

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importJson, setImportJson] = useState(SAMPLE_RQ2_WRITING);
  const [importing, setImporting] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<WritingExamItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);

  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setIsAdmin(isAdminRole(getStoredAdminUser()?.roles));
    try {
      const [examsRes, aiHealthRes] = await Promise.allSettled([
        apisWriting.get<{ data?: WritingExamItem[] }>("/admin/writing/exams"),
        apisAi.get("/health"),
      ]);
      if (examsRes.status === "rejected") throw examsRes.reason;
      setExams(Array.isArray(examsRes.value?.data?.data) ? examsRes.value.data.data : []);
      setAiDegraded(aiHealthRes.status === "rejected");
    } catch (err) {
      setError(extractApiError(err, "Failed to load Writing Bank"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.taskText.toLowerCase().includes(q) ||
        (e.tag || "").toLowerCase().includes(q)
    );
  }, [exams, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: "",
      slug: "",
      taskText: "",
      examType: 2,
      level: "B2",
      tag: "",
      imageUrl: "",
      modelAnswersText: "",
      chartDescription: "",
      chartDataSpecJson: "",
    });
    setIsEditorOpen(true);
  };

  const openEdit = (item: WritingExamItem) => {
    setEditing(item);
    setForm({
      title: item.title,
      slug: item.slug || "",
      taskText: item.taskText,
      examType: normalizeWritingTypeNum(item.examType),
      level: item.level || "B2",
      tag: item.tag || "",
      imageUrl: item.imageUrl || "",
      modelAnswersText: (item.modelAnswers || []).join("\n---\n"),
      chartDescription: item.chartDescription || "",
      chartDataSpecJson: item.chartDataSpecJson || "",
    });
    setIsEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const slug =
        form.slug.trim() ||
        form.title
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
      const modelAnswers = form.modelAnswersText
        .split(/\n---\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        title: form.title.trim(),
        taskText: form.taskText.trim(),
        slug,
        examType: form.examType,
        level: form.level.trim() || "B2",
        tag: form.tag.trim() || null,
        modelAnswers: modelAnswers.length ? modelAnswers : null,
        imageUrl: form.imageUrl.trim() || "",
        createdAt: new Date().toISOString(),
        chartDescription: form.chartDescription.trim() || null,
        chartDataSpecJson: form.chartDataSpecJson.trim() || null,
      };

      if (editing) {
        await apisWriting.put(`/admin/writing/exams/${editing.id}`, payload);
        showToast("Writing exam updated", "success");
      } else {
        await apisWriting.post("/admin/writing/exams", payload);
        showToast("Writing exam created", "success");
      }
      setIsEditorOpen(false);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err, "Failed to save writing exam"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleImportRq2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    try {
      const parsed = JSON.parse(importJson);
      const body = Array.isArray(parsed) ? { exams: parsed } : parsed;
      await apisWriting.post("/admin/writing/exams/import", body);
      showToast("RQ2 WritingExam batch imported", "success");
      setIsImportOpen(false);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err, "RQ2 Writing import failed"), "error");
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await apisWriting.delete(`/admin/writing/exams/${pendingDelete.id}`);
      showToast("Writing exam deleted", "success");
      setPendingDelete(null);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err, "Delete failed"), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Editorial • Writing CMS"
        title="Writing Bank & RQ2 Import"
        description="Manage IELTS Task 1 & Task 2 prompts, Task 1 chart specs, model answers, and RQ2 WritingExam imports."
        actions={
          <>
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
            >
              Import RQ2 WritingExam JSON
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="duo-btn-primary h-10 px-4 text-xs cursor-pointer"
            >
              New Writing Task
            </button>
          </>
        }
      />

      {aiDegraded && (
        <AdminDegradedAiBanner
          message="AI Writing grading/comparison service is currently unreachable."
          detail="Writing Bank CMS CRUD and RQ2 JSON imports operate normally."
          onRetry={() => void loadData()}
        />
      )}

      <div className="duo-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search writing prompts by title, tag, or text..."
          className="duo-input h-10 w-full sm:w-96 px-3.5 text-sm"
        />
        <span className="text-xs font-bold text-[#64748B] tabular-nums">
          {filtered.length} prompt(s)
        </span>
      </div>

      {loading ? (
        <AdminLoadingState label="Loading Writing Bank..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadData()} />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          title="No writing prompts found"
          description="Create a new Writing Task 1/2 prompt or import an RQ2 WritingExam JSON batch."
          action={
            <button type="button" onClick={openCreate} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">
              Create Writing Task
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <div key={item.id} className="duo-card p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFFBEB] text-[#B45309] border-2 border-[#FCD34D]">
                    {formatWritingType(item.examType)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {item.level && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                        {item.level}
                      </span>
                    )}
                    {item.tag && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
                        {item.tag}
                      </span>
                    )}
                  </div>
                </div>
                <h2 className="text-base font-bold text-[#0F172A]">{item.title}</h2>
                <p className="text-xs text-[#334155] line-clamp-3 leading-relaxed">{item.taskText}</p>
                {item.chartDescription && (
                  <p className="text-[11px] text-[#64748B] italic">
                    Chart spec attached ({item.chartDescription.slice(0, 80)}…)
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
                >
                  Edit
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setPendingDelete(item)}
                    className="h-8 px-3 text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] border-2 border-[#FDA4AF] cursor-pointer"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="duo-card w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editing ? "Edit Writing Prompt" : "Create Writing Prompt"}
              </h2>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="text-xs font-bold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Title *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Slug</label>
                  <input
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    placeholder="auto-from-title"
                    className="duo-input h-9 w-full px-3 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Task Type</label>
                  <select
                    value={form.examType}
                    onChange={(e) => setForm({ ...form, examType: Number(e.target.value) })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  >
                    {WRITING_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">Level</label>
                    <input
                      value={form.level}
                      onChange={(e) => setForm({ ...form, level: e.target.value })}
                      className="duo-input h-9 w-full px-3 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1">Tag</label>
                    <input
                      value={form.tag}
                      onChange={(e) => setForm({ ...form, tag: e.target.value })}
                      className="duo-input h-9 w-full px-3 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Task Prompt *</label>
                <textarea
                  required
                  rows={4}
                  value={form.taskText}
                  onChange={(e) => setForm({ ...form, taskText: e.target.value })}
                  className="duo-input w-full p-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Chart / Diagram Image URL (Task 1)
                </label>
                <div className="flex gap-2">
                  <input
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="https://... or /uploads/images/..."
                    className="duo-input h-9 flex-1 px-3 text-xs"
                  />
                  {isAdmin && (
                    <label className="duo-btn-secondary h-9 px-3 inline-flex items-center text-xs cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingImage}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingImage(true);
                          try {
                            const url = await uploadExamImage(file);
                            setForm((prev) => ({ ...prev, imageUrl: url }));
                            showToast("Chart image uploaded", "success");
                          } catch (err) {
                            showToast(extractApiError(err, "Upload failed"), "error");
                          } finally {
                            setUploadingImage(false);
                            e.target.value = "";
                          }
                        }}
                      />
                      {uploadingImage ? "Uploading..." : "Upload"}
                    </label>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Chart Description &amp; Arithmetic Data Spec JSON (Optional)
                </label>
                <textarea
                  rows={2}
                  value={form.chartDescription}
                  onChange={(e) => setForm({ ...form, chartDescription: e.target.value })}
                  placeholder="Human-written chart summary for Task 1..."
                  className="duo-input w-full p-2.5 text-xs mb-2"
                />
                <textarea
                  rows={2}
                  value={form.chartDataSpecJson}
                  onChange={(e) => setForm({ ...form, chartDataSpecJson: e.target.value })}
                  placeholder='{"series":[...]}'
                  className="duo-input w-full p-2.5 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Model Answers (separate multiple answers with --- on its own line)
                </label>
                <textarea
                  rows={3}
                  value={form.modelAnswersText}
                  onChange={(e) => setForm({ ...form, modelAnswersText: e.target.value })}
                  className="duo-input w-full p-2.5 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="duo-btn-primary h-9 px-4 text-xs cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Prompt"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RQ2 Import Modal */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">Import RQ2 WritingExam JSON</h2>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="text-xs font-bold text-[#64748B] cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleImportRq2} className="space-y-3">
              <textarea
                rows={12}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                className="duo-input w-full p-3 text-xs font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsImportOpen(false)}
                  className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  className="duo-btn-primary h-9 px-4 text-xs cursor-pointer"
                >
                  {importing ? "Importing..." : "Import WritingExams"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Modal
        open={pendingDelete !== null}
        onClose={() => !deleting && setPendingDelete(null)}
        title="Delete Writing Prompt?"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDelete()}
              className="h-9 px-4 text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] text-white cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#334155]">
          Delete &ldquo;{pendingDelete?.title}&rdquo;? This cannot be undone.
        </p>
      </Modal>

      <AdminToast toast={toast} />
    </div>
  );
}
