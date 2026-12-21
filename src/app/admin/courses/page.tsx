"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { apisAi, apisCourse } from "@/utils/api.customize";
import { listExams } from "@/app/admin/_lib/adminApi";
import type { AdminExamListItem } from "@/app/admin/_lib/types";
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

interface CourseItem {
  id: string;
  slug: string;
  title: string;
  category?: string | null;
  level?: string | null;
  status: string;
}

interface LessonItem {
  id: string;
  idx: number;
  title: string;
  durationMin?: number | null;
  quizExamId?: string | null;
}

interface CourseDetail extends CourseItem {
  descriptionMd?: string | null;
  lessons: LessonItem[];
}

const COURSE_CATEGORIES = [
  "IELTS",
  "IELTS_ACADEMIC",
  "IELTS_GENERAL",
  "SKILL_READING",
  "SKILL_LISTENING",
  "SKILL_WRITING",
  "SKILL_SPEAKING",
  "GRAMMAR",
  "VOCABULARY",
  "PRONUNCIATION",
  "ACADEMIC_ENGLISH",
  "GENERAL_ENGLISH",
  "TOEIC",
];

const COURSE_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const COURSE_STATUSES = ["DRAFT", "PUBLISHED"];

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [exams, setExams] = useState<AdminExamListItem[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiDegraded, setAiDegraded] = useState(false);

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseDetail | null>(null);
  const [savingCourse, setSavingCourse] = useState(false);
  const [courseForm, setCourseForm] = useState({
    slug: "",
    title: "",
    descriptionMd: "",
    category: "IELTS_ACADEMIC",
    level: "B2",
    status: "DRAFT",
  });

  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<LessonItem | null>(null);
  const [loadingLessonDetail, setLoadingLessonDetail] = useState(false);
  const [savingLesson, setSavingLesson] = useState(false);
  const lessonLoadSeqRef = useRef(0);
  const [lessonForm, setLessonForm] = useState({
    idx: 1,
    title: "",
    contentMd: "",
    durationMin: 20,
    quizExamId: "",
  });

  const [pendingDelete, setPendingDelete] = useState<CourseItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingDeleteLesson, setPendingDeleteLesson] = useState<LessonItem | null>(null);
  const [deletingLesson, setDeletingLesson] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);

  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  };

  const loadCourseDetail = useCallback(async (slug: string) => {
    setDetailLoading(true);
    try {
      const res = await apisCourse.get<{ data?: CourseDetail[] }>(`/getbyslug/${encodeURIComponent(slug)}`);
      const arr = res.data?.data;
      if (Array.isArray(arr) && arr.length > 0) {
        setSelectedCourse(arr[0]);
      } else {
        setSelectedCourse(null);
      }
    } catch (err) {
      showToast(extractApiError(err, "Failed to load course lessons"), "error");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pubRes, draftRes, examRes, aiRes] = await Promise.allSettled([
        apisCourse.get<{ data?: CourseItem[] }>("/getpublishedcourse/", {
          params: { status: "PUBLISHED", page: 1, pageSize: 100 },
        }),
        apisCourse.get<{ data?: CourseItem[] }>("/getpublishedcourse/", {
          params: { status: "DRAFT", page: 1, pageSize: 100 },
        }),
        listExams(),
        apisAi.get("/health"),
      ]);

      if (pubRes.status === "rejected" && draftRes.status === "rejected") {
        throw pubRes.reason;
      }

      const combined = new Map<string, CourseItem>();
      for (const r of [pubRes, draftRes]) {
        if (r.status === "fulfilled" && Array.isArray(r.value?.data?.data)) {
          for (const c of r.value.data.data) {
            combined.set(c.id, c);
          }
        }
      }
      const list = Array.from(combined.values());
      setCourses(list);
      if (examRes.status === "fulfilled") setExams(examRes.value);
      setAiDegraded(aiRes.status === "rejected");

      if (list.length > 0) {
        const targetSlug = selectedCourse?.slug && combined.has(selectedCourse.id) ? selectedCourse.slug : list[0].slug;
        await loadCourseDetail(targetSlug);
      } else {
        setSelectedCourse(null);
      }
    } catch (err) {
      setError(extractApiError(err, "Failed to load courses"));
    } finally {
      setLoading(false);
    }
  }, [loadCourseDetail, selectedCourse?.id, selectedCourse?.slug]);

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    try {
      const slug =
        courseForm.slug.trim() ||
        courseForm.title
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
      const payload = {
        slug,
        title: courseForm.title.trim(),
        descriptionMd: courseForm.descriptionMd.trim() || null,
        category: courseForm.category,
        level: courseForm.level,
        status: courseForm.status,
      };
      if (editingCourse) {
        await apisCourse.put(`/admin/update/${editingCourse.id}`, payload);
        showToast("Course updated", "success");
      } else {
        await apisCourse.post("/admin/create", payload);
        showToast("Course created", "success");
      }
      setCourseModalOpen(false);
      await loadAll();
      await loadCourseDetail(slug);
    } catch (err) {
      showToast(extractApiError(err, "Failed to save course"), "error");
    } finally {
      setSavingCourse(false);
    }
  };

  const openEditLesson = async (lesson: LessonItem) => {
    const seq = ++lessonLoadSeqRef.current;
    setEditingLesson(lesson);
    setLessonForm({
      idx: lesson.idx,
      title: lesson.title,
      contentMd: "",
      durationMin: lesson.durationMin ?? 20,
      quizExamId: lesson.quizExamId || "",
    });
    setLessonModalOpen(true);
    setLoadingLessonDetail(true);
    try {
      const res = await apisCourse.get<{
        data?: {
          idx?: number;
          title?: string;
          contentMd?: string | null;
          durationMin?: number | null;
          quizExamId?: string | null;
        };
      }>(`/lesson/${lesson.id}`);
      if (seq !== lessonLoadSeqRef.current) return;
      const detail = res.data?.data;
      if (detail) {
        setLessonForm({
          idx: detail.idx ?? lesson.idx,
          title: detail.title ?? lesson.title,
          contentMd: detail.contentMd ?? "",
          durationMin: detail.durationMin ?? 20,
          quizExamId: detail.quizExamId || "",
        });
      }
    } catch (err) {
      if (seq !== lessonLoadSeqRef.current) return;
      showToast(extractApiError(err, "Failed to load lesson details"), "error");
      setLessonModalOpen(false);
      setEditingLesson(null);
    } finally {
      if (seq === lessonLoadSeqRef.current) setLoadingLessonDetail(false);
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || loadingLessonDetail) return;
    setSavingLesson(true);
    try {
      const payload = {
        idx: Number(lessonForm.idx) || undefined,
        title: lessonForm.title.trim(),
        contentMd: lessonForm.contentMd.trim() || null,
        durationMin: Number(lessonForm.durationMin) || null,
        quizExamId: lessonForm.quizExamId.trim() || null,
      };
      if (editingLesson) {
        await apisCourse.put(`/admin/lesson/update/${editingLesson.id}`, payload);
        showToast("Lesson updated", "success");
      } else {
        await apisCourse.post(`/admin/${selectedCourse.id}/lesson/create`, payload);
        showToast("Lesson added to course", "success");
      }
      setLessonModalOpen(false);
      setEditingLesson(null);
      await loadCourseDetail(selectedCourse.slug);
    } catch (err) {
      showToast(
        extractApiError(err, editingLesson ? "Failed to update lesson" : "Failed to add lesson"),
        "error"
      );
    } finally {
      setSavingLesson(false);
    }
  };

  const handleDeleteLesson = async () => {
    if (!pendingDeleteLesson || !selectedCourse) return;
    setDeletingLesson(true);
    try {
      await apisCourse.delete(`/admin/lesson/delete/${pendingDeleteLesson.id}`);
      showToast("Lesson deleted", "success");
      setPendingDeleteLesson(null);
      await loadCourseDetail(selectedCourse.slug);
    } catch (err) {
      showToast(extractApiError(err, "Failed to delete lesson"), "error");
    } finally {
      setDeletingLesson(false);
    }
  };

  const handleDeleteCourse = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await apisCourse.delete(`/admin/delete/${pendingDelete.id}`);
      showToast("Course deleted", "success");
      setPendingDelete(null);
      setSelectedCourse(null);
      await loadAll();
    } catch (err) {
      showToast(extractApiError(err, "Failed to delete course"), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Admin • Course Builder"
        title="Courses & Lesson Builder"
        description="Author structured IELTS courses, link quiz exams to lessons, and publish curricula."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingCourse(null);
              setCourseForm({
                slug: "",
                title: "",
                descriptionMd: "",
                category: "IELTS_ACADEMIC",
                level: "B2",
                status: "DRAFT",
              });
              setCourseModalOpen(true);
            }}
            className="duo-btn-primary h-10 px-4 text-xs cursor-pointer"
          >
            New Course
          </button>
        }
      />

      {aiDegraded && (
        <AdminDegradedAiBanner
          message="AI Companion service is currently degraded."
          detail="Course & Lesson Builder CRUD operates independently."
          onRetry={() => void loadAll()}
        />
      )}

      {loading ? (
        <AdminLoadingState label="Loading courses..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadAll()} />
      ) : courses.length === 0 ? (
        <AdminEmptyState
          title="No courses created yet"
          description="Create your first IELTS course and attach ordered lessons."
          action={
            <button
              type="button"
              onClick={() => setCourseModalOpen(true)}
              className="duo-btn-primary h-9 px-4 text-xs cursor-pointer"
            >
              Create First Course
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
          {/* Course List */}
          <div className="duo-card p-4 space-y-2 max-h-[75vh] overflow-y-auto">
            <div className="text-xs font-bold uppercase tracking-wider text-[#64748B] pb-2 border-b-2 border-[#E2E8F0]">
              Courses ({courses.length})
            </div>
            {courses.map((c) => {
              const active = selectedCourse?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void loadCourseDetail(c.slug)}
                  className={`w-full text-left p-3 rounded-[14px] border-2 transition-all cursor-pointer space-y-1 ${
                    active
                      ? "bg-[#EFF6FF] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                      : "bg-[#F8FAFC] border-transparent hover:border-[#CBD5E1]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-[#0F172A] truncate">{c.title}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        c.status === "PUBLISHED"
                          ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]"
                          : "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate">
                    {c.category || "—"} · {c.level || "—"}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Course & Lessons */}
          <div className="space-y-4 min-w-0">
            {detailLoading ? (
              <AdminLoadingState label="Loading course lessons..." />
            ) : !selectedCourse ? (
              <AdminEmptyState title="Select a course" description="Choose a course on the left to manage its lessons." />
            ) : (
              <div className="duo-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-[#E2E8F0]">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-[#0F172A]">{selectedCourse.title}</h2>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                        {selectedCourse.status}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[#64748B] mt-0.5">{selectedCourse.slug}</p>
                    {selectedCourse.descriptionMd && (
                      <p className="text-xs text-[#334155] mt-2">{selectedCourse.descriptionMd}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourse(selectedCourse);
                        setCourseForm({
                          slug: selectedCourse.slug,
                          title: selectedCourse.title,
                          descriptionMd: selectedCourse.descriptionMd || "",
                          category: selectedCourse.category || "IELTS_ACADEMIC",
                          level: selectedCourse.level || "B2",
                          status: selectedCourse.status || "DRAFT",
                        });
                        setCourseModalOpen(true);
                      }}
                      className="duo-btn-secondary h-9 px-3 text-xs cursor-pointer"
                    >
                      Edit Course
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        lessonLoadSeqRef.current++;
                        setEditingLesson(null);
                        setLoadingLessonDetail(false);
                        const nextIdx =
                          selectedCourse.lessons.length > 0
                            ? Math.max(...selectedCourse.lessons.map((l) => l.idx)) + 1
                            : 1;
                        setLessonForm({
                          idx: nextIdx,
                          title: "",
                          contentMd: "",
                          durationMin: 20,
                          quizExamId: "",
                        });
                        setLessonModalOpen(true);
                      }}
                      className="duo-btn-primary h-9 px-3 text-xs cursor-pointer"
                    >
                      Add Lesson
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(selectedCourse)}
                      className="h-9 px-3 text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] border-2 border-[#FDA4AF] cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Lessons ({selectedCourse.lessons.length})
                  </h3>
                  {selectedCourse.lessons.length === 0 ? (
                    <div className="p-6 text-center rounded-[14px] border-2 border-dashed border-[#CBD5E1] text-xs text-[#64748B]">
                      No lessons added yet. Click &ldquo;Add Lesson&rdquo; to build the syllabus.
                    </div>
                  ) : (
                    selectedCourse.lessons
                      .slice()
                      .sort((a, b) => a.idx - b.idx)
                      .map((l) => {
                        const linkedExam = exams.find((ex) => ex.id === l.quizExamId);
                        return (
                          <div
                            key={l.id}
                            className="p-3.5 rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-7 h-7 rounded-[10px] bg-[#EFF6FF] border border-[#93C5FD] text-[#1D4ED8] font-bold text-xs inline-flex items-center justify-center tabular-nums shrink-0">
                                {l.idx}
                              </span>
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-[#0F172A] break-words">{l.title}</div>
                                <div className="text-[11px] text-[#64748B]">
                                  {l.durationMin ? `${l.durationMin} mins` : "Duration unset"}
                                  {linkedExam ? ` · Quiz: ${linkedExam.title}` : l.quizExamId ? ` · Quiz ID: ${l.quizExamId}` : ""}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => void openEditLesson(l)}
                                className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteLesson(l)}
                                className="h-8 px-3 text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] border-2 border-[#FDA4AF] cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create/Edit Course Modal */}
      {courseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editingCourse ? "Edit Course" : "Create Course"}
              </h2>
              <button type="button" onClick={() => setCourseModalOpen(false)} className="text-xs font-bold text-[#64748B] cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleSaveCourse} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Title *</label>
                <input
                  required
                  value={courseForm.title}
                  onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                  className="duo-input h-9 w-full px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Slug *</label>
                <input
                  required
                  value={courseForm.slug}
                  onChange={(e) => setCourseForm({ ...courseForm, slug: e.target.value })}
                  placeholder="ielts-academic-reading-mastery"
                  className="duo-input h-9 w-full px-3 text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Category</label>
                  <select
                    value={courseForm.category}
                    onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                    className="duo-input h-9 w-full px-2 text-xs"
                  >
                    {(courseForm.category && !COURSE_CATEGORIES.includes(courseForm.category)
                      ? [courseForm.category, ...COURSE_CATEGORIES]
                      : COURSE_CATEGORIES
                    ).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Level</label>
                  <select
                    value={courseForm.level}
                    onChange={(e) => setCourseForm({ ...courseForm, level: e.target.value })}
                    className="duo-input h-9 w-full px-2 text-xs"
                  >
                    {COURSE_LEVELS.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Status</label>
                  <select
                    value={courseForm.status}
                    onChange={(e) => setCourseForm({ ...courseForm, status: e.target.value })}
                    className="duo-input h-9 w-full px-2 text-xs"
                  >
                    {COURSE_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Description (Markdown)</label>
                <textarea
                  rows={3}
                  value={courseForm.descriptionMd}
                  onChange={(e) => setCourseForm({ ...courseForm, descriptionMd: e.target.value })}
                  className="duo-input w-full p-2.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setCourseModalOpen(false)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={savingCourse} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">
                  {savingCourse ? "Saving..." : "Save Course"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Lesson Modal */}
      {lessonModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editingLesson ? "Edit Lesson" : "Add Lesson"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  lessonLoadSeqRef.current++;
                  setLessonModalOpen(false);
                  setEditingLesson(null);
                  setLoadingLessonDetail(false);
                }}
                className="text-xs font-bold text-[#64748B] cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveLesson} className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Order</label>
                  <input
                    type="number"
                    min={1}
                    value={lessonForm.idx}
                    onChange={(e) => setLessonForm({ ...lessonForm, idx: Number(e.target.value) })}
                    className="duo-input h-9 w-full px-2.5 text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-[#334155] mb-1">Lesson Title *</label>
                  <input
                    required
                    value={lessonForm.title}
                    onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Minutes</label>
                  <input
                    type="number"
                    min={1}
                    value={lessonForm.durationMin}
                    onChange={(e) => setLessonForm({ ...lessonForm, durationMin: Number(e.target.value) })}
                    className="duo-input h-9 w-full px-2.5 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Linked Quiz Exam (Optional)</label>
                <select
                  value={lessonForm.quizExamId}
                  onChange={(e) => setLessonForm({ ...lessonForm, quizExamId: e.target.value })}
                  className="duo-input h-9 w-full px-3 text-xs"
                >
                  <option value="">None</option>
                  {lessonForm.quizExamId && !exams.some((ex) => ex.id === lessonForm.quizExamId) && (
                    <option value={lessonForm.quizExamId}>
                      Linked Exam ({lessonForm.quizExamId})
                    </option>
                  )}
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Lesson Content (Markdown)</label>
                <textarea
                  rows={5}
                  disabled={loadingLessonDetail}
                  placeholder={loadingLessonDetail ? "Loading lesson content..." : undefined}
                  value={lessonForm.contentMd}
                  onChange={(e) => setLessonForm({ ...lessonForm, contentMd: e.target.value })}
                  className="duo-input w-full p-2.5 text-xs font-mono disabled:opacity-60"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    lessonLoadSeqRef.current++;
                    setLessonModalOpen(false);
                    setEditingLesson(null);
                    setLoadingLessonDetail(false);
                  }}
                  className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLesson || loadingLessonDetail}
                  className="duo-btn-primary h-9 px-4 text-xs cursor-pointer disabled:opacity-60"
                >
                  {savingLesson
                    ? "Saving..."
                    : loadingLessonDetail
                    ? "Loading..."
                    : editingLesson
                    ? "Save Lesson"
                    : "Add Lesson"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Modal
        open={pendingDeleteLesson !== null}
        onClose={() => !deletingLesson && setPendingDeleteLesson(null)}
        title="Delete Lesson?"
        footer={
          <>
            <button type="button" onClick={() => setPendingDeleteLesson(null)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingLesson}
              onClick={() => void handleDeleteLesson()}
              className="h-9 px-4 text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] text-white cursor-pointer"
            >
              {deletingLesson ? "Deleting..." : "Delete"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#334155]">
          Delete lesson &ldquo;{pendingDeleteLesson?.title}&rdquo; from this course?
        </p>
      </Modal>

      <Modal
        open={pendingDelete !== null}
        onClose={() => !deleting && setPendingDelete(null)}
        title="Delete Course?"
        footer={
          <>
            <button type="button" onClick={() => setPendingDelete(null)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteCourse()}
              className="h-9 px-4 text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] text-white cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#334155]">
          Delete course &ldquo;{pendingDelete?.title}&rdquo; and all its lessons?
        </p>
      </Modal>

      <AdminToast toast={toast} />
    </div>
  );
}
