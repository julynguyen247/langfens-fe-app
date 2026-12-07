"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  enrollCourse,
  extractCourseProgressItems,
  getCourseBySlug,
  getMyCourseProgress,
  type CourseProgressItem,
} from "@/services/courses";
import { useUserStore } from "@/stores/userStore";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type Lesson = {
  id: string;
  idx: number;
  title: string;
  durationMin?: number;
  quizExamId?: string;
  contentMd?: string;
};

type Course = {
  id: string;
  slug: string;
  title: string;
  descriptionMd?: string;
  category?: string;
  level?: string;
  status: string;
  lessons: Lesson[];
};

const CATEGORY_LABELS: Record<string, string> = {
  GRAMMAR: "Grammar",
  IELTS_GENERAL: "IELTS General",
  IELTS_ACADEMIC: "IELTS Academic",
  GENERAL_ENGLISH: "General English",
  ACADEMIC_ENGLISH: "Academic English",
  BUSINESS_ENGLISH: "Business English",
  SKILL_READING: "Reading",
  SKILL_LISTENING: "Listening",
  SKILL_WRITING: "Writing",
  SKILL_SPEAKING: "Speaking",
  TOEIC: "TOEIC",
  TOEFL: "TOEFL",
};

const ACRONYMS = new Set(["IELTS", "TOEIC", "TOEFL"]);

function formatCategoryLabel(category?: string): string | undefined {
  if (!category) return undefined;
  const key = category.trim().toUpperCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  return key
    .replace(/^SKILL_/, "")
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) =>
      ACRONYMS.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(" ");
}

