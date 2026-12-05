"use client";

import Link from "next/link";
import { SKILL_THEMES, type SkillId } from "./colors";

type PracticePromoBannerProps = {
  skill: SkillId;
};

export function PracticePromoBanner({ skill }: PracticePromoBannerProps) {
  const theme = SKILL_THEMES[skill];

  return (
    <div
      className={`mb-5 flex flex-col items-start justify-between gap-4 rounded-[20px] border-2 bg-white px-5 py-4 sm:flex-row sm:items-center ${theme.activeCardBorder} ${theme.activeCardShadow}`}
    >
      <div className="flex items-center gap-4 min-w-0">
        {/* 3D Tactile Mascot / Target Emblem */}
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border-2 ${theme.activeCardBorder} ${theme.activeTabBg} ${theme.accentText} shadow-[0_3px_0_rgba(15,23,42,0.08)]`}
          aria-hidden="true"
        >
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="5" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          </svg>
        </div>

        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-1.5 text-base sm:text-[17px] font-extrabold leading-snug text-[#0F172A]">
            <span>Master</span>
            <span className="inline-flex items-center rounded-[8px] border-2 border-[#15803D] bg-[#16A34A] px-2 py-0.5 text-xs sm:text-[13px] font-extrabold text-white shadow-[0_2px_0_#15803D]">
              Every Format
            </span>
            <span>in IELTS {theme.label} with Langfens!</span>
          </h1>
          <p className="mt-1 text-xs sm:text-[13.5px] font-semibold text-[#64748B]">
            Set your current band, target score, and exam date to unlock a personalized daily study plan for free.
          </p>
        </div>
      </div>

      <Link
        href="/study-plan"
        className="duo-btn-primary inline-flex h-10 shrink-0 items-center justify-center rounded-full px-5 text-[13.5px] font-extrabold whitespace-nowrap"
      >
        Create Study Plan
      </Link>
    </div>
  );
}
