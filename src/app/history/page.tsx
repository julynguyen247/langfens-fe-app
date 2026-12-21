"use client";

import { useEffect, useMemo, useState } from "react";
import { getAttempt } from "@/services/attempts";
import { getWritingHistory } from "@/services/writing";
import { getSpeakingHistory } from "@/services/speaking";
import { RoleplayHistory } from "@/components/roleplay/RoleplayHistory";
import { getAnalyticsSummary, getScoreTrend, getPredictedBand } from "@/services/analytics";
import { AttemptCard } from "./_components/AttemptCard";
import { BandRuler } from "@/components/ui/BandRuler";
import { EmptyState } from "./_components/EmptyState";
import {
  FilterBar,
  type ExamTypeFilter,
  type SkillTabKey,
  type SortKey,
  type TimeRangeKey,
} from "./_components/FilterBar";
import { ScoreTrendChart, type TrendSeries } from "./_components/ScoreTrendChart";
import { SkeletonList } from "./_components/SkeletonList";
import { StatCard } from "@/components/ui/StatCard";
import { effectiveBand, formatBand, type AttemptRecord } from "@/lib/attemptDisplay";

import {
  parseReading,
  parseWriting,
  parseSpeaking,
  parseTrend,
  parseSummary,
  parsePredicted,
} from "./_lib/parsers";
import {
  timeRangeCutoff,
  ts,
  isAcademic,
  isGeneral,
  bandValue,
  bandDescriptorShort,
} from "./_lib/filters";