function formatLevelLabel(level?: string): string {
  if (!level) return "";
  const trimmed = level.trim();
  if (/^[ABC][12]$/i.test(trimmed)) return trimmed.toUpperCase();
  return trimmed
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

export default function CourseDetailPage() {
  const params = useParams();
  const slug = params?.id as string;
  const router = useRouter();
  const userId = useUserStore((s) => s.user?.id);

  const [course, setCourse] = useState<Course | null>(null);
  const [progress, setProgress] = useState<CourseProgressItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [enrolled, setEnrolled] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchCourse() {
      if (!slug) return;
      try {
        setLoading(true);
        setLoadError(null);
        const res = await getCourseBySlug(slug);
        if (cancelled) return;
        const data = (res as any)?.data?.data ?? (res as any)?.data;
        const found = Array.isArray(data) ? data[0] : data;
        if (found && typeof found === "object" && "id" in found) {
          setCourse(found as Course);
        } else {
          setCourse(null);
        }
      } catch (e: unknown) {
        if (cancelled) return;
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (status !== 404) {
          setLoadError("Could not load this course right now. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchCourse();
    return () => {
      cancelled = true;
    };
  }, [slug, reloadNonce]);

  useEffect(() => {
    if (!course || !userId) {
      setProgress(null);
      setEnrolled(false);
      return;
    }
    let cancelled = false;
    getMyCourseProgress(userId)
      .then((progRes) => {
        if (cancelled) return;
        const items = extractCourseProgressItems(progRes);
        const match =
          items.find(
            (item) => item.courseId === course.id || item.slug === course.slug
          ) ?? null;
        setProgress(match);
        setEnrolled(Boolean(match));
      })
      .catch(() => {
        // Progress lookup is non-fatal; enroll is idempotent on start
      });
    return () => {
      cancelled = true;
    };
  }, [course?.id, course?.slug, userId]);

  const handleStartOrEnroll = async () => {
    if (!course || enrolling) return;
    if (!userId) {
      router.push(`/courses/${slug}/learn`);
      return;
    }
    if (enrolled) {
      router.push(`/courses/${slug}/learn`);
      return;
    }
    setEnrolling(true);
    setEnrollError(null);
    try {
      await enrollCourse(course.id, userId);
      setEnrolled(true);
      router.push(`/courses/${slug}/learn`);
    } catch {
      setEnrollError("Could not enroll in this course. Please try again.");
    } finally {
      setEnrolling(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 flex flex-col items-center justify-center space-y-4">
        <p role="alert" className="text-sm font-bold text-[#B91C1C]">{loadError}</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="duo-btn-primary h-10 px-5 text-sm"
          >
            Retry
          </button>
          <Link href="/courses" className="duo-btn-secondary inline-flex items-center h-10 px-5 text-sm">
            Back to courses
          </Link>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 flex flex-col items-center justify-center">
        <h2 className="text-lg font-bold text-[#0F172A]">Course not found</h2>
        <Link
          href="/courses"
          className="mt-4 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
        >
          Back to courses
        </Link>
      </div>
    );
  }

  const sortedLessons = [...(course.lessons || [])].sort(
    (a, b) => a.idx - b.idx
  );
  const totalDuration = sortedLessons.reduce(
    (sum, l) => sum + (l.durationMin ?? 0),
    0
  );
  const categoryLabel = formatCategoryLabel(course.category);
  const levelLabel = formatLevelLabel(course.level);
  const totalLessons = sortedLessons.length || progress?.totalLessons || 0;
  const completedLessonsCount = progress
    ? Math.min(totalLessons, progress.completedLessons)
    : 0;
  const progressPct = progress ? Math.min(100, Math.round(progress.percent)) : 0;
  const isCompleted = Boolean(
    progress &&
      (progressPct >= 100 ||
        (totalLessons > 0 && completedLessonsCount >= totalLessons))
  );
  const completedLessonIds = new Set(
    progress?.completedLessonIds ??
      (isCompleted ? sortedLessons.map((l) => l.id) : [])
  );
  const firstUncompletedLessonId =
    enrolled && !isCompleted
      ? sortedLessons.find((l) => !completedLessonIds.has(l.id))?.id ?? null
      : null;
  const ctaLabel = enrolling
    ? "Enrolling..."
    : isCompleted
      ? "Completed · Review Course"
      : enrolled
        ? "Continue Course"
        : "Enroll & Start Course";

  return (
    <div className="w-full bg-[#F8FAFC]">
      <div className="mx-auto max-w-7xl px-4 pt-8 pb-24 sm:px-6 sm:pb-8 lg:px-8">
        {/* Back link */}
        <div className="mb-6">
          <Link
            href="/courses"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#64748B] transition-colors hover:text-[#2563EB]"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span>Back to courses</span>
          </Link>
        </div>

        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="duo-card mb-6 p-6 sm:p-8"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              {categoryLabel && (
                <span className="mb-3 inline-block rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-xs font-extrabold text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]">
                  {categoryLabel}
                </span>
              )}
              <h1 className="mb-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                {course.title}
              </h1>
              {course.descriptionMd && (
                <div className="prose prose-sm max-w-none leading-relaxed text-[#334155]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {course.descriptionMd.replace(/\\n/g, "\n")}
                  </ReactMarkdown>
                </div>
              )}
              {levelLabel && (
                <span className="mt-4 inline-block rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-0.5 text-xs font-bold text-[#475569]">
                  {levelLabel}
                </span>
              )}
            </div>

            <div className="shrink-0 flex flex-col items-start lg:items-end gap-2">
              <button
                type="button"
                onClick={() => void handleStartOrEnroll()}
                disabled={enrolling}
                className={
                  isCompleted
                    ? "duo-btn-success h-11 px-6 text-sm"
                    : "duo-btn-primary h-11 px-6 text-sm"
                }
              >
                {ctaLabel}
              </button>
              {enrollError && (
                <p role="alert" className="text-xs font-bold text-[#B91C1C]">
                  {enrollError}
                </p>
              )}
            </div>
          </div>

          {progress && (
            <div className="mt-5 border-t-2 border-[#F1F5F9] pt-4">
              <div className="flex items-center justify-between text-xs font-bold tabular-nums mb-1.5">
                <span className="text-[#475569]">
                  Your progress: {completedLessonsCount} / {totalLessons}{" "}
                  {totalLessons === 1 ? "lesson" : "lessons"} completed
                </span>
                <span className="text-[#15803D]">{progressPct}%</span>
              </div>
              <div className="duo-progress-track">
                <div
                  className="duo-progress-shine h-full rounded-full bg-[#58CC02] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </motion.div>

        {/* Stats Row */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="duo-card p-6 text-center">
            <span className="mb-1 block text-2xl sm:text-3xl font-extrabold text-[#2563EB] tabular-nums">
              {sortedLessons.length}
            </span>
            <span className="text-xs font-bold text-[#64748B]">
              {sortedLessons.length === 1 ? "Lesson" : "Lessons"}
            </span>
          </div>
          <div className="duo-card p-6 text-center">
            <span className="mb-1 block text-2xl sm:text-3xl font-extrabold text-[#15803D] tabular-nums">
              {totalDuration > 0 ? `${totalDuration}` : "—"}
            </span>
            <span className="text-xs font-bold text-[#64748B]">
              {totalDuration === 1 ? "Minute estimated" : "Minutes estimated"}
            </span>
          </div>
          <div className="duo-card p-6 text-center">
            <span className="mb-1 block text-2xl sm:text-3xl font-extrabold text-[#7C3AED]">
              {levelLabel || "All levels"}
            </span>
            <span className="text-xs font-bold text-[#64748B]">
              Difficulty
            </span>
          </div>
        </div>

        {/* Lesson List */}
        <div>
          <h2 className="mb-4 text-base font-extrabold text-[#0F172A]">
            Course content
          </h2>

          <div className="space-y-3">
            {sortedLessons.map((lesson, idx) => {
              const lessonDone = completedLessonIds.has(lesson.id);
              const isUpNext = lesson.id === firstUncompletedLessonId;
              return (
                <Link
                  key={lesson.id}
                  href={`/courses/${slug}/learn?lesson=${encodeURIComponent(lesson.id)}`}
                  className="duo-card-sm group flex items-center gap-4 p-5 transition-all hover:border-[#1CB0F6] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6] focus-visible:ring-offset-2"
                >
                  <span
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-extrabold leading-none pt-[1px] tabular-nums ${
                      lessonDone
                        ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#BBF7D0]"
                        : "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]"
                    }`}
                  >
                    {lessonDone ? "✓" : idx + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-[#0F172A] transition-colors group-hover:text-[#1D4ED8]">
                      {lesson.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                      {lesson.durationMin && (
                        <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                          {lesson.durationMin} min
                        </span>
                      )}
                      {lessonDone && (
                        <span className="rounded-full border-2 border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-0.5 text-xs font-extrabold text-[#15803D]">
                          Completed
                        </span>
                      )}
                      {isUpNext && (
                        <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-extrabold text-[#1D4ED8]">
                          Up next
                        </span>
                      )}
                      {lesson.quizExamId && (
                        <span className="rounded-full border-2 border-[#C4B5FD] bg-[#F5F3FF] px-2.5 py-0.5 text-xs font-extrabold text-[#7C3AED]">
                          Quiz
                        </span>
                      )}
                    </div>
                  </div>

                  <svg
                    className="h-5 w-5 shrink-0 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Bottom CTA only for longer curricula */}
        {sortedLessons.length > 3 && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => void handleStartOrEnroll()}
              disabled={enrolling}
              className={
                isCompleted
                  ? "duo-btn-success h-11 px-6 text-sm"
                  : "duo-btn-primary h-11 px-6 text-sm"
              }
            >
              {ctaLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
