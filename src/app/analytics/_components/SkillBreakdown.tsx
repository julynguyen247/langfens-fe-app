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
  const provBySkill = new Map(
    (predicted?.skillProvenance ?? []).map((p) => [p.skill.toUpperCase(), p])
  );

  const skills: SkillBandCardSkill[] = [
    {
      skill: "READING",
      band: predicted?.readingBand ?? provBySkill.get("READING")?.band ?? pickSkillNumber(skillScores, "reading"),
      testCount: pickSkillNumber(testsBySkill, "reading") ?? 0,
      ewmaMastery: provBySkill.get("READING")?.ewmaMastery ?? null,
      provenance: provBySkill.get("READING")?.scorerProvenance ?? null,
    },
    {
      skill: "LISTENING",
      band: predicted?.listeningBand ?? provBySkill.get("LISTENING")?.band ?? pickSkillNumber(skillScores, "listening"),
      testCount: pickSkillNumber(testsBySkill, "listening") ?? 0,
      ewmaMastery: provBySkill.get("LISTENING")?.ewmaMastery ?? null,
      provenance: provBySkill.get("LISTENING")?.scorerProvenance ?? null,
    },
    {
      skill: "WRITING",
      band: predicted?.writingBand ?? provBySkill.get("WRITING")?.band ?? pickSkillNumber(skillScores, "writing"),
      testCount: pickSkillNumber(testsBySkill, "writing") ?? 0,
      ewmaMastery: provBySkill.get("WRITING")?.ewmaMastery ?? null,
      provenance: provBySkill.get("WRITING")?.scorerProvenance ?? null,
    },
    {
      skill: "SPEAKING",
      band: predicted?.speakingBand ?? provBySkill.get("SPEAKING")?.band ?? pickSkillNumber(skillScores, "speaking"),
      testCount: pickSkillNumber(testsBySkill, "speaking") ?? 0,
      ewmaMastery: provBySkill.get("SPEAKING")?.ewmaMastery ?? null,
      provenance: provBySkill.get("SPEAKING")?.scorerProvenance ?? null,
    },
  ];

  const placementCount = pickSkillNumber(testsBySkill, "placement") ?? 0;

  return (
    <section className={CARD_CLASS}>
      <div className="mb-4">
        <h2 className="text-base font-bold text-[#0F172A]">
          Skill band breakdown
        </h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          {placementCount > 0
            ? `Your estimated IELTS band per skill (plus ${placementCount} placement ${placementCount === 1 ? "test" : "tests"} in overall prediction).`
            : "Your estimated IELTS band per skill."}
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {skills.map((s) => (
          <SkillBandCard
            key={s.skill}
            skill={s.skill}
            band={s.band}
            accuracy={null}
            testCount={s.testCount}
            ewmaMastery={s.ewmaMastery}
            provenance={s.provenance}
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
  ewmaMastery?: number | null;
  provenance?: string | null;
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
