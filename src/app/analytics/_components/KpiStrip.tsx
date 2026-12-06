"use client";

import { motion } from "framer-motion";
import { StatCard } from "@/components/ui/StatCard";
import {
  bandDescriptor,
  formatBand,
  scaledPercentToIeltsBand,
  type TrendSeries,
  type AnalyticsSummary,
} from "../_lib/utils";

function formatSkillName(raw?: string | null): string | null {
  if (!raw) return null;
  const key = raw.trim().toUpperCase();
  if (key === "READING") return "Reading";
  if (key === "LISTENING") return "Listening";
  if (key === "WRITING") return "Writing";
  if (key === "SPEAKING") return "Speaking";
  if (key === "PLACEMENT") return "Placement";
  return null;
}

export function KpiStrip({
  summary,
  trend,
}: {
  summary: AnalyticsSummary;
  trend: TrendSeries[];
}) {
  const avgBandPct = summary.avgScore;
  const avgBand =
    summary.averageBand != null && Number.isFinite(summary.averageBand)
      ? summary.averageBand
      : avgBandPct != null && Number.isFinite(avgBandPct)
        ? scaledPercentToIeltsBand(avgBandPct)
        : null;

  let bestPct: number | null = null;
  for (const series of trend) {
    for (const p of series.points) {
      if (Number.isFinite(p.avgScore)) {
        if (bestPct == null || p.avgScore > bestPct) bestPct = p.avgScore;
      }
    }
  }
  const bestBand =
    summary.bestBand != null && Number.isFinite(summary.bestBand)
      ? summary.bestBand
      : bestPct != null
        ? scaledPercentToIeltsBand(bestPct)
        : avgBand;

  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let testsThisWeek = 0;
  for (const series of trend) {
    for (const p of series.points) {
      const t = new Date(p.date).getTime();
      if (Number.isFinite(t) && t >= cutoff) {
        testsThisWeek += p.testCount;
      }
    }
  }

  const totalAttempts = summary.totalAttempts ?? 0;
  const placementCount =
    summary.testsBySkill?.PLACEMENT ?? summary.testsBySkill?.placement ?? 0;
  const skillTestCount = Math.max(0, totalAttempts - placementCount);
  const attemptsSubLabel =
    placementCount > 0 && skillTestCount > 0
      ? `${skillTestCount} skill tests · ${placementCount} placement`
      : "Across 4 IELTS skills";

  const bestSkillLabel = formatSkillName(summary.bestBandSkill);
  const bestSubLabel =
    bestBand != null
      ? bestSkillLabel
        ? `Highest single test · ${bestSkillLabel}`
        : "Highest single test"
      : "Pending";

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut", delay: 0.05 }}
      className="grid grid-cols-2 lg:grid-cols-4 gap-4"
    >
      <StatCard
        label="Total attempts"
        value={totalAttempts}
        subLabel={attemptsSubLabel}
      />
      <StatCard
        label="Average band"
        value={avgBand != null ? formatBand(avgBand) : "—"}
        subLabel={avgBand != null ? bandDescriptor(avgBand) : "Pending"}
      />
      <StatCard
        label="Best test band"
        value={bestBand != null ? formatBand(bestBand) : "—"}
        subLabel={bestSubLabel}
      />
      <StatCard
        label="Tests this week"
        value={testsThisWeek}
        subLabel="Past 7 days"
      />
    </motion.section>
  );
}
