"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getAnalyticsSummary,
  getScoreTrend,
  getStrengthsWeaknesses,
  getRecentAnalyticsActivity,
  getWrongAnswers,
  getRecommendations,
  getAiInsights,
  getPredictedBand,
} from "@/services/analytics";
import { getGamificationStats } from "@/services/gamification";
import { EmptyState } from "@/components/ui/EmptyState";
import { AiCoachBanner } from "./_components/AiCoachBanner";
import { SkeletonAnalytics } from "./_components/SkeletonAnalytics";
import {
  type ActivityDay,
  type AiInsight,
  type PredictedBandData,
  type Recommendation,
  type StrengthsWeaknesses,
  type TrendSeries,
  type WrongAnswer,
  parseActivity,
  parseAiInsights,
  parseGamification,
  parsePredicted,
  parseRecommendations,
  parseStrengths,
  parseSummary,
  parseTrend,
  parseWrongAnswers,
  type AnalyticsSummary,
} from "./_lib/utils";

import { CARD_CLASS } from "./_lib/presentation";
import { HeaderBand } from "./_components/HeaderBand";
import { KpiStrip } from "./_components/KpiStrip";
import { ScoreTrendSection } from "./_components/ScoreTrendSection";
import { SkillBreakdown } from "./_components/SkillBreakdown";
import { TwoColPerformance } from "./_components/TwoColPerformance";
import { BottomRow } from "./_components/BottomRow";

function AnalyticsChartIcon() {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </svg>
  );
}

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [trend, setTrend] = useState<TrendSeries[]>([]);
  const [strengths, setStrengths] = useState<StrengthsWeaknesses>({
    strengths: [],
    weaknesses: [],
  });
  const [streak, setStreak] = useState<number | null>(null);
  const [wrongAnswers, setWrongAnswers] = useState<{
    items: WrongAnswer[];
    total: number;
  }>({ items: [], total: 0 });
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [insights, setInsights] = useState<AiInsight[]>([]);
  const [activity, setActivity] = useState<ActivityDay[]>([]);
  const [predicted, setPredicted] = useState<PredictedBandData | null>(null);

  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [insightsDegraded, setInsightsDegraded] = useState(false);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [loadingTrend, setLoadingTrend] = useState(true);
  const [loadingStrengths, setLoadingStrengths] = useState(true);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [loadingWrongAnswers, setLoadingWrongAnswers] = useState(true);

  const loadAiInsights = useCallback(() => {
    setInsightsLoading(true);
    setInsightsDegraded(false);
    return getAiInsights()
      .then((res) => {
        setInsights(parseAiInsights(res));
        setInsightsDegraded(false);
      })
      .catch(() => {
        setInsights([]);
        setInsightsDegraded(true);
      })
      .finally(() => {
        setInsightsLoading(false);
      });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadingSummary(true);
    setSummaryError(null);

    getAnalyticsSummary()
      .then((res) => {
        if (!cancelled) setSummary(parseSummary(res));
      })
      .catch(() => {
        if (!cancelled) setSummaryError("Could not load analytics right now. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoadingSummary(false);
      });

    getScoreTrend(30)
      .then((res) => {
        if (!cancelled) setTrend(parseTrend(res));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingTrend(false);
      });

    getStrengthsWeaknesses()
      .then((res) => {
        if (!cancelled) setStrengths(parseStrengths(res));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingStrengths(false);
      });

    getGamificationStats()
      .then((res) => {
        if (!cancelled) {
          const gam = parseGamification(res);
          setStreak(gam.currentStreak);
        }
      })
      .catch(() => {});

    getWrongAnswers({ pageSize: 5 })
      .then((res) => {
        if (!cancelled) setWrongAnswers(parseWrongAnswers(res));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingWrongAnswers(false);
      });

    getRecommendations(5)
      .then((res) => {
        if (!cancelled) setRecommendations(parseRecommendations(res));
      })
      .catch(() => {});

    void loadAiInsights();

    getRecentAnalyticsActivity(90)
      .then((res) => {
        if (!cancelled) setActivity(parseActivity(res));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingActivity(false);
      });

    getPredictedBand()
      .then((res) => {
        if (!cancelled) setPredicted(parsePredicted(res));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [reloadNonce, loadAiInsights]);

  if (loadingSummary) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonAnalytics />
      </div>
    );
  }

  if (summaryError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 lg:px-8">
        <div
          role="alert"
          className="rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center shadow-[0_4px_0_#FECDD3] space-y-4"
        >
          <p className="text-sm font-bold text-[#B91C1C]">{summaryError}</p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="duo-btn-primary h-10 px-5 text-sm"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!summary || !summary.totalAttempts) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Performance Analytics
          </h1>
          <p className="mt-1 text-sm font-normal text-[#64748B]">
            Track every skill, every attempt, and every band score.
          </p>
        </div>

        <div className="duo-card">
          <EmptyState
            icon={<AnalyticsChartIcon />}
            title="Complete a test to unlock your analytics"
            subtitle="Take a practice test and come back here to see your personalised insights dashboard."
            ctaText="Take a test"
            ctaHref="/practice"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <HeaderBand predicted={predicted} streak={streak} />
      <KpiStrip summary={summary} trend={trend} />
      {loadingTrend ? (
        <section className={CARD_CLASS}>
          <div className="h-[160px] w-full rounded-[10px] bg-[#F1F5F9] animate-pulse" />
        </section>
      ) : (
        <ScoreTrendSection trend={trend} />
      )}
      <SkillBreakdown summary={summary} predicted={predicted} />
      {loadingStrengths && loadingActivity ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${CARD_CLASS} h-56 animate-pulse`} />
          <div className={`${CARD_CLASS} h-56 animate-pulse`} />
        </div>
      ) : (
        <TwoColPerformance strengths={strengths} activity={activity} />
      )}
      <AiCoachBanner
        recommendations={recommendations}
        insights={insights}
        insightsDegraded={insightsDegraded}
        insightsLoading={insightsLoading}
        onRetryInsights={loadAiInsights}
      />
      {loadingStrengths && loadingWrongAnswers ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${CARD_CLASS} h-48 animate-pulse`} />
          <div className={`${CARD_CLASS} h-48 animate-pulse`} />
        </div>
      ) : (
        <BottomRow strengths={strengths} wrongAnswers={wrongAnswers} />
      )}
    </div>
  );
}
