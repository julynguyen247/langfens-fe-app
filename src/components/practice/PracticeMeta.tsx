"use client";

import type { SkillId } from "./colors";

type PracticeMetaProps = {
  skill: SkillId;
  durationMin?: number;
  passages?: number;
  sections?: number;
  totalQuestions?: number;
};

function ClockIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function StackIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="5" rx="1.5" />
      <rect x="3" y="10" width="18" height="5" rx="1.5" />
      <rect x="3" y="17" width="18" height="4" rx="1.5" />
    </svg>
  );
}

function QuestionIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.5-2.5 2-2.5 3.5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}

const chipBase =
  "inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] " +
  "bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#475569] tabular-nums";

export function PracticeMeta({
  skill,
  durationMin,
  passages,
  sections,
  totalQuestions,
}: PracticeMetaProps) {
  const hasDuration = typeof durationMin === "number" && durationMin >= 1;
  const hasPassages = typeof passages === "number" && passages >= 1;
  const hasSections = typeof sections === "number" && sections >= 1;
  const hasTotal = typeof totalQuestions === "number" && totalQuestions >= 1;

  if (!hasDuration && !hasPassages && !hasSections && !hasTotal) return null;

  const stackValue =
    skill === "reading"
      ? hasPassages
        ? passages
        : undefined
      : hasSections
        ? sections
        : undefined;
  const stackLabel = skill === "reading" ? "passages" : "sections";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {hasDuration && (
        <span className={chipBase}>
          <ClockIcon />
          <span>
            <strong className="font-semibold text-[#0F172A]">
              {durationMin}
            </strong>{" "}
            min
          </span>
        </span>
      )}

      {typeof stackValue === "number" && (
        <span className={chipBase}>
          <StackIcon />
          <span>
            <strong className="font-semibold text-[#0F172A]">
              {stackValue}
            </strong>{" "}
            {stackLabel}
          </span>
        </span>
      )}

      {hasTotal && (
        <span className={chipBase}>
          <QuestionIcon />
          <span>
            <strong className="font-semibold text-[#0F172A]">
              {totalQuestions}
            </strong>{" "}
            questions
          </span>
        </span>
      )}
    </div>
  );
}
