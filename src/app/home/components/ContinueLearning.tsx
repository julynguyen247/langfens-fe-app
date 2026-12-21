'use client';

import Link from 'next/link';
import { SkillBadge } from '@/components/ui/SkillBadge';

interface ContinueLearningProps {
  weakestSkill?: string;
  lastAttemptTitle?: string;
  lastAttemptSkill?: string;
  lastAttemptHref?: string;
}

const SKILL_TO_HREF: Record<string, string> = {
  Reading: '/practice/reading',
  Listening: '/practice/listening',
  Writing: '/practice/writing',
  Speaking: '/practice/speaking',
  Placement: '/practice',
};

export function ContinueLearning({
  weakestSkill,
  lastAttemptTitle,
  lastAttemptSkill,
  lastAttemptHref,
}: ContinueLearningProps) {
  const activeSkill = lastAttemptSkill || weakestSkill || 'Reading';

  const title = lastAttemptTitle
    ? lastAttemptTitle
    : weakestSkill
      ? `Improve your ${weakestSkill}`
      : 'Start practicing';

  const subtitle = lastAttemptTitle
    ? lastAttemptSkill === 'Placement'
      ? 'Pick up where you left off in your Placement Test'
      : `Pick up where you left off in ${lastAttemptSkill}`
    : weakestSkill
      ? `${weakestSkill} is your lowest average skill right now. Focus here for the biggest score jump.`
      : 'Choose a skill to begin your IELTS preparation.';

  const href = lastAttemptHref
    ? lastAttemptHref
    : weakestSkill
      ? SKILL_TO_HREF[weakestSkill] ?? '/practice/reading'
      : '/practice/reading';

  return (
    <section className="rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-4 sm:p-5 shadow-[0_4px_0_#BFDBFE]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-2">
            <SkillBadge skill={activeSkill} size="sm" />
            <span className="text-xs font-extrabold uppercase tracking-wide text-[#1D4ED8]">
              {lastAttemptTitle ? 'In Progress' : 'Recommended'}
            </span>
          </div>

          <h2 className="text-base font-extrabold text-[#0F172A] mb-1 line-clamp-2">
            {title}
          </h2>
          <p className="text-sm font-medium text-[#334155]">{subtitle}</p>
        </div>

        <Link
          href={href}
          className="duo-btn-primary inline-flex h-11 shrink-0 items-center justify-center gap-2 px-5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          <span>{lastAttemptTitle ? 'Continue' : 'Start Practice'}</span>
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </Link>
      </div>
    </section>
  );
}
