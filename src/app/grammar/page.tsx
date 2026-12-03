"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { getPublicExams } from "@/services/exams";
import { getCourses } from "@/services/courses";
import { getAttempt, startAttempt } from "@/services/attempts";
import { type AttemptStartData, useAttemptStore } from "@/stores/useAttemptStore";
import {
  CEFR_LEVELS,
  type CefrLevelFilter,
  type GrammarAttemptSummary,
  type GrammarCourseItem,
  type GrammarDrillItem,
  GRAMMAR_EXPLAIN_SEED_KEY,
  GRAMMAR_TOPICS,
  mapAttemptsByExamId,
  normalizeGrammarCourses,
  normalizeGrammarExams,
} from "./_lib/grammarData";

type StudioTab = "drills" | "topics" | "courses";

const TAB_LABELS: { id: StudioTab; label: string }[] = [
  { id: "drills", label: "Practice drills" },
  { id: "topics", label: "Core rules" },
  { id: "courses", label: "Grammar courses" },
];

export default function GrammarStudioPage() {
  const router = useRouter();
  const setAttempt = useAttemptStore((s) => s.setAttempt);

  const [tab, setTab] = useState<StudioTab>("drills");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<CefrLevelFilter>("ALL");

  const [drills, setDrills] = useState<GrammarDrillItem[]>([]);
  const [courses, setCourses] = useState<GrammarCourseItem[]>([]);
  const [attemptsByExam, setAttemptsByExam] = useState<
    Record<
      string,
      { latestCompleted?: GrammarAttemptSummary; inProgress?: GrammarAttemptSummary }
    >
  >({});

  const [loadingDrills, setLoadingDrills] = useState(true);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [startingExamId, setStartingExamId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setLoadingDrills(true);
    setLoadingCourses(true);

    getPublicExams(1, 200, { category: "GRAMMAR" })
      .then((examRes) => {
        if (!cancelled) setDrills(normalizeGrammarExams(examRes));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDrills(false);
      });

    getCourses({ category: "GRAMMAR", status: "Published" })
      .then((courseRes) => {
        if (!cancelled) setCourses(normalizeGrammarCourses(courseRes));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCourses(false);
      });

    getAttempt(1, 50)
      .then((attemptRes) => {
        if (!cancelled) setAttemptsByExam(mapAttemptsByExamId(attemptRes));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredDrills = useMemo(() => {
    return drills.filter((d) => {
      if (level !== "ALL" && d.level.toUpperCase() !== level) return false;
      if (!normalizedQuery) return true;
      return `${d.title} ${d.description} ${d.tags.join(" ")}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [drills, level, normalizedQuery]);

  const filteredTopics = useMemo(() => {
    return GRAMMAR_TOPICS.filter((t) => {
      if (level !== "ALL" && t.level !== level) return false;
      if (!normalizedQuery) return true;
      return `${t.title} ${t.summary} ${t.category} ${t.formula}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [level, normalizedQuery]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (level !== "ALL" && c.level && c.level !== level) return false;
      if (!normalizedQuery) return true;
      return `${c.title} ${c.description}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [courses, level, normalizedQuery]);

  const handleStartDrill = async (drill: GrammarDrillItem) => {
    if (startingExamId) return;
    setActionError(null);

    const existing = attemptsByExam[drill.id]?.inProgress;
    if (existing?.attemptId) {
      router.push(`/grammar/practice/${existing.attemptId}`);
      return;
    }

    try {
      setStartingExamId(drill.id);
      const res = await startAttempt(drill.id);
      const payload = (res as { data?: { data?: Record<string, unknown> } })?.data?.data ??
        (res as { data?: Record<string, unknown> })?.data;
      const attemptId =
        (typeof payload?.attemptId === "string" && payload.attemptId) ||
        (typeof payload?.id === "string" && payload.id) ||
        "";

      if (!attemptId) {
        throw new Error("Could not create a grammar practice session.");
      }

      if (payload?.paper) {
        setAttempt({ ...(payload as unknown as AttemptStartData), attemptId });
      }
      router.push(`/grammar/practice/${attemptId}`);
    } catch (err) {
      console.error("Failed to start grammar drill:", err);
      setActionError("Could not start this grammar drill right now. Please try again.");
    } finally {
      setStartingExamId(null);
    }
  };

  const handlePracticeWithHero = () => {
    const first = filteredDrills[0] ?? drills[0];
    if (first) {
      void handleStartDrill(first);
      return;
    }
    setTab("topics");
  };

  const handleOpenInExplainer = (sampleText: string) => {
    try {
      sessionStorage.setItem(GRAMMAR_EXPLAIN_SEED_KEY, sampleText);
    } catch {
      /* ignore storage errors */
    }
    router.push("/grammar/explainer");
  };

  return (
    <div className="min-h-screen w-full bg-[var(--background)]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Welcome Studio Hero */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="mb-8 rounded-[2rem] border-[3px] border-[var(--border)] bg-gradient-to-b from-[var(--primary-light)] to-white p-6 sm:p-8"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span
                className="inline-flex items-center gap-2 rounded-full border-[2px] border-blue-200 bg-white px-4 py-1.5 text-xs font-bold text-[var(--primary-dark)]"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                <span className="h-2 w-2 rounded-full bg-[var(--primary)]" />
                Grammar Studio
              </span>

              <h1
                className="mt-4 text-3xl font-extrabold text-[var(--foreground)] sm:text-4xl"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                Master English grammar step by step
              </h1>
              <p className="mt-2 text-base text-[var(--text-body)]">
                Focused grammar drills, concise IELTS rule sheets, and instant AI sentence explanations in one bright workspace.
              </p>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handlePracticeWithHero}
                  disabled={!!startingExamId}
                  className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-6 py-3 text-sm font-bold text-white transition-all hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-60"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  {startingExamId
                    ? "Starting session..."
                    : drills.length > 0
                      ? "Start grammar practice"
                      : "Browse core rules"}
                </button>
                <Link
                  href="/grammar/explainer"
                  className="rounded-full border-[2px] border-[var(--border)] bg-white px-6 py-3 text-sm font-bold text-[var(--foreground)] transition-all hover:border-[var(--primary)] hover:text-[var(--primary)] active:scale-[0.98]"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  AI sentence checker
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-4 lg:w-auto">
              <StatTile value={drills.length} label="Drills" />
              <StatTile value={GRAMMAR_TOPICS.length} label="Rule guides" />
              <StatTile value={courses.length} label="Courses" />
            </div>
          </div>
        </motion.section>

        {/* Controls: Tabs + Search + Level Chips */}
        <section className="mb-6 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-4 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Tabs */}
            <div className="flex flex-wrap gap-2">
              {TAB_LABELS.map((item) => {
                const active = tab === item.id;
                const count =
                  item.id === "drills"
                    ? filteredDrills.length
                    : item.id === "topics"
                      ? filteredTopics.length
                      : filteredCourses.length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    aria-pressed={active}
                    className={`rounded-full border-[2px] px-5 py-2.5 text-sm font-bold transition-all active:scale-[0.98] ${
                      active
                        ? "border-[var(--primary-dark)] bg-[var(--primary)] text-white"
                        : "border-[var(--border)] bg-white text-[var(--text-body)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                    }`}
                    style={{ fontFamily: "var(--font-heading)" }}
                  >
                    {item.label}{" "}
                    <span
                      className={`ml-1 text-xs ${active ? "text-blue-100" : "text-[var(--text-muted)]"}`}
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Search */}
            <div className="w-full lg:w-80">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search grammar topics or drills..."
                aria-label="Search grammar topics or drills"
                className="w-full rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-4 py-2.5 text-sm font-semibold text-[var(--foreground)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-white focus:outline-none transition-colors"
                style={{ fontFamily: "var(--font-heading)" }}
              />
            </div>
          </div>

          {/* CEFR Level Filter Chips */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t-[2px] border-[var(--border)] pt-4">
            <span
              className="mr-1 text-xs font-bold text-[var(--text-muted)]"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Level:
            </span>
            {CEFR_LEVELS.map((lvl) => {
              const active = level === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevel(lvl)}
                  aria-pressed={active}
                  className={`rounded-full border-[2px] px-3.5 py-1 text-xs font-bold transition-all active:scale-[0.98] ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary-dark)]"
                      : "border-[var(--border)] bg-white text-[var(--text-muted)] hover:border-[var(--primary)] hover:text-[var(--foreground)]"
                  }`}
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {lvl === "ALL" ? "All" : lvl}
                </button>
              );
            })}
          </div>
        </section>

        {actionError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border-[3px] border-red-200 bg-red-50 px-6 py-4 text-sm font-bold text-[var(--destructive)]"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="rounded-full border-[2px] border-red-200 bg-white px-4 py-1 text-xs font-bold text-[var(--destructive)] hover:border-red-400"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: PRACTICE DRILLS */}
        {tab === "drills" && (
          <section aria-label="Grammar practice drills">
            {loadingDrills ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-56 animate-pulse rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6"
                  >
                    <div className="h-6 w-24 rounded-full bg-slate-200" />
                    <div className="mt-4 h-6 w-3/4 rounded-full bg-slate-200" />
                    <div className="mt-2 h-4 w-full rounded-full bg-slate-100" />
                    <div className="mt-2 h-4 w-2/3 rounded-full bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : filteredDrills.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {filteredDrills.map((drill) => {
                  const status = attemptsByExam[drill.id];
                  const inProgress = status?.inProgress;
                  const completed = status?.latestCompleted;
                  const isStarting = startingExamId === drill.id;

                  return (
                    <article
                      key={drill.id}
                      className="flex flex-col justify-between rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--primary)]"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className="rounded-full border-[2px] border-blue-200 bg-[var(--primary-light)] px-3 py-1 text-xs font-bold text-[var(--primary-dark)]"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {drill.level}
                          </span>

                          {inProgress ? (
                            <span className="rounded-full border-[2px] border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-[var(--primary)]">
                              In progress
                            </span>
                          ) : completed ? (
                            <span className="rounded-full border-[2px] border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                              Completed
                              {typeof completed.correctCount === "number" &&
                              typeof completed.totalQuestions === "number"
                                ? ` · ${completed.correctCount}/${completed.totalQuestions}`
                                : ""}
                            </span>
                          ) : null}
                        </div>

                        <h2
                          className="mt-4 text-xl font-bold text-[var(--foreground)]"
                          style={{ fontFamily: "var(--font-heading)" }}
                        >
                          {drill.title}
                        </h2>
                        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--text-body)]">
                          {drill.description}
                        </p>

                        <div className="mt-4 flex flex-wrap gap-2">
                          {drill.totalQuestions && (
                            <span
                              className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-3 py-1 text-xs font-bold text-[var(--text-muted)]"
                              style={{ fontFamily: "var(--font-mono)" }}
                            >
                              {drill.totalQuestions} questions
                            </span>
                          )}
                          {drill.durationMin && (
                            <span
                              className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-3 py-1 text-xs font-bold text-[var(--text-muted)]"
                              style={{ fontFamily: "var(--font-mono)" }}
                            >
                              {drill.durationMin} min
                            </span>
                          )}
                          {drill.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border-[2px] border-[var(--border)] bg-white px-3 py-1 text-xs font-semibold text-[var(--text-muted)]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center gap-2 border-t-[2px] border-[var(--border)] pt-4">
                        <button
                          type="button"
                          onClick={() => void handleStartDrill(drill)}
                          disabled={!!startingExamId}
                          className="flex-1 rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white transition-all hover:bg-[var(--primary-hover)] active:scale-[0.98] disabled:opacity-60"
                          style={{ fontFamily: "var(--font-heading)" }}
                        >
                          {isStarting
                            ? "Starting..."
                            : inProgress
                              ? "Resume drill"
                              : completed
                                ? "Practice again"
                                : "Start drill"}
                        </button>
                        {completed && (
                          <Link
                            href={`/grammar/practice/${completed.attemptId}`}
                            className="rounded-full border-[2px] border-[var(--border)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--text-body)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
                            style={{ fontFamily: "var(--font-heading)" }}
                          >
                            Review
                          </Link>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-8 text-center">
                <p
                  className="text-lg font-bold text-[var(--foreground)]"
                  style={{ fontFamily: "var(--font-heading)" }}
                >
                  {drills.length === 0
                    ? "No published grammar drills available yet"
                    : "No grammar drills match your current filters"}
                </p>
                <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
                  Explore core grammar rule guides or test your own sentences with the AI sentence checker while new drills are added.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  {(query || level !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setLevel("ALL");
                      }}
                      className="rounded-full border-[2px] border-[var(--border)] bg-white px-5 py-2.5 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
                    >
                      Clear filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTab("topics")}
                    className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2.5 text-sm font-bold text-white hover:bg-[var(--primary-hover)]"
                  >
                    Browse core rules
                  </button>
                  <Link
                    href="/grammar/explainer"
                    className="rounded-full border-[2px] border-[var(--border)] bg-white px-5 py-2.5 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
                  >
                    Open AI sentence checker
                  </Link>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: CORE GRAMMAR RULES */}
        {tab === "topics" && (
          <section aria-label="Core grammar rules">
            {filteredTopics.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {filteredTopics.map((topic) => (
                  <article
                    key={topic.id}
                    className="flex flex-col justify-between rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="rounded-full border-[2px] border-blue-200 bg-[var(--primary-light)] px-3 py-1 text-xs font-bold text-[var(--primary-dark)]"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {topic.level}
                        </span>
                        <span className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-3 py-1 text-xs font-bold text-[var(--text-body)]">
                          {topic.category}
                        </span>
                      </div>

                      <h2
                        className="mt-4 text-xl font-bold text-[var(--foreground)]"
                        style={{ fontFamily: "var(--font-heading)" }}
                      >
                        {topic.title}
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--text-body)]">
                        {topic.summary}
                      </p>

                      <div
                        className="mt-4 rounded-2xl border-[2px] border-[var(--border)] bg-[var(--background)] p-3.5 text-xs font-semibold text-[var(--foreground)] sm:text-sm"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {topic.formula}
                      </div>

                      <div className="mt-4 space-y-2.5">
                        <div className="rounded-2xl border-[2px] border-red-200 bg-red-50/70 px-4 py-3 text-sm text-[var(--destructive)]">
                          <span className="font-bold">Avoid: </span>
                          {topic.wrongExample}
                        </div>
                        <div className="rounded-2xl border-[2px] border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-800">
                          <span className="font-bold">Natural: </span>
                          {topic.rightExample}
                        </div>
                      </div>

                      <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
                        <span className="font-bold text-[var(--foreground)]">IELTS focus: </span>
                        {topic.whyItMatters}
                      </p>
                    </div>

                    <div className="mt-5 flex justify-end border-t-[2px] border-[var(--border)] pt-4">
                      <button
                        type="button"
                        onClick={() => handleOpenInExplainer(topic.sampleCheckText)}
                        className="rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2 text-xs font-bold text-white transition-all hover:bg-[var(--primary-hover)] active:scale-[0.98] sm:text-sm"
                        style={{ fontFamily: "var(--font-heading)" }}
                      >
                        Check similar sentences with AI
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-8 text-center">
                <p className="font-bold text-[var(--foreground)]">
                  No rule guides match your filters.
                </p>
              </div>
            )}
          </section>
        )}

        {/* TAB 3: GRAMMAR COURSES */}
        {tab === "courses" && (
          <section aria-label="Grammar courses">
            {loadingCourses ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-52 animate-pulse rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6"
                  >
                    <div className="h-6 w-24 rounded-full bg-slate-200" />
                    <div className="mt-4 h-6 w-3/4 rounded-full bg-slate-200" />
                    <div className="mt-2 h-4 w-full rounded-full bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : filteredCourses.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {filteredCourses.map((course) => (
                  <article
                    key={course.id}
                    className="flex flex-col justify-between rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--primary)]"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {course.level && (
                          <span
                            className="rounded-full border-[2px] border-blue-200 bg-[var(--primary-light)] px-3 py-1 text-xs font-bold text-[var(--primary-dark)]"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {course.level}
                          </span>
                        )}
                        <span
                          className="rounded-full border-[2px] border-[var(--border)] bg-[var(--background)] px-3 py-1 text-xs font-bold text-[var(--text-muted)]"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {course.lessonCount} lessons
                        </span>
                      </div>

                      <h2
                        className="mt-4 text-xl font-bold text-[var(--foreground)]"
                        style={{ fontFamily: "var(--font-heading)" }}
                      >
                        {course.title}
                      </h2>
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--text-body)]">
                        {course.description}
                      </p>
                    </div>

                    <div className="mt-6 border-t-[2px] border-[var(--border)] pt-4">
                      <Link
                        href={`/courses/${course.slug}`}
                        className="block w-full rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-5 py-2.5 text-center text-sm font-bold text-white transition-all hover:bg-[var(--primary-hover)] active:scale-[0.98]"
                        style={{ fontFamily: "var(--font-heading)" }}
                      >
                        Open course
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-8 text-center">
                <p className="text-lg font-bold text-[var(--foreground)]">
                  No published grammar courses available right now.
                </p>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Switch to Practice drills or Core rules to study interactively.
                </p>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function StatTile({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-[1.5rem] border-[2px] border-[var(--border)] bg-white px-4 py-3 text-center">
      <div
        className="text-2xl font-extrabold text-[var(--primary)]"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {value}
      </div>
      <div className="text-xs font-bold text-[var(--text-muted)]">{label}</div>
    </div>
  );
}
