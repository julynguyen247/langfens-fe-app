'use client';

import Link from 'next/link';
import { ProgressRing } from '@/components/ui/ProgressRing';

interface SkillProgressCardProps {
  skill: 'Reading' | 'Listening' | 'Writing' | 'Speaking';
  currentScore: number; // 0-9 IELTS band
  targetScore?: number; // default 7.0
}

const SKILL_CONFIG = {
  Reading: {
    ringColor: 'var(--skill-reading)',
    scoreText: 'text-[var(--skill-reading)]',
    badgeClass:
      'border-[var(--skill-reading-border)] bg-[var(--skill-reading-light)] text-[var(--skill-reading)] shadow-[0_2px_0_#DBEAFE]',
    label: 'Reading',
    href: '/practice/reading',
  },
  Listening: {
    ringColor: 'var(--skill-listening)',
    scoreText: 'text-[var(--skill-listening)]',
    badgeClass:
      'border-[var(--skill-listening-border)] bg-[var(--skill-listening-light)] text-[var(--skill-listening)] shadow-[0_2px_0_#CCFBF1]',
    label: 'Listening',
    href: '/practice/listening',
  },
  Writing: {
    ringColor: '#D97706',
    scoreText: 'text-[var(--skill-writing)]',
    badgeClass:
      'border-[var(--skill-writing-border)] bg-[var(--skill-writing-light)] text-[var(--skill-writing)] shadow-[0_2px_0_#FDE68A]',
    label: 'Writing',
    href: '/practice/writing',
  },
  Speaking: {
    ringColor: 'var(--skill-speaking)',
    scoreText: 'text-[var(--skill-speaking)]',
    badgeClass:
      'border-[var(--skill-speaking-border)] bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] shadow-[0_2px_0_#DDD6FE]',
    label: 'Speaking',
    href: '/practice/speaking',
  },
} as const;

export function SkillProgressCard({
  skill,
  currentScore,
  targetScore = 7.0,
}: SkillProgressCardProps) {
  const config = SKILL_CONFIG[skill];
  const progress =
    targetScore > 0 ? Math.min((currentScore / targetScore) * 100, 100) : 0;

  return (
    <Link
      href={config.href}
      className="duo-card-interactive group flex h-full w-full flex-col items-center justify-between gap-3 p-5 sm:p-6 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
    >
      {/* Progress Ring */}
      <ProgressRing
        progress={progress}
        size={96}
        strokeWidth={8}
        color={config.ringColor}
      >
        <div className="flex flex-col items-center">
          <span className={`text-2xl font-extrabold tabular-nums ${config.scoreText}`}>
            {currentScore > 0 ? currentScore.toFixed(1) : '—'}
          </span>
        </div>
      </ProgressRing>

      {/* Skill Badge */}
      <span
        className={`inline-flex items-center rounded-full border-2 px-3 py-0.5 text-xs font-extrabold ${config.badgeClass}`}
      >
        {config.label}
      </span>

      {/* Target Score & Progress */}
      <div className="space-y-0.5">
        <div className="text-xs font-semibold text-[#64748B]">
          Target:{' '}
          <span className={`font-extrabold tabular-nums ${config.scoreText}`}>
            {targetScore.toFixed(1)}
          </span>
        </div>
        <div className="text-xs text-[#64748B]">
          {progress >= 100 ? (
            <span className="font-bold text-[#15803D]">Goal reached!</span>
          ) : (
            <span className="font-medium tabular-nums">{Math.round(progress)}% to goal</span>
          )}
        </div>
      </div>
    </Link>
  );
}
