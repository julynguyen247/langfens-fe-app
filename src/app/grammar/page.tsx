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
  GRAMMAR_CATEGORIES,
  GRAMMAR_EXPLAIN_SEED_KEY,
  GRAMMAR_TOPICS,
  type GrammarAttemptSummary,
  type GrammarCourseItem,
  type GrammarDrillItem,
  type GrammarTopicGuide,
  computeGrammarProgress,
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

const CEFR_RANK: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
};

const CEFR_LABELS: Record<Exclude<CefrLevelFilter, "ALL">, string> = {
  A1: "Beginner",
  A2: "Elementary",
  B1: "Intermediate",
  B2: "Upper-Intermediate",
  C1: "Advanced",
  C2: "Proficient",
};

export default function GrammarStudioPage() {
  const router = useRouter();
  const setAttempt = useAttemptStore((s) => s.setAttempt);

  const [tab, setTab] = useState<StudioTab>("drills");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<CefrLevelFilter>("ALL");
  const [topicCategory, setTopicCategory] = useState<string>("ALL");
  const [quickSentence, setQuickSentence] = useState("");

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
  const [drillsError, setDrillsError] = useState<string | null>(null);
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [startingExamId, setStartingExamId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setLoadingDrills(true);
    setLoadingCourses(true);
    setDrillsError(null);
    setCoursesError(null);

    getPublicExams(1, 200, { category: "GRAMMAR" })
      .then((examRes) => {
        if (!cancelled) {
          const list = normalizeGrammarExams(examRes);
          setDrills(list);
          if (list.length === 0) setTab("topics");
        }
      })
      .catch(() => {
        if (!cancelled) setDrillsError("Could not load grammar drills. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoadingDrills(false);
      });

    getCourses({ category: "GRAMMAR", status: "PUBLISHED" })
      .then((courseRes) => {
        if (!cancelled) setCourses(normalizeGrammarCourses(courseRes));
      })
      .catch(() => {
        if (!cancelled) setCoursesError("Could not load grammar courses. Please try again.");
      })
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
  }, [reloadNonce]);

  const progress = useMemo(
    () => computeGrammarProgress(drills, attemptsByExam),
    [drills, attemptsByExam]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const sortedDrills = useMemo(() => {
    return drills
      .map((drill, idx) => ({
        drill,
        idx,
        rank: drill.level ? (CEFR_RANK[drill.level.toUpperCase()] ?? 99) : 99,
      }))
      .sort((a, b) => a.rank - b.rank || a.idx - b.idx)
      .map((entry) => entry.drill);
  }, [drills]);

  const filteredDrills = useMemo(() => {
    return sortedDrills.filter((d) => {
      if (level !== "ALL" && d.level?.toUpperCase() !== level) return false;
      if (!normalizedQuery) return true;
      return `${d.title} ${d.description} ${d.tags.join(" ")}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [sortedDrills, level, normalizedQuery]);

  const filteredTopics = useMemo(() => {
    return GRAMMAR_TOPICS.filter((t) => {
      if (level !== "ALL" && t.level !== level) return false;
      if (topicCategory !== "ALL" && t.category !== topicCategory) return false;
      if (!normalizedQuery) return true;
      return `${t.title} ${t.summary} ${t.category} ${t.formula}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [level, topicCategory, normalizedQuery]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (level !== "ALL" && c.level && c.level !== level) return false;
      if (!normalizedQuery) return true;
      return `${c.title} ${c.description}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [courses, level, normalizedQuery]);

  const recommendedDrill = useMemo(() => {
    const pool = filteredDrills.length > 0 ? filteredDrills : sortedDrills;
    return pool.find((d) => !attemptsByExam[d.id]?.latestCompleted) ?? pool[0] ?? null;
  }, [filteredDrills, sortedDrills, attemptsByExam]);

  const levelCounts = useMemo(() => {
    const counts: Record<CefrLevelFilter, number> = {
      ALL: 0,
      A1: 0,
      A2: 0,
      B1: 0,
      B2: 0,
      C1: 0,
      C2: 0,
    };

    if (tab === "drills") {
      const matchingQuery = sortedDrills.filter((d) => {
        if (!normalizedQuery) return true;
        return `${d.title} ${d.description} ${d.tags.join(" ")}`
          .toLowerCase()
          .includes(normalizedQuery);
      });
      counts.ALL = matchingQuery.length;
      for (const d of matchingQuery) {
        const key = d.level?.toUpperCase() as Exclude<CefrLevelFilter, "ALL"> | undefined;
        if (key && key in counts) counts[key] += 1;
      }
      return counts;
    }

    if (tab === "topics") {
      const matchingFilters = GRAMMAR_TOPICS.filter((t) => {
        if (topicCategory !== "ALL" && t.category !== topicCategory) return false;
        if (!normalizedQuery) return true;
        return `${t.title} ${t.summary} ${t.category} ${t.formula}`
          .toLowerCase()
          .includes(normalizedQuery);
      });
      counts.ALL = matchingFilters.length;
      for (const t of matchingFilters) {
        counts[t.level] += 1;
      }
      return counts;
    }

    const matchingCourses = courses.filter((c) => {
      if (!normalizedQuery) return true;
      return `${c.title} ${c.description}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
    counts.ALL = matchingCourses.length;
    for (const c of matchingCourses) {
      if (!c.level) {
        for (const lvl of CEFR_LEVELS) {
          if (lvl !== "ALL") counts[lvl] += 1;
        }
      } else {
        const key = c.level.toUpperCase() as Exclude<CefrLevelFilter, "ALL">;
        if (key in counts) counts[key] += 1;
      }
    }
    return counts;
  }, [tab, sortedDrills, courses, topicCategory, normalizedQuery]);

  const switchTabSafely = (targetTab: StudioTab) => {
    const destinationCount =
      targetTab === "drills"
        ? filteredDrills.length
        : targetTab === "topics"
          ? filteredTopics.length
          : filteredCourses.length;
    if (destinationCount === 0) {
      setLevel("ALL");
      setQuery("");
      setTopicCategory("ALL");
    }
    setTab(targetTab);
  };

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
      const payload =
        (res as { data?: { data?: Record<string, unknown> } })?.data?.data ??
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
    if (progress.resumeDrill) {
      router.push(`/grammar/practice/${progress.resumeDrill.attemptId}`);
      return;
    }
    if (recommendedDrill) {
      void handleStartDrill(recommendedDrill);
      return;
    }
    switchTabSafely("topics");
  };

  const handleOpenInExplainer = (sampleText: string) => {
    try {
      sessionStorage.setItem(GRAMMAR_EXPLAIN_SEED_KEY, sampleText);
    } catch {
      /* ignore storage errors */
    }
    router.push("/grammar/explainer");
  };

  const handleQuickCheckSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickSentence.trim();
    if (!trimmed) {
      router.push("/grammar/explainer");
      return;
    }
    handleOpenInExplainer(trimmed);
  };

  return (
    <div className="academic-ui w-full">
      <div className="mx-auto max-w-7xl px-4 pt-5 pb-24 sm:px-6 sm:pt-6 lg:px-8">
        {/* Duolingo 3D Grammar Studio Hero */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="duo-card mb-4 bg-gradient-to-b from-[#EFF6FF] to-white p-4 sm:mb-5 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 max-w-2xl">
              <span className="inline-flex h-8 items-center gap-2 rounded-full border-2 border-[#93C5FD] bg-white px-3.5 text-[12px] font-bold text-[#1D4ED8] shadow-[0_2px_0_#DBEAFE]">
                <span className="h-2 w-2 rounded-full bg-[#1CB0F6]" aria-hidden="true" />
                Grammar Studio
              </span>

              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Master English grammar step by step
              </h1>
              <p className="mt-2 text-sm font-medium leading-relaxed text-[#475569]">
                Focused IELTS grammar drills, interactive rule checks, and instant AI sentence explanations in one clean workspace.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePracticeWithHero}
                  disabled={!!startingExamId}
                  className="duo-btn-primary inline-flex h-11 items-center px-5 text-sm"
                >
                  {startingExamId
                    ? "Starting session..."
                    : progress.resumeDrill
                      ? `Resume: ${progress.resumeDrill.drill.title}`
                      : drills.length > 0
                        ? "Start grammar practice"
                        : "Browse core rules"}
                </button>
              </div>
              {!progress.resumeDrill && recommendedDrill && (
                <p className="mt-2 truncate text-[12.5px] font-semibold text-[#475569]">
                  Up next:{" "}
                  <span className="font-bold text-[#1D4ED8]">
                    {recommendedDrill.level ? `${recommendedDrill.level} · ` : ""}
                    {recommendedDrill.title}
                  </span>
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 lg:w-64 shrink-0">
              <StatTile value={String(drills.length)} label="Drills" accent="blue" />
              <StatTile value={String(GRAMMAR_TOPICS.length)} label="Rule guides" accent="purple" />
              <StatTile
                value={
                  progress.avgAccuracyPct !== null
                    ? `${progress.avgAccuracyPct}%`
                    : String(progress.completedDrills)
                }
                label={progress.avgAccuracyPct !== null ? "Avg accuracy" : "Completed"}
                accent="green"
              />
              <StatTile value={String(courses.length)} label="Courses" accent="amber" />
            </div>
          </div>

          {/* Quick Inline Sentence Check Bar */}
          <form
            onSubmit={handleQuickCheckSubmit}
            className="mt-4 flex flex-col gap-2 rounded-[16px] border-2 border-[#93C5FD] bg-white p-1.5 shadow-[0_4px_0_#DBEAFE] transition-all focus-within:border-[#1CB0F6] focus-within:shadow-[0_4px_0_#BAE6FD] sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={quickSentence}
              onChange={(e) => setQuickSentence(e.target.value)}
              placeholder="Paste a sentence to check grammar with AI (e.g. 'Since 2015, prices increased sharply...')"
              aria-label="Quick sentence to check with AI"
              className="h-10 flex-1 min-w-0 rounded-[12px] border-0 bg-transparent px-3 text-sm font-medium text-[#0F172A] placeholder:font-normal placeholder:text-[#64748B] focus:outline-none"
            />
            <button
              type="submit"
              className="duo-btn-secondary inline-flex h-10 shrink-0 items-center justify-center border-[#93C5FD] bg-[#EFF6FF] px-5 text-[13.5px] text-[#1D4ED8] shadow-[0_3px_0_#BFDBFE] hover:border-[#38BDF8] hover:bg-[#DBEAFE] active:shadow-[0_1px_0_#BFDBFE]"
            >
              Check with AI
            </button>
          </form>
        </motion.section>

        {/* Controls: Tabs + Search + Level Chips */}
        <section className="duo-card mb-5 p-4 sm:p-5">
          <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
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
                    className={`inline-flex h-10 items-center gap-1.5 rounded-[14px] border-2 px-4 text-[13.5px] font-bold transition-all active:translate-y-[2px] ${
                      active
                        ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8] active:shadow-[0_1px_0_#1D4ED8]"
                        : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_3px_0_#BAE6FD] active:shadow-[0_1px_0_#BAE6FD]"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={`text-[12.5px] tabular-nums ${
                        active ? "text-blue-100" : "text-[#64748B]"
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="w-full lg:w-72">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search grammar topics or drills..."
                aria-label="Search grammar topics or drills"
                className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:font-normal placeholder:text-[#64748B]"
              />
            </div>
          </div>

          {/* CEFR Level Filter Chips */}
          <div className="mt-3 grid grid-cols-[48px_minmax(0,1fr)] items-start gap-2 border-t-2 border-[#F1F5F9] pt-3">
            <span className="pt-[6px] text-[12px] font-bold text-[#64748B]">
              Level:
            </span>
            <div className="min-w-0">
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-visible md:pb-0">
                {CEFR_LEVELS.map((lvl) => {
                  const active = level === lvl;
                  const count = levelCounts[lvl];
                  const isMuted = !active && lvl !== "ALL" && count === 0;
                  const plainLabel = lvl === "ALL" ? null : CEFR_LABELS[lvl];
                  const tooltip = plainLabel ? `${lvl} · ${plainLabel}` : "All CEFR levels";
                  const ariaLabel = plainLabel
                    ? `${lvl} ${plainLabel} (${count})`
                    : `All CEFR levels (${count})`;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLevel(lvl)}
                      aria-pressed={active}
                      aria-label={ariaLabel}
                      title={tooltip}
                      className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border-2 px-3.5 text-[12px] font-bold tabular-nums transition-all active:translate-y-[1px] ${
                        active
                          ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                          : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#7DD3FC] hover:text-[#0F172A]"
                      } ${isMuted ? "opacity-60" : ""}`}
                    >
                      {lvl === "ALL" ? `All (${count})` : `${lvl} (${count})`}
                    </button>
                  );
                })}
              </div>
              {level !== "ALL" && (
                <p className="mt-1.5 text-[12px] font-semibold text-[#475569]">
                  Showing{" "}
                  <span className="font-bold text-[#1D4ED8]">
                    {level} · {CEFR_LABELS[level]}
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Topic Category Filter Chips (when viewing Core rules) */}
          {tab === "topics" && (
            <div className="mt-3 grid grid-cols-[48px_minmax(0,1fr)] items-start gap-2 border-t-2 border-[#F1F5F9] pt-3">
              <span className="pt-[6px] text-[12px] font-bold text-[#64748B]">
                Topic:
              </span>
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap md:overflow-visible md:pb-0">
                {GRAMMAR_CATEGORIES.map((cat) => {
                  const active = topicCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTopicCategory(cat)}
                      aria-pressed={active}
                      className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full border-2 px-3.5 text-[12px] font-bold transition-all active:translate-y-[1px] ${
                        active
                          ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                          : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#7DD3FC] hover:text-[#0F172A]"
                      }`}
                    >
                      {cat === "ALL" ? "All topics" : cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {actionError && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-5 py-3.5 text-sm font-bold text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="duo-btn-secondary inline-flex h-8 items-center px-3 text-xs text-[#B91C1C]"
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
                    className="duo-card h-56 animate-pulse p-5 sm:p-6"
                  >
                    <div className="h-6 w-16 rounded-full bg-slate-200" />
                    <div className="mt-4 h-5 w-3/4 rounded-[8px] bg-slate-200" />
                    <div className="mt-2.5 h-4 w-full rounded-[8px] bg-slate-100" />
                    <div className="mt-2 h-4 w-2/3 rounded-[8px] bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : drillsError ? (
              <div role="alert" className="duo-card border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center space-y-3">
                <p className="text-sm font-bold text-[#B91C1C]">{drillsError}</p>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="duo-btn-primary h-10 px-5 text-sm"
                >
                  Retry
                </button>
              </div>
            ) : filteredDrills.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {filteredDrills.map((drill) => {
                  const status = attemptsByExam[drill.id];
                  const inProgress = status?.inProgress;
                  const completed = status?.latestCompleted;
                  const isStarting = startingExamId === drill.id;
                  const scorePct =
                    completed &&
                    typeof completed.correctCount === "number" &&
                    typeof completed.totalQuestions === "number" &&
                    completed.totalQuestions > 0
                      ? Math.round((completed.correctCount / completed.totalQuestions) * 100)
                      : null;

                  return (
                    <article
                      key={drill.id}
                      className="duo-card-interactive flex flex-col justify-between p-5 sm:p-6"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {drill.level ? (
                            <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-[11.5px] font-bold tabular-nums text-[#1D4ED8]">
                              {drill.level}
                            </span>
                          ) : (
                            <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-0.5 text-[11.5px] font-bold text-[#475569]">
                              General
                            </span>
                          )}

                          {inProgress ? (
                            <span className="rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] px-3 py-0.5 text-[11.5px] font-bold text-[#B45309]">
                              In progress
                            </span>
                          ) : completed ? (
                            <span className="rounded-full border-2 border-[#86EFAC] bg-[#F0FDF4] px-3 py-0.5 text-[11.5px] font-bold tabular-nums text-[#15803D]">
                              Completed
                              {typeof completed.correctCount === "number" &&
                              typeof completed.totalQuestions === "number"
                                ? ` · ${completed.correctCount}/${completed.totalQuestions}`
                                : ""}
                            </span>
                          ) : null}
                        </div>

                        <h2 className="mt-3.5 text-base font-extrabold tracking-[-0.01em] text-[#0F172A]">
                          {drill.title}
                        </h2>
                        <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[#475569]">
                          {drill.description}
                        </p>

                        {scorePct !== null && (
                          <div className="mt-4">
                            <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                              <span className="text-[#64748B]">Last score</span>
                              <span className="tabular-nums text-[#15803D]">{scorePct}%</span>
                            </div>
                            <div className="duo-progress-track">
                              <div
                                className="duo-progress-shine h-full rounded-full bg-[#58CC02] transition-all"
                                style={{ width: `${scorePct}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {drill.totalQuestions && (
                            <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums text-[#475569]">
                              {drill.totalQuestions} questions
                            </span>
                          )}
                          {drill.durationMin && (
                            <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums text-[#475569]">
                              {drill.durationMin} min
                            </span>
                          )}
                          {drill.tags.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border-2 border-[#E2E8F0] bg-white px-2.5 py-0.5 text-[11.5px] font-bold text-[#475569]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t-2 border-[#F1F5F9] pt-4">
                        <button
                          type="button"
                          onClick={() => void handleStartDrill(drill)}
                          disabled={!!startingExamId}
                          className="duo-btn-primary inline-flex h-10 flex-1 items-center justify-center px-4 text-[13.5px]"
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
                            className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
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
              <div className="duo-card p-8 text-center">
                <p className="text-base font-extrabold text-[#0F172A]">
                  {drills.length === 0
                    ? "No published grammar drills available yet"
                    : "No grammar drills match your current filters"}
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[#64748B]">
                  Explore interactive core grammar rules with mini-quizzes or check your own sentences with the AI sentence checker while new drills are added.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  {(query || level !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setLevel("ALL");
                      }}
                      className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
                    >
                      Clear filters
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => switchTabSafely("topics")}
                    className="duo-btn-primary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
                  >
                    Browse core rules
                  </button>
                  <Link
                    href="/grammar/explainer"
                    className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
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
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
                {filteredTopics.map((topic) => (
                  <GrammarTopicCard
                    key={topic.id}
                    topic={topic}
                    onOpenExplainer={handleOpenInExplainer}
                  />
                ))}
              </div>
            ) : (
              <div className="duo-card p-8 text-center">
                <p className="text-base font-extrabold text-[#0F172A]">
                  No rule guides match your filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setLevel("ALL");
                    setTopicCategory("ALL");
                  }}
                  className="duo-btn-secondary mt-4 inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
                >
                  Reset filters
                </button>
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
                    className="duo-card h-52 animate-pulse p-5 sm:p-6"
                  >
                    <div className="h-6 w-16 rounded-full bg-slate-200" />
                    <div className="mt-4 h-5 w-3/4 rounded-[8px] bg-slate-200" />
                    <div className="mt-2.5 h-4 w-full rounded-[8px] bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : coursesError ? (
              <div role="alert" className="duo-card border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center space-y-3">
                <p className="text-sm font-bold text-[#B91C1C]">{coursesError}</p>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="duo-btn-primary h-10 px-5 text-sm"
                >
                  Retry
                </button>
              </div>
            ) : filteredCourses.length > 0 ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                {filteredCourses.map((course) => (
                  <article
                    key={course.id}
                    className="duo-card-interactive flex flex-col justify-between p-5 sm:p-6"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {course.level && (
                          <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-[11.5px] font-bold tabular-nums text-[#1D4ED8]">
                            {course.level}
                          </span>
                        )}
                        {course.lessonCount > 0 ? (
                          <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-0.5 text-[11.5px] font-bold tabular-nums text-[#475569]">
                            {course.lessonCount} {course.lessonCount === 1 ? "lesson" : "lessons"}
                          </span>
                        ) : (
                          <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-0.5 text-[11.5px] font-bold text-[#475569]">
                            Grammar course
                          </span>
                        )}
                      </div>

                      <h2 className="mt-3.5 text-base font-extrabold tracking-[-0.01em] text-[#0F172A]">
                        {course.title}
                      </h2>
                      <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[#475569]">
                        {course.description}
                      </p>
                    </div>

                    <div className="mt-5 border-t-2 border-[#F1F5F9] pt-4">
                      <Link
                        href={`/courses/${course.slug}`}
                        className="duo-btn-primary inline-flex h-10 w-full items-center justify-center px-4 text-[13.5px]"
                      >
                        Open course
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="duo-card p-8 text-center">
                <p className="text-base font-extrabold text-[#0F172A]">
                  {courses.length === 0
                    ? "No published grammar courses available right now."
                    : "No grammar courses match your current filters."}
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[#64748B]">
                  {courses.length > 0
                    ? "Clear your search or level filters to view all published grammar courses."
                    : drills.length > 0
                      ? "Switch to Practice drills or Core rules to study interactively."
                      : "Explore Core rules with interactive quick checks or analyze your sentences with the AI sentence checker."}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  {(query || level !== "ALL") && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setLevel("ALL");
                      }}
                      className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
                    >
                      Clear filters
                    </button>
                  )}
                  {drills.length > 0 && (
                    <button
                      type="button"
                      onClick={() => switchTabSafely("drills")}
                      className="duo-btn-primary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
                    >
                      Browse practice drills
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => switchTabSafely("topics")}
                    className={`${drills.length > 0 ? "duo-btn-secondary" : "duo-btn-primary"} inline-flex h-10 items-center justify-center px-4 text-[13.5px]`}
                  >
                    Browse core rules
                  </button>
                  {drills.length === 0 && (
                    <Link
                      href="/grammar/explainer"
                      className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
                    >
                      Open AI sentence checker
                    </Link>
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function GrammarTopicCard({
  topic,
  onOpenExplainer,
}: {
  topic: GrammarTopicGuide;
  onOpenExplainer: (sampleText: string) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const isRight = picked === topic.quickCheck.correctIndex;

  return (
    <article className="duo-card flex flex-col justify-between p-5 sm:p-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-[11.5px] font-bold tabular-nums text-[#1D4ED8]">
            {topic.level}
          </span>
          <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-0.5 text-[11.5px] font-bold text-[#475569]">
            {topic.category}
          </span>
        </div>

        <h2 className="mt-3 text-[18px] font-extrabold tracking-[-0.01em] text-[#0F172A]">
          {topic.title}
        </h2>
        <p className="mt-1.5 text-[13.5px] leading-[1.6] text-[#475569]">
          {topic.summary}
        </p>

        <div className="duo-card-sm mt-3.5 bg-[#F8FAFC] px-3.5 py-2.5 text-[13px] font-semibold text-[#0F172A]">
          {topic.formula}
        </div>

        <div className="mt-3.5 space-y-2.5">
          <div className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3.5 py-2.5 text-[13.5px] leading-[1.55] text-[#B91C1C]">
            <span className="font-bold">Avoid: </span>
            {topic.wrongExample}
          </div>
          <div className="rounded-[14px] border-2 border-[#86EFAC] bg-[#F0FDF4] px-3.5 py-2.5 text-[13.5px] leading-[1.55] text-[#15803D]">
            <span className="font-bold">Natural: </span>
            {topic.rightExample}
          </div>
        </div>

        {/* Interactive Mini Quick-Check */}
        <div className="mt-4 space-y-3 rounded-[16px] border-2 border-[#93C5FD] bg-[#EFF6FF]/60 p-4 shadow-[0_3px_0_#DBEAFE]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
              Quick Check
            </span>
            {answered && (
              <button
                type="button"
                onClick={() => setPicked(null)}
                className="text-[12px] font-bold text-[#2563EB] hover:underline"
              >
                Try again
              </button>
            )}
          </div>

          <p className="text-[13.5px] font-semibold leading-[1.6] text-[#0F172A]">
            {topic.quickCheck.prompt.split(/(_{3,})/).map((part, pIdx) =>
              /^_{3,}$/.test(part) ? (
                <span
                  key={`qc-blank-${pIdx}`}
                  className="relative mx-1 inline-block h-[1em] w-[56px] border-0 border-b-2 border-[#94A3B8] align-[-0.12em]"
                >
                  <span className="sr-only">{part}</span>
                </span>
              ) : (
                <span key={`qc-txt-${pIdx}`}>{part}</span>
              )
            )}
          </p>

          <div className="flex flex-wrap gap-2">
            {topic.quickCheck.options.map((opt, idx) => {
              const chosen = picked === idx;
              const correct = idx === topic.quickCheck.correctIndex;
              let btnStyle = "duo-choice text-[#1E293B]";
              if (answered) {
                if (correct) {
                  btnStyle =
                    "rounded-[14px] border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_3px_0_#86EFAC]";
                } else if (chosen) {
                  btnStyle =
                    "rounded-[14px] border-2 border-[#FF4B4B] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_3px_0_#FECDD3]";
                } else {
                  btnStyle =
                    "rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]";
                }
              }
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setPicked(idx)}
                  aria-pressed={chosen}
                  className={`inline-flex h-9 items-center px-3.5 text-[12.5px] font-bold ${btnStyle}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {answered && (
            <p
              className={`rounded-[12px] border-2 px-3.5 py-2.5 text-[12.5px] leading-[1.55] ${
                isRight
                  ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
              }`}
            >
              <span className="font-bold">{isRight ? "Correct! " : "Not quite. "}</span>
              {topic.quickCheck.explanation}
            </p>
          )}
        </div>

        <p className="mt-3.5 text-[12.5px] leading-[1.55] text-[#64748B]">
          <span className="font-bold text-[#334155]">IELTS focus: </span>
          {topic.whyItMatters}
        </p>
      </div>

      <div className="mt-4 flex justify-start border-t-2 border-[#F1F5F9] pt-4 sm:justify-end">
        <button
          type="button"
          onClick={() => onOpenExplainer(topic.sampleCheckText)}
          className="duo-btn-primary inline-flex h-10 w-full items-center justify-center px-4 text-[13px] sm:w-auto"
        >
          Check similar sentences with AI
        </button>
      </div>
    </article>
  );
}

const STAT_ACCENTS = {
  blue: "text-[#2563EB]",
  purple: "text-[#7C3AED]",
  green: "text-[#15803D]",
  amber: "text-[#B45309]",
} as const;

function StatTile({
  value,
  label,
  accent = "blue",
}: {
  value: string;
  label: string;
  accent?: keyof typeof STAT_ACCENTS;
}) {
  return (
    <div className="duo-card-sm flex min-h-[76px] flex-col justify-center px-3.5 py-2.5 text-center">
      <div className={`text-[22px] font-extrabold tabular-nums leading-[26px] ${STAT_ACCENTS[accent]}`}>
        {value}
      </div>
      <div className="mt-0.5 text-[11.5px] font-bold leading-[16px] text-[#64748B]">
        {label}
      </div>
    </div>
  );
}
