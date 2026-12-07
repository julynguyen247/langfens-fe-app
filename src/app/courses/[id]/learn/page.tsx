"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  completeLesson,
  enrollCourse,
  extractCourseProgressItems,
  getCourseBySlug,
  getLessonById,
  getLessonsBySlug,
  getMyCourseProgress,
} from "@/services/courses";
import { useUserStore } from "@/stores/userStore";

type Lesson = {
  id: string;
  idx: number;
  title: string;
  durationMin?: number | null;
  quizExamId?: string | null;
  contentMd?: string | null;
};

type Course = {
  id: string;
  slug: string;
  title: string;
  descriptionMd?: string | null;
  category?: string | null;
  level?: string | null;
  lessons?: Lesson[];
};

function inferCourseSkill(
  course: Course | null
): "reading" | "listening" | "writing" | "speaking" {
  const haystack = `${course?.category ?? ""} ${course?.slug ?? ""} ${course?.title ?? ""}`.toLowerCase();
  if (haystack.includes("listening")) return "listening";
  if (haystack.includes("writing")) return "writing";
  if (haystack.includes("speaking")) return "speaking";
  return "reading";
}

function readCompletedFromStorage(slug: string): string[] {
  try {
    const raw = localStorage.getItem(`course-completed:${slug}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeCompletedToStorage(slug: string, ids: string[]) {
  try {
    localStorage.setItem(`course-completed:${slug}`, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function readNoteFromStorage(slug: string, lessonId: string): string {
  try {
    return localStorage.getItem(`course-note:${slug}:${lessonId}`) || "";
  } catch {
    return "";
  }
}

function writeNoteToStorage(slug: string, lessonId: string, value: string) {
  try {
    localStorage.setItem(`course-note:${slug}:${lessonId}`, value);
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

function CheckIcon() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function BackArrowIcon() {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function CourseBookIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

export default function CourseLearnPage() {
  const params = useParams();
  const slug = typeof params?.id === "string" ? params.id : "";
  const userId = useUserStore((s) => s.user?.id);

  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [contentByLessonId, setContentByLessonId] = useState<Record<string, string>>({});
  const [loadingContent, setLoadingContent] = useState(false);

  const [completed, setCompleted] = useState<string[]>([]);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [completionNotice, setCompletionNotice] = useState("");
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [enrolled, setEnrolled] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showList, setShowList] = useState(true);
  const [mobileCurriculumOpen, setMobileCurriculumOpen] = useState(false);
  const [note, setNote] = useState("");
  const lessonsRef = useRef<Lesson[]>([]);
  lessonsRef.current = lessons;
  const userSelectedRef = useRef(false);
  const appliedExplicitLessonRef = useRef(false);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      setLoadError(true);
      return;
    }

    let cancelled = false;

    async function hydrateCourse() {
      setLoading(true);
      setLoadError(false);
      userSelectedRef.current = false;
      appliedExplicitLessonRef.current = false;
      setMobileCurriculumOpen(false);
      setCurrentIdx(0);
      setContentByLessonId({});
      setEnrolled(false);

      try {
        const courseRes = await getCourseBySlug(slug);
        if (cancelled) return;
        const rawCourse = (courseRes as { data?: { data?: Course | Course[] } })?.data?.data;
        const resolvedCourse = Array.isArray(rawCourse) ? rawCourse[0] ?? null : rawCourse ?? null;

        let resolvedLessons: Lesson[] = Array.isArray(resolvedCourse?.lessons)
          ? resolvedCourse.lessons
          : [];

        if (resolvedLessons.length === 0) {
          try {
            const lessonsRes = await getLessonsBySlug(slug);
            if (cancelled) return;
            const rawLessons = (lessonsRes as { data?: { data?: Lesson[] } })?.data?.data;
            if (Array.isArray(rawLessons)) {
              resolvedLessons = rawLessons;
            }
          } catch {
            // Fall through to empty-lessons handling below.
          }
        }

        const sorted = [...resolvedLessons].sort((a, b) => a.idx - b.idx);
        const inlineContent: Record<string, string> = {};
        for (const lesson of sorted) {
          if (typeof lesson.contentMd === "string" && lesson.contentMd.trim()) {
            inlineContent[lesson.id] = lesson.contentMd;
          }
        }

        setCourse(resolvedCourse);
        setLessons(sorted);
        setContentByLessonId(inlineContent);
        setCompleted(readCompletedFromStorage(slug));
      } catch {
        if (!cancelled) {
          setCourse(null);
          setLessons([]);
          setLoadError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void hydrateCourse();
    return () => {
      cancelled = true;
    };
  }, [slug, reloadNonce]);

  // Hydrate enrollment & completed lessons from backend /progress once per (course, user);
  // enroll only if not already present in backend progress.
  useEffect(() => {
    if (!course?.id || !userId) return;

    let cancelled = false;
    const courseId = course.id;
    const courseSlug = course.slug;

    async function syncProgress() {
      try {
        const progRes = await getMyCourseProgress(userId!);
        if (cancelled) return;
        const items = extractCourseProgressItems(progRes);
        const match = items.find(
          (item) => item.courseId === courseId || item.slug === courseSlug
        );

        if (match) {
          setEnrolled(true);
          const allLessons = lessonsRef.current;
          const backendIds = Array.isArray(match.completedLessonIds)
            ? match.completedLessonIds
            : match.percent >= 100 ||
                (allLessons.length > 0 &&
                  match.completedLessons >= allLessons.length)
              ? allLessons.map((l) => l.id)
              : [];

          if (backendIds.length > 0) {
            setCompleted((prev) => {
              const merged = Array.from(new Set([...prev, ...backendIds]));
              if (slug) writeCompletedToStorage(slug, merged);
              return merged;
            });
          }
          return;
        }
      } catch {
        // Fall through to idempotent enroll if progress lookup failed
      }

      if (cancelled) return;
      try {
        await enrollCourse(courseId, userId!);
        if (!cancelled) setEnrolled(true);
      } catch {
        // User can still read lessons and retry enrolling on completion
      }
    }

    void syncProgress();
    return () => {
      cancelled = true;
    };
  }, [course?.id, course?.slug, slug, userId]);

  // Honor ?lesson=<id> query param (without useSearchParams) or auto-resume at first uncompleted lesson
  useEffect(() => {
    if (lessons.length === 0) return;

    if (!appliedExplicitLessonRef.current && typeof window !== "undefined") {
      const lessonParam = new URLSearchParams(window.location.search).get("lesson");
      appliedExplicitLessonRef.current = true;
      if (lessonParam) {
        const matchedIdx = lessons.findIndex((lesson) => lesson.id === lessonParam);
        if (matchedIdx >= 0) {
          userSelectedRef.current = true;
          setCurrentIdx(matchedIdx);
          return;
        }
      }
    }

    if (userSelectedRef.current) return;

    const completedLookup = new Set(completed);
    const firstUncompletedIdx = lessons.findIndex(
      (lesson) => !completedLookup.has(lesson.id)
    );
    setCurrentIdx(firstUncompletedIdx >= 0 ? firstUncompletedIdx : 0);
  }, [lessons, completed, slug]);

  const selectLesson = (idx: number) => {
    userSelectedRef.current = true;
    setCurrentIdx(idx);
    setMobileCurriculumOpen(false);
  };

  const current = lessons[currentIdx] ?? null;
  const currentId = current?.id ?? null;

  useEffect(() => {
    if (!currentId) {
      setLoadingContent(false);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(contentByLessonId, currentId)) {
      setLoadingContent(false);
      return;
    }

    let cancelled = false;
    setLoadingContent(true);

    getLessonById(currentId)
      .then((res) => {
        if (cancelled) return;
        const detail = (res as { data?: { data?: Lesson } })?.data?.data;
        const markdown = typeof detail?.contentMd === "string" ? detail.contentMd : "";
        setContentByLessonId((prev) => ({ ...prev, [currentId]: markdown }));
      })
      .catch(() => {
        if (!cancelled) {
          setContentByLessonId((prev) => ({ ...prev, [currentId]: "" }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingContent(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentId, contentByLessonId]);

  useEffect(() => {
    if (!slug || !currentId) {
      setNote("");
      return;
    }
    setNote(readNoteFromStorage(slug, currentId));
    setCompletionNotice("");
  }, [slug, currentId]);

  const completedSet = useMemo(() => new Set(completed), [completed]);
  const completedCount = useMemo(
    () => lessons.filter((lesson) => completedSet.has(lesson.id)).length,
    [lessons, completedSet]
  );
  const progress = lessons.length
    ? Math.round((completedCount / lessons.length) * 100)
    : 0;
  const courseSkill = useMemo(() => inferCourseSkill(course), [course]);

  const handleEnroll = async () => {
    if (!course?.id || !userId || enrolling) return;
    setEnrolling(true);
    setCompletionError(null);
    try {
      await enrollCourse(course.id, userId);
      setEnrolled(true);
      setCompletionNotice("Enrolled in course.");
    } catch {
      setCompletionError("Could not enroll in this course. Please try again.");
    } finally {
      setEnrolling(false);
    }
  };

  const handleMarkComplete = async () => {
    if (!current || completedSet.has(current.id) || markingComplete) return;
    setMarkingComplete(true);
    setCompletionNotice("");
    setCompletionError(null);

    try {
      if (userId) {
        if (course?.id && !enrolled) {
          await enrollCourse(course.id, userId);
          setEnrolled(true);
        }
        await completeLesson(userId, current.id);
      } else {
        setCompletionNotice("Saved locally on this device.");
      }

      userSelectedRef.current = true;
      setCompleted((prev) => {
        if (prev.includes(current.id)) return prev;
        const next = [...prev, current.id];
        if (slug) writeCompletedToStorage(slug, next);
        return next;
      });
    } catch {
      setCompletionError("Could not save lesson progress to the server. Please retry.");
    } finally {
      setMarkingComplete(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
          <div className="duo-card p-5 sm:p-6 animate-pulse">
            <div className="h-4 w-32 rounded-[8px] bg-slate-200" />
            <div className="mt-3 h-7 w-72 rounded-[8px] bg-slate-200" />
            <div className="mt-4 h-3 w-full max-w-md rounded-full bg-slate-100" />
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="duo-card p-6 sm:p-8 animate-pulse space-y-4">
              <div className="h-6 w-2/3 rounded-[8px] bg-slate-200" />
              <div className="h-4 w-full rounded-[8px] bg-slate-100" />
              <div className="h-4 w-5/6 rounded-[8px] bg-slate-100" />
              <div className="h-4 w-4/5 rounded-[8px] bg-slate-100" />
              <div className="h-32 w-full rounded-[14px] bg-slate-100" />
            </div>
            <div className="duo-card p-5 animate-pulse space-y-3">
              <div className="h-5 w-40 rounded-[8px] bg-slate-200" />
              <div className="h-12 w-full rounded-[12px] bg-slate-100" />
              <div className="h-12 w-full rounded-[12px] bg-slate-100" />
              <div className="h-12 w-full rounded-[12px] bg-slate-100" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !course || lessons.length === 0 || !current) {
    return (
      <div className="w-full bg-[#F8FAFC]">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="duo-card">
            <EmptyState
              title={
                loadError || !course
                  ? "Course unavailable"
                  : "No lessons published yet"
              }
              subtitle={
                loadError || !course
                  ? "We could not load this course right now. Retry or return to the course catalog."
                  : "Lessons for this course have not been published yet. Check back soon or explore other courses."
              }
              ctaText={course ? "Back to Course Overview" : "Browse All Courses"}
              ctaHref={course ? `/courses/${slug}` : "/courses"}
              icon={<CourseBookIcon />}
            />
            {loadError && (
              <div className="pb-6 text-center">
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="duo-btn-secondary h-10 px-5 text-sm"
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currentDone = completedSet.has(current.id);
  const currentMarkdown = (contentByLessonId[current.id] ?? current.contentMd ?? "")
    .replace(/\\n/g, "\n")
    .trim();

  return (
    <div className="w-full bg-[#F8FAFC]">
      <div className="mx-auto max-w-7xl px-4 pt-8 pb-24 sm:px-6 sm:pb-8 lg:px-8 space-y-6">
        {/* Top Course Bar */}
        <header className="duo-card p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <Link
                href={`/courses/${slug}`}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2563EB] transition-colors hover:text-[#1D4ED8]"
              >
                <BackArrowIcon />
                <span>Back to course</span>
              </Link>
              <h1 className="mt-2 truncate text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]">
                {course.title}
              </h1>
            </div>

            <div className="w-full lg:w-72 shrink-0 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                <span className="text-[#475569]">
                  {completedCount} / {lessons.length}{" "}
                  {lessons.length === 1 ? "lesson" : "lessons"} completed
                </span>
                <span className="text-[#15803D]">{progress}%</span>
              </div>
              <div className="duo-progress-track">
                <div
                  className="duo-progress-shine h-full rounded-full bg-[#58CC02] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        </header>

        {/* Mobile Collapsible Curriculum Toggle */}
        <div className="lg:hidden duo-card overflow-hidden">
          <button
            type="button"
            onClick={() => setMobileCurriculumOpen((v) => !v)}
            aria-expanded={mobileCurriculumOpen}
            className="flex w-full items-center justify-between gap-3 bg-[#F8FAFC] px-4 py-3.5 text-left text-sm font-extrabold text-[#0F172A] transition-colors hover:bg-[#EFF6FF]"
          >
            <span className="truncate tabular-nums">
              Lesson {currentIdx + 1} of {lessons.length} · Switch lesson
            </span>
            <svg
              className={`h-4 w-4 shrink-0 text-[#475569] transition-transform ${
                mobileCurriculumOpen ? "rotate-180" : ""
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {mobileCurriculumOpen && (
            <ul className="divide-y divide-[#E2E8F0] border-t-2 border-[#E2E8F0] max-h-80 overflow-y-auto">
              {lessons.map((lesson, idx) => {
                const active = idx === currentIdx;
                const done = completedSet.has(lesson.id);
                return (
                  <li key={lesson.id}>
                    <button
                      type="button"
                      onClick={() => selectLesson(idx)}
                      aria-current={active ? "step" : undefined}
                      className={`w-full p-3.5 text-left text-sm transition-colors ${
                        active ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold leading-none pt-[1px] tabular-nums ${
                            done
                              ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D]"
                              : active
                                ? "border-[#1D4ED8] bg-[#2563EB] text-white"
                                : "border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]"
                          }`}
                        >
                          {done ? <CheckIcon /> : lesson.idx}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block font-bold leading-snug ${
                              active ? "text-[#1D4ED8]" : "text-[#0F172A]"
                            }`}
                          >
                            {lesson.title}
                          </span>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#64748B] tabular-nums">
                            {typeof lesson.durationMin === "number" &&
                              lesson.durationMin > 0 && (
                                <span>{lesson.durationMin} min</span>
                              )}
                            {lesson.quizExamId && (
                              <span className="rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2 py-0.5 text-[10.5px] font-extrabold text-[#7C3AED]">
                                Quiz
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          {/* Main Lesson Reader */}
          <section className="min-w-0">
            <div className="duo-card overflow-hidden">
              {/* Lesson Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-6 py-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-xs font-extrabold tabular-nums text-[#1D4ED8]">
                      Lesson {current.idx}
                    </span>
                    {typeof current.durationMin === "number" && current.durationMin > 0 && (
                      <span className="rounded-full border-2 border-[#E2E8F0] bg-white px-3 py-0.5 text-xs font-bold tabular-nums text-[#475569]">
                        {current.durationMin} min
                      </span>
                    )}
                    {currentDone && (
                      <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#86EFAC] bg-[#F0FDF4] px-3 py-0.5 text-xs font-extrabold text-[#15803D]">
                        <CheckIcon />
                        Completed
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]">
                    Lesson {current.idx}: {current.title}
                  </h2>
                </div>
              </div>

              {/* Lesson Body */}
              <div className="space-y-6 p-6 sm:p-8">
                {loadingContent ? (
                  <div className="space-y-3 animate-pulse py-2">
                    <div className="h-4 w-full rounded-[8px] bg-slate-200" />
                    <div className="h-4 w-11/12 rounded-[8px] bg-slate-100" />
                    <div className="h-4 w-4/5 rounded-[8px] bg-slate-100" />
                    <div className="h-4 w-3/4 rounded-[8px] bg-slate-100" />
                  </div>
                ) : currentMarkdown ? (
                  <div className="prose prose-slate max-w-none leading-relaxed text-[#334155] prose-headings:font-extrabold prose-headings:text-[#0F172A] prose-strong:text-[#0F172A] [&_ul.contains-task-list]:list-none [&_ul.contains-task-list]:pl-0 [&_li.task-list-item]:flex [&_li.task-list-item]:items-start [&_li.task-list-item]:gap-2 [&_li.task-list-item>input]:mt-1.5 [&_li.task-list-item>input]:shrink-0">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {currentMarkdown}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <div className="duo-card-sm bg-[#F8FAFC] p-5 text-sm font-medium text-[#475569]">
                    Lesson reading notes are not available for this lesson yet.
                    {current.quizExamId
                      ? " You can jump straight into the practice quiz below."
                      : " Use the notes area below to record your key takeaways."}
                  </div>
                )}

                {/* Action Row: Practice Quiz + Mark Complete */}
                <div className="flex flex-wrap items-center gap-3 border-t-2 border-[#E2E8F0] pt-5">
                  <button
                    type="button"
                    onClick={() => void handleMarkComplete()}
                    disabled={currentDone || markingComplete}
                    className={
                      currentDone
                        ? "inline-flex h-11 items-center gap-2 rounded-[14px] border-2 border-[#58CC02] bg-[#F0FDF4] px-5 text-sm font-extrabold text-[#15803D] shadow-[0_3px_0_#86EFAC] cursor-default"
                        : "duo-btn-success inline-flex h-11 items-center gap-2 px-5 text-sm"
                    }
                  >
                    {currentDone && <CheckIcon />}
                    <span>
                      {currentDone
                        ? "Lesson Completed"
                        : markingComplete
                          ? "Saving..."
                          : "Mark Lesson Complete"}
                    </span>
                  </button>

                  {current.quizExamId && (
                    <Link
                      href={`/do-test/${courseSkill}/start/${current.quizExamId}`}
                      className="duo-btn-primary inline-flex h-11 items-center justify-center px-5 text-sm"
                    >
                      Practice Quiz
                    </Link>
                  )}

                  {userId && !enrolled && course?.id && (
                    <button
                      type="button"
                      onClick={() => void handleEnroll()}
                      disabled={enrolling}
                      className="duo-btn-secondary inline-flex h-11 items-center justify-center px-4 text-sm"
                    >
                      {enrolling ? "Enrolling..." : "Enroll in Course"}
                    </button>
                  )}

                  {completionNotice && (
                    <span className="text-xs font-semibold text-[#64748B]">
                      {completionNotice}
                    </span>
                  )}

                  {completionError && (
                    <span role="alert" className="text-xs font-bold text-[#B91C1C]">
                      {completionError}
                    </span>
                  )}
                </div>

                {/* Personal Lesson Notes */}
                <div className="duo-card-sm bg-[#F8FAFC] p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="lesson-notes-input"
                      className="text-sm font-extrabold text-[#0F172A]"
                    >
                      Lesson Notes
                    </label>
                    <span className="text-xs font-semibold text-[#64748B]">
                      Saved on this device
                    </span>
                  </div>
                  <textarea
                    id="lesson-notes-input"
                    value={note}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      setNote(nextValue);
                      writeNoteToStorage(slug, current.id, nextValue);
                    }}
                    placeholder="Write down key rules, examples, or vocabulary from this lesson..."
                    className="duo-input mt-3 w-full resize-y px-4 py-3 text-sm font-normal text-[#0F172A] placeholder:text-[#64748B]"
                    rows={4}
                  />
                </div>

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between border-t-2 border-[#E2E8F0] pt-5">
                  <button
                    type="button"
                    onClick={() => selectLesson(Math.max(0, currentIdx - 1))}
                    disabled={currentIdx === 0}
                    className="duo-btn-secondary h-10 px-4 text-[13.5px] disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
                  >
                    Previous Lesson
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      selectLesson(Math.min(lessons.length - 1, currentIdx + 1))
                    }
                    disabled={currentIdx === lessons.length - 1}
                    className="duo-btn-primary h-10 px-4 text-[13.5px] disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
                  >
                    Next Lesson
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Right Sidebar: Lesson Curriculum */}
          <aside className="hidden lg:block min-w-0">
            <div className="duo-card sticky top-24 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowList((v) => !v)}
                aria-expanded={showList}
                className="flex w-full items-center justify-between bg-[#F8FAFC] p-5 text-base font-extrabold text-[#0F172A] transition-colors hover:bg-[#EFF6FF]"
              >
                <span>Lesson Curriculum</span>
                <span className="text-xs font-bold text-[#64748B]">
                  {showList ? "Hide" : "Show"}
                </span>
              </button>

              {showList && (
                <ul className="divide-y divide-[#E2E8F0] border-t-2 border-[#E2E8F0]">
                  {lessons.map((lesson, idx) => {
                    const active = idx === currentIdx;
                    const done = completedSet.has(lesson.id);
                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => selectLesson(idx)}
                          aria-current={active ? "step" : undefined}
                          className={`w-full p-4 text-left text-sm transition-colors ${
                            active ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span
                              className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold leading-none pt-[1px] tabular-nums ${
                                done
                                  ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D]"
                                  : active
                                    ? "border-[#1D4ED8] bg-[#2563EB] text-white"
                                    : "border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]"
                              }`}
                            >
                              {done ? <CheckIcon /> : lesson.idx}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span
                                className={`block font-bold leading-snug ${
                                  active ? "text-[#1D4ED8]" : "text-[#0F172A]"
                                }`}
                              >
                                {lesson.title}
                              </span>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#64748B] tabular-nums">
                                {typeof lesson.durationMin === "number" &&
                                  lesson.durationMin > 0 && (
                                    <span>{lesson.durationMin} min</span>
                                  )}
                                {lesson.quizExamId && (
                                  <span className="rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2 py-0.5 text-[10.5px] font-extrabold text-[#7C3AED]">
                                    Quiz
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
