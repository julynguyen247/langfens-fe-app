"use client";

import Link from "next/link";
import { bandDescriptor, formatBand } from "@/lib/attemptDisplay";
import { formatProvenance } from "../_lib/utils";

export interface SkillBandCardProps {
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
  band: number | null;
  accuracy: number | null;
  testCount: number;
  ewmaMastery?: number | null;
  provenance?: string | null;
}

const SKILL_STYLE: Record<
  SkillBandCardProps["skill"],
  {
    surface: string;
    accentText: string;
    barClass: string;
  }
> = {
  READING: {
    surface:
      "bg-[var(--skill-reading-light)] border-[var(--skill-reading-border)] shadow-[0_3px_0_#93C5FD]",
    accentText: "text-[var(--skill-reading)]",
    barClass: "bg-[var(--skill-reading)]",
  },
  LISTENING: {
    surface:
      "bg-[var(--skill-listening-light)] border-[var(--skill-listening-border)] shadow-[0_3px_0_#5EEAD4]",
    accentText: "text-[var(--skill-listening)]",
    barClass: "bg-[var(--skill-listening)]",
  },
  WRITING: {
    surface:
      "bg-[var(--skill-writing-light)] border-[var(--skill-writing-border)] shadow-[0_3px_0_#FCD34D]",
    accentText: "text-[var(--skill-writing)]",
    barClass: "bg-[var(--skill-writing)]",
  },
  SPEAKING: {
    surface:
      "bg-[var(--skill-speaking-light)] border-[var(--skill-speaking-border)] shadow-[0_3px_0_#C4B5FD]",
    accentText: "text-[var(--skill-speaking)]",
    barClass: "bg-[var(--skill-speaking)]",
  },
};

function displaySkillName(skill: SkillBandCardProps["skill"]): string {
  return skill.charAt(0) + skill.slice(1).toLowerCase();
}

export function SkillBandCard({
  skill,
  band,
  accuracy,
  testCount,
  ewmaMastery,
  provenance,
}: SkillBandCardProps) {
  const palette = SKILL_STYLE[skill];
  const hasBand = band != null && Number.isFinite(band);
  const displayBand = hasBand ? formatBand(band as number) : "—";
  const descriptor = hasBand ? bandDescriptor(band as number) : "Pending";
  const pct = hasBand ? Math.max(0, Math.min(100, ((band as number) / 9) * 100)) : 0;

  const provenanceLabel = formatProvenance(provenance);

  return (
    <div className={`flex flex-col min-w-0 rounded-[16px] border-2 p-4 ${palette.surface}`}>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <p className={`text-sm font-bold ${palette.accentText}`}>
          {displaySkillName(skill)}
        </p>
        <p className="text-xs font-medium tabular-nums text-[#64748B] shrink-0">
          {testCount} {testCount === 1 ? "test" : "tests"}
        </p>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 mb-3">
        <span className={`text-3xl font-bold tabular-nums leading-none ${palette.accentText}`}>
          {displayBand}
        </span>
        <span className="text-xs font-medium text-[#64748B] leading-tight">
          {descriptor}
        </span>
      </div>

      <div
        className="duo-progress-track w-full mb-2.5 bg-white/90"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={9}
        aria-valuenow={hasBand ? Number((band as number).toFixed(1)) : 0}
        aria-label={`${displaySkillName(skill)} band score`}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 duo-progress-shine ${palette.barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {accuracy != null && Number.isFinite(accuracy) && (
        <p className="text-xs text-[#64748B]">
          <span className={`font-bold tabular-nums ${palette.accentText}`}>
            {Math.round(accuracy)}%
          </span>{" "}
          accuracy
        </p>
      )}
      {ewmaMastery != null && Number.isFinite(ewmaMastery) && (
        <p
          className="text-xs text-[#64748B]"
          title="Weighted toward your most recent practice sessions"
        >
          <span className={`font-bold tabular-nums ${palette.accentText}`}>
            {Math.round(ewmaMastery * 100)}%
          </span>{" "}
          Recent mastery
        </p>
      )}
      {provenanceLabel && (
        <p className="mt-1 text-[11px] font-semibold text-[#64748B] leading-snug break-words" title={provenanceLabel}>
          Source: {provenanceLabel}
        </p>
      )}
      <div className="mt-auto pt-3">
        <Link
          href={`/practice/${skill.toLowerCase()}`}
          className={`inline-flex items-center gap-1 text-xs font-bold hover:underline rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${palette.accentText}`}
        >
          Practice {displaySkillName(skill)} &rarr;
        </Link>
      </div>
    </div>
  );
}
