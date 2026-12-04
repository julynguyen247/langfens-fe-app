'use client';

import { motion, useReducedMotion } from 'framer-motion';

const SKILL_COLORS: Record<string, string> = {
  READING: 'var(--skill-reading)',
  LISTENING: 'var(--skill-listening)',
  WRITING: 'var(--skill-writing)',
  SPEAKING: 'var(--skill-speaking)',
};

interface SkillProgressBarProps {
  skill: string;
  score: number; // 0-9 for IELTS band
  maxScore?: number; // default 9
  animate?: boolean;
  delay?: number; // seconds
  // Optional override for color lookup so the displayed label can differ from
  // the palette key (e.g. writing criteria reusing the four skill colors).
  colorKey?: string;
}

export function SkillProgressBar({
  skill,
  score,
  maxScore = 9,
  animate: shouldAnimate = true,
  delay = 0,
  colorKey,
}: SkillProgressBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const color = SKILL_COLORS[(colorKey ?? skill).toUpperCase()] ?? 'var(--primary)';
  const shouldSkipAnimation = prefersReducedMotion || !shouldAnimate;
  const percentage = Math.min((score / maxScore) * 100, 100);

  const formattedLabel = skill
    ? skill.charAt(0).toUpperCase() +
      (skill === skill.toUpperCase() ? skill.slice(1).toLowerCase() : skill.slice(1))
    : '';

  return (
    <div className="flex items-center gap-3">
      <span
        className="w-28 text-sm font-semibold shrink-0 truncate"
        style={{ color }}
      >
        {formattedLabel}
      </span>
      <div className="flex-1 h-3.5 rounded-full border border-[#E2E8F0] bg-[#E2E8F0]/80 overflow-hidden">
        <motion.div
          className="h-full rounded-full duo-progress-shine"
          style={{ backgroundColor: color }}
          initial={shouldSkipAnimation ? { width: `${percentage}%` } : { width: 0 }}
          animate={{ width: `${percentage}%` }}
          transition={shouldSkipAnimation ? { duration: 0 } : { duration: 0.8, ease: 'easeOut', delay }}
        />
      </div>
      <span className="w-10 text-sm font-bold text-right shrink-0 font-sans tabular-nums text-[#0F172A]">
        {score.toFixed(1)}
      </span>
    </div>
  );
}
