"use client";

import { SkillBandCard } from "./SkillBandCard";
import {
  type AnalyticsSummary,
  type PredictedBandData,
} from "../_lib/utils";
import { CARD_CLASS } from "../_lib/presentation";

export function SkillBreakdown({
  summary,
  predicted,
}: {
  summary: AnalyticsSummary;
  predicted?: PredictedBandData | null;
}) {
  const skillScores = summary.skillScores ?? {};
  const testsBySkill = summary.testsBySkill ?? {};

  const skills: SkillBandCardSkill[] = [
    {
      skill: "READING",
      band: predicted?.readingBand ?? pickSkillNumber(skillScores, "reading"),
      testCount: pickSkillNumber(testsBySkill, "reading") ?? 0,
    },
    {
      skill: "LISTENING",
      band: predicted?.listeningBand ?? pickSkillNumber(skillScores, "listening"),
      testCount: pickSkillNumber(testsBySkill, "listening") ?? 0,
    },
    {
      skill: "WRITING",
      band: predicted?.writingBand ?? pickSkillNumber(skillScores, "writing"),
      testCount: pickSkillNumber(testsBySkill, "writing") ?? 0,
    },
    {
      skill: "SPEAKING",
      band: predicted?.speakingBand ?? pickSkillNumber(skillScores, "speaking"),
      testCount: pickSkillNumber(testsBySkill, "speaking") ?? 0,
    },
  ];

  return (
    <section className={CARD_CLASS}>
      <div className="mb-4">
        <h2 className="text-base font-bold text-[#0F172A]">
          Skill band breakdown
        </h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Your estimated IELTS band per skill.
        </p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {skills.map((s) => (
          <SkillBandCard
            key={s.skill}
            skill={s.skill}
            band={s.band}
            accuracy={null}
            testCount={s.testCount}
          />
        ))}
      </div>
    </section>
  );
}

interface SkillBandCardSkill {
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
  band: number | null;
  testCount: number;
}

function numberOrNull(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return null;
}

function pickSkillNumber(
  map: Record<string, number>,
  lowerKey: string,
): number | null {
  const titleKey = lowerKey.charAt(0).toUpperCase() + lowerKey.slice(1);
  const upperKey = lowerKey.toUpperCase();
  return (
    numberOrNull(map[lowerKey]) ??
    numberOrNull(map[titleKey]) ??
    numberOrNull(map[upperKey])
  );
}
