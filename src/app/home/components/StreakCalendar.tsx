'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ActivityCalendar } from '@/components/ui/ActivityCalendar';

interface StreakCalendarProps {
  days: { date: string; count: number }[];
  streak: number;
}

export function StreakCalendar({ days, streak }: StreakCalendarProps) {
  const prefersReducedMotion = useReducedMotion();
  const monthLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <motion.section
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.1 }}
      className="duo-card p-6"
    >
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-base font-extrabold text-[#0F172A]">Streak</h2>
        <div
          className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-0.5 font-extrabold ${
            streak > 0
              ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] shadow-[0_2px_0_#FDE68A]'
              : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#475569] shadow-[0_2px_0_#E2E8F0]'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`h-3.5 w-3.5 ${streak > 0 ? 'text-[#FF9600]' : 'text-[#94A3B8]'}`}
            aria-hidden="true"
          >
            <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />
          </svg>
          <span className="text-sm font-extrabold tabular-nums">
            {streak}
          </span>
        </div>
      </div>
      <p className="mb-4 text-xs font-semibold text-[#64748B]">{monthLabel}</p>
      <ActivityCalendar days={days} compact />
    </motion.section>
  );
}