export default function HistoryPage() {
  const [coreAttempts, setCoreAttempts] = useState<AttemptRecord[]>([]);
  const [writingAttempts, setWritingAttempts] = useState<AttemptRecord[]>([]);
  const [speakingAttempts, setSpeakingAttempts] = useState<AttemptRecord[]>([]);
  const [trend, setTrend] = useState<TrendSeries[]>([]);
  const [summaryCounts, setSummaryCounts] = useState<{
    totalAttempts: number | null;
  } | null>(null);
  const [predictedBand, setPredictedBand] = useState<number | null>(null);

  const [activeSkill, setActiveSkill] = useState<SkillTabKey>("all");
  const [timeRange, setTimeRange] = useState<TimeRangeKey>("all");
  const [examType, setExamType] = useState<ExamTypeFilter>("all");
  const [sort, setSort] = useState<SortKey>("newest");

  const [loadingCore, setLoadingCore] = useState(true);
  const [loadingWriting, setLoadingWriting] = useState(true);
  const [loadingSpeaking, setLoadingSpeaking] = useState(true);
  const [loadingTrend, setLoadingTrend] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingPredicted, setLoadingPredicted] = useState(true);
  const [tabErrors, setTabErrors] = useState<Partial<Record<"core" | "writing" | "speaking", string>>>({});

  function fetchSkillTab(skill: SkillTabKey, isCancelled?: () => boolean) {
    if (skill === "all") {
      fetchSkillTab("reading", isCancelled);
      fetchSkillTab("writing", isCancelled);
      fetchSkillTab("speaking", isCancelled);
      return;
    }

    if (skill === "reading" || skill === "listening" || skill === "placement") {
      setLoadingCore(true);
      setTabErrors((prev) => ({ ...prev, core: undefined }));
      getAttempt(1, 50)
        .then((res) => {
          if (isCancelled?.()) return;
          setCoreAttempts(parseReading(res));
        })
        .catch(() => {
          if (isCancelled?.()) return;
          setTabErrors((prev) => ({
            ...prev,
            core: "Could not load reading & listening attempts right now.",
          }));
        })
        .finally(() => {
          if (!isCancelled?.()) setLoadingCore(false);
        });
      return;
    }

    if (skill === "writing") {
      setLoadingWriting(true);
      setTabErrors((prev) => ({ ...prev, writing: undefined }));
      getWritingHistory()
        .then((res) => {
          if (isCancelled?.()) return;
          setWritingAttempts(parseWriting(res));
        })
        .catch(() => {
          if (isCancelled?.()) return;
          setTabErrors((prev) => ({
            ...prev,
            writing: "Could not load writing history right now.",
          }));
        })
        .finally(() => {
          if (!isCancelled?.()) setLoadingWriting(false);
        });
      return;
    }

    setLoadingSpeaking(true);
    setTabErrors((prev) => ({ ...prev, speaking: undefined }));
    getSpeakingHistory()
      .then((res) => {
        if (isCancelled?.()) return;
        setSpeakingAttempts(parseSpeaking(res));
      })
      .catch(() => {
        if (isCancelled?.()) return;
        setTabErrors((prev) => ({
          ...prev,
          speaking: "Speaking history is temporarily unavailable.",
        }));
      })
      .finally(() => {
        if (!isCancelled?.()) setLoadingSpeaking(false);
      });
  }

  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;

    fetchSkillTab("reading", isCancelled);
    fetchSkillTab("writing", isCancelled);
    fetchSkillTab("speaking", isCancelled);

    getScoreTrend(30)
      .then((res) => {
        if (!cancelled) setTrend(parseTrend(res));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingTrend(false);
      });

    getAnalyticsSummary()
      .then((res) => {
        if (!cancelled) setSummaryCounts(parseSummary(res));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSummary(false);
      });

    getPredictedBand()
      .then((res) => {
        if (!cancelled) setPredictedBand(parsePredicted(res));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPredicted(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const readingAttempts = useMemo(
    () => coreAttempts.filter((a) => a.skill === "reading"),
    [coreAttempts]
  );
  const listeningAttempts = useMemo(
    () => coreAttempts.filter((a) => a.skill === "listening"),
    [coreAttempts]
  );
  const placementAttempts = useMemo(
    () => coreAttempts.filter((a) => a.skill === "placement"),
    [coreAttempts]
  );

  const allForCurrentTab: AttemptRecord[] = useMemo(() => {
    if (activeSkill === "all") return [...coreAttempts, ...writingAttempts, ...speakingAttempts];
    if (activeSkill === "reading") return readingAttempts;
    if (activeSkill === "listening") return listeningAttempts;
    if (activeSkill === "placement") return placementAttempts;
    if (activeSkill === "writing") return writingAttempts;
    return speakingAttempts;
  }, [activeSkill, coreAttempts, readingAttempts, listeningAttempts, placementAttempts, writingAttempts, speakingAttempts]);

  const hasExamTypeOptions = useMemo(
    () =>
      allForCurrentTab.some(
        (item) => isAcademic(item.examType) || isGeneral(item.examType)
      ),
    [allForCurrentTab]
  );

  const filtered = useMemo(() => {
    const cutoff = timeRangeCutoff(timeRange);
    let list = allForCurrentTab.filter((item) => {
      if (cutoff != null) {
        const itemTs = ts(item);
        if (!itemTs || itemTs < cutoff) return false;
      }
      if (hasExamTypeOptions && examType !== "all") {
        const tag = item.examType;
        if (examType === "academic" && !isAcademic(tag)) return false;
        if (examType === "general" && !isGeneral(tag)) return false;
      }
      return true;
    });

    if (sort === "highest") {
      list = [...list].sort((a, b) => bandValue(b) - bandValue(a));
    } else if (sort === "lowest") {
      list = [...list].sort((a, b) => bandValue(a) - bandValue(b));
    } else {
      list = [...list].sort((a, b) => ts(b) - ts(a));
    }
    return list;
  }, [allForCurrentTab, timeRange, examType, hasExamTypeOptions, sort]);

  const stats = useMemo(() => {
    const all = [...coreAttempts, ...writingAttempts, ...speakingAttempts];
    const totalAttempts =
      summaryCounts?.totalAttempts != null
        ? summaryCounts.totalAttempts
        : all.length;
    const scoresWithBand = all
      .map((a) => effectiveBand(a))
      .filter((v): v is number => v != null && !Number.isNaN(v));
    const avgBand =
      scoresWithBand.length > 0
        ? scoresWithBand.reduce((s, v) => s + v, 0) / scoresWithBand.length
        : null;
    const bestBand = scoresWithBand.length > 0 ? Math.max(...scoresWithBand) : null;
    const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const testsThisWeek = all.filter((a) => {
      if (!a.finishedAt) return false;
      const t = new Date(a.finishedAt).getTime();
      return !Number.isNaN(t) && t >= oneWeekAgo;
    }).length;

    return { totalAttempts, avgBand, bestBand, testsThisWeek };
  }, [coreAttempts, writingAttempts, speakingAttempts, summaryCounts]);

  const counts = useMemo(
    () => ({
      all: coreAttempts.length + writingAttempts.length + speakingAttempts.length,
      reading: readingAttempts.length,
      listening: listeningAttempts.length,
      writing: writingAttempts.length,
      speaking: speakingAttempts.length,
      placement: placementAttempts.length,
    }),
    [coreAttempts, readingAttempts, listeningAttempts, placementAttempts, writingAttempts, speakingAttempts]
  );

  const totalTrendPoints = useMemo(() => {
    const dates = new Set<string>();
    for (const s of trend) {
      for (const p of s.points) dates.add(p.date);
    }
    return dates.size;
  }, [trend]);

  const hasActiveFilters =
    timeRange !== "all" ||
    (hasExamTypeOptions && examType !== "all") ||
    sort !== "newest";

  function clearFilters() {
    setTimeRange("all");
    setExamType("all");
    setSort("newest");
  }

  const statsLoading = loadingSummary && loadingCore;
  const activeTabLoading =
    activeSkill === "all"
      ? loadingCore && loadingWriting && loadingSpeaking
      : activeSkill === "reading" || activeSkill === "listening" || activeSkill === "placement"
        ? loadingCore
        : activeSkill === "writing"
          ? loadingWriting
          : loadingSpeaking;
  const activeTabError =
    activeSkill === "all"
      ? tabErrors.core ?? tabErrors.writing ?? tabErrors.speaking
      : activeSkill === "reading" || activeSkill === "listening" || activeSkill === "placement"
        ? tabErrors.core
        : tabErrors[activeSkill];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-5">
      {/* 1. HEADER BAND */}
      <section className="duo-card p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8">
          <div className="lg:flex-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              Test History
            </h1>
            <p className="mt-1 text-sm font-normal text-[#64748B]">
              Review every IELTS attempt you&apos;ve taken — band scores, accuracy, dates and trends.
            </p>
          </div>

          <div className="lg:w-[440px] flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-semibold text-[#64748B]">
                Predicted band (IELTS 1.0–9.0)
              </p>
              <p className="text-sm font-semibold tabular-nums text-[#0F172A]">
                {predictedBand != null
                  ? `Band ${formatBand(predictedBand)}`
                  : "No prediction yet"}
              </p>
            </div>
            {loadingPredicted ? (
              <div className="h-9 w-full rounded-[8px] bg-[#F1F5F9] animate-pulse" />
            ) : (
              <BandRuler predictedBand={predictedBand} />
            )}
          </div>
        </div>
      </section>

      {/* 2. STATS STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total attempts"
          value={stats.totalAttempts}
          numeric
          loading={statsLoading}
          subLabel={
            !statsLoading && summaryCounts?.totalAttempts != null
              ? "Across all skills"
              : undefined
          }
        />
        <StatCard
          label="Average band"
          value={stats.avgBand != null ? formatBand(stats.avgBand) : "—"}
          numeric
          loading={statsLoading}
          subLabel={
            !statsLoading && stats.avgBand != null
              ? bandDescriptorShort(stats.avgBand)
              : undefined
          }
        />
        <StatCard
          label="Best band"
          value={stats.bestBand != null ? formatBand(stats.bestBand) : "—"}
          numeric
          loading={statsLoading}
          subLabel={
            !statsLoading && stats.bestBand != null
              ? bandDescriptorShort(stats.bestBand)
              : undefined
          }
        />
        <StatCard
          label="Tests this week"
          value={stats.testsThisWeek}
          numeric
          loading={statsLoading}
          subLabel={!statsLoading ? "Past 7 days" : undefined}
        />
      </section>

      {/* 3. SCORE TREND (only expand once >=2 points exist so attempts start above fold) */}
      {(loadingTrend || totalTrendPoints >= 2) && (
        <section className="duo-card p-5 sm:p-6">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="text-base font-bold text-[#0F172A]">
              Score trend — last 30 days
            </h2>
          </div>
          {loadingTrend ? (
            <div className="h-20 w-full rounded-[10px] bg-[#F1F5F9] animate-pulse" />
          ) : (
            <ScoreTrendChart series={trend} height={150} />
          )}
        </section>
      )}

      {/* 4. FILTER BAR */}
      <section className="duo-card p-4 sm:p-5">
        <FilterBar
          activeSkill={activeSkill}
          counts={counts}
          onSkillChange={setActiveSkill}
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          examType={examType}
          onExamTypeChange={setExamType}
          showExamTypeFilter={hasExamTypeOptions}
          sort={sort}
          onSortChange={setSort}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
        />
      </section>

      {/* 5. TEST LIST */}
      <section className="space-y-3">
        {activeTabLoading ? (
          <SkeletonList />
        ) : activeTabError && allForCurrentTab.length === 0 ? (
          <div className="duo-card p-8 text-center space-y-3">
            <p className="text-sm font-bold text-[#0F172A]">{activeTabError}</p>
            <button
              type="button"
              onClick={() => fetchSkillTab(activeSkill)}
              className="duo-btn-primary inline-flex items-center justify-center h-10 px-5 text-sm cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            variant={allForCurrentTab.length === 0 ? "no-data" : "no-matches"}
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((item, idx) => (
              <AttemptCard
                key={item.id}
                attempt={item}
                source={item.skill}
                index={idx}
              />
            ))}
          </div>
        )}
      </section>

      <RoleplayHistory title="AI Roleplay Sessions" />
    </div>
  );
}
