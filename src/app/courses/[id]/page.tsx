"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { getCourseBySlug } from "@/services/courses";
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

  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchCourse() {
      if (!slug) return;
      try {
        setLoading(true);
        const res = await getCourseBySlug(slug);
        const data = (res as any)?.data?.data ?? (res as any)?.data;
        const found = Array.isArray(data) ? data[0] : data;
        if (found && typeof found === "object" && "id" in found) {
          setCourse(found as Course);
        }
      } catch (e) {
        console.error("Failed to fetch course:", e);
      } finally {
        setLoading(false);
      }
    }
    fetchCourse();
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 flex items-center justify-center">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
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

  return (
    <div className="w-full bg-[#F8FAFC]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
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

            <div className="shrink-0">
              <button
                type="button"
                onClick={() => router.push(`/courses/${slug}/learn`)}
                className="duo-btn-primary h-11 px-6 text-sm"
              >
                Start Course
              </button>
            </div>
          </div>
        </motion.div>

        {/* Stats Row */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="duo-card p-6 text-center">
            <span className="mb-1 block text-2xl sm:text-3xl font-extrabold text-[#2563EB] tabular-nums">
              {sortedLessons.length}
            </span>
            <span className="text-xs font-bold text-[#64748B]">
              Lessons
            </span>
          </div>
          <div className="duo-card p-6 text-center">
            <span className="mb-1 block text-2xl sm:text-3xl font-extrabold text-[#15803D] tabular-nums">
              {totalDuration > 0 ? `${totalDuration}` : "—"}
            </span>
            <span className="text-xs font-bold text-[#64748B]">
              Minutes estimated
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
            {sortedLessons.map((lesson, idx) => (
              <div
                key={lesson.id}
                className="duo-card-sm flex items-center gap-4 p-5"
              >
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] text-sm font-extrabold leading-none pt-[1px] text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE] tabular-nums">
                  {idx + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold text-[#0F172A]">
                    {lesson.title}
                  </div>
                  <div className="mt-1 flex items-center gap-3">
                    {lesson.durationMin && (
                      <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                        {lesson.durationMin} min
                      </span>
                    )}
                    {lesson.quizExamId && (
                      <span className="rounded-full border-2 border-[#C4B5FD] bg-[#F5F3FF] px-2.5 py-0.5 text-xs font-extrabold text-[#7C3AED]">
                        Quiz
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom CTA */}
        {sortedLessons.length > 0 && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => router.push(`/courses/${slug}/learn`)}
              className="duo-btn-primary h-11 px-6 text-sm"
            >
              Start Course
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
