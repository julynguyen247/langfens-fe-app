"use client";

// Redesigned Analytics page.
// Sections (top → bottom):
//   1. Header band with predicted-band ruler + confidence pill
//   2. KPI strip (4 cards)
//   3. Score trend chart (multi-skill, % axis with band-converted tooltip)
//   4. Skill band breakdown (4 per-skill cards)
//   5. Two-column row: question-type bars + activity heatmap
//   6. AI Study Coach band
//   7. Bottom two-column row: strengths/focus + mistake review
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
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

  // Per-section progressive loading states (no single slow endpoint blocks the dashboard)
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingTrend, setLoadingTrend] = useState(true);
  const [loadingStrengths, setLoadingStrengths] = useState(true);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [loadingWrongAnswers, setLoadingWrongAnswers] = useState(true);

  useEffect(() => {
    let cancelled = false;

    getAnalyticsSummary()
      .then((res) => {
        if (!cancelled) setSummary(parseSummary(res));
      })
      .catch(() => {})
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

    getAiInsights()
      .then((res) => {
        if (!cancelled) setInsights(parseAiInsights(res));
      })
      .catch(() => {});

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
  }, []);

  if (loadingSummary) {
    return (
      <div className="min-h-screen w-full bg-[var(--background)]">
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <SkeletonAnalytics />
        </main>
      </div>
    );
  }

  if (!summary || !summary.totalAttempts) {
    return (
      <div className="min-h-screen w-full bg-[var(--background)]">
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className={CARD_CLASS}
          >
            <EmptyState
              title="Complete a test to unlock your analytics"
              subtitle="Take a practice test and come back here to see your personalised insights dashboard."
              ctaText="Take a test"
              ctaHref="/practice"
            />
          </motion.div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[var(--background)]">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <HeaderBand predicted={predicted} streak={streak} />
        <KpiStrip summary={summary} trend={trend} streak={streak} />
        {loadingTrend ? (
          <section className={CARD_CLASS}>
            <div className="h-[180px] w-full rounded-2xl bg-[var(--border)] animate-pulse" />
          </section>
        ) : (
          <ScoreTrendSection trend={trend} />
        )}
        <SkillBreakdown summary={summary} />
        {loadingStrengths && loadingActivity ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`${CARD_CLASS} h-56 animate-pulse`} />
            <div className={`${CARD_CLASS} h-56 animate-pulse`} />
          </div>
        ) : (
          <TwoColPerformance strengths={strengths} activity={activity} />
        )}
        <AiCoachBanner recommendations={recommendations} insights={insights} />
        {loadingStrengths && loadingWrongAnswers ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`${CARD_CLASS} h-48 animate-pulse`} />
            <div className={`${CARD_CLASS} h-48 animate-pulse`} />
          </div>
        ) : (
          <BottomRow strengths={strengths} wrongAnswers={wrongAnswers} />
        )}
      </main>
    </div>
  );
}
