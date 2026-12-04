"use client";

import { SkillBadge } from "@/components/ui/SkillBadge";
import type { SkillId } from "./colors";

type PracticePageHeaderProps = {
  skill: SkillId;
  title: string;
  description: string;
};

const SKILL_CANON: Record<SkillId, { label: string }[]> = {
  reading: [
    { label: "60 minutes" },
    { label: "3 passages" },
    { label: "40 questions" },
    { label: "Band 4.0–9.0" },
  ],
  listening: [
    { label: "30 min audio + review" },
    { label: "4 sections" },
    { label: "40 questions" },
    { label: "Band 4.0–9.0" },
  ],
  writing: [
    { label: "60 minutes" },
    { label: "Task 1 + Task 2" },
    { label: "Band 4.0–9.0" },
  ],
  speaking: [
    { label: "11–14 minutes" },
    { label: "3 parts" },
    { label: "Band 4.0–9.0" },
  ],
};

export function PracticePageHeader({
  skill,
  title,
  description,
}: PracticePageHeaderProps) {
  const pills = SKILL_CANON[skill] ?? [];

  return (
    <div className="mb-6">
      <div className="mb-2.5 flex items-center gap-2.5">
        <SkillBadge skill={skill} size="sm" />
        <span className="text-xs font-semibold text-[#64748B]">
          Practice Board
        </span>
      </div>

      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mb-1">
        {title}
      </h1>
      <p className="text-sm font-normal text-[#64748B]">{description}</p>

      {pills.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {pills.map((pill) => (
            <span
              key={pill.label}
              className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-medium text-[#475569] tabular-nums"
            >
              {pill.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
