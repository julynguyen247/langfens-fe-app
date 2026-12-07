'use client';

import { motion, useReducedMotion } from 'framer-motion';

interface StreakCalendarProps {
  days: { date: string; count: number }[];
  streak: number;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function toLocalDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isoToLocalDateKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  return toLocalDateKey(parsed);
}

function cellFillClass(count: number, maxCount: number): string {
  if (count <= 0) return 'bg-[#E2E8F0]';
  const ratio = count / maxCount;
  if (ratio <= 0.2) return 'bg-[#DCFCE7] border border-[#BBF7D0]';
  if (ratio <= 0.4) return 'bg-[#BBF7D0] border border-[#86EFAC]';
  if (ratio <= 0.6) return 'bg-[#86EFAC] border border-[#4ADE80]';
  if (ratio <= 0.8) return 'bg-[#4ADE80] border border-[#22C55E]';
  return 'bg-[#58CC02] border border-[#46A302]';
}

export function StreakCalendar({ days, streak }: StreakCalendarProps) {
  const prefersReducedMotion = useReducedMotion();
  const today = new Date();
  const monthLabel = today.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const countByDate = new Map<string, number>();
  for (const d of days) {
    const key = isoToLocalDateKey(d.date);
    if (!key) continue;
    countByDate.set(key, (countByDate.get(key) ?? 0) + d.count);
  }
  const maxCount = Math.max(...countByDate.values(), 1);

  // Last 35 local days ending today, padded on the left so every date sits under its true M..S weekday column
  const startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 34);
  const leadingEmpty = (startDate.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const cells: { date: string; count: number; isToday: boolean }[] = [];
  for (let i = 0; i < 35; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const dateKey = toLocalDateKey(d);
    cells.push({
      date: dateKey,
      count: countByDate.get(dateKey) ?? 0,
      isToday: i === 34,
    });
  }

  return (
    <motion.section
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.1 }}
      className="duo-card p-5"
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
      <p className="mb-3 text-xs font-semibold text-[#64748B]">{monthLabel}</p>
      <div className="mx-auto w-full max-w-[260px] px-0.5 py-0.5">
        <div className="mb-1 grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS.map((label, idx) => (
            <span
              key={`${label}-${idx}`}
              className="text-[11px] font-semibold text-[#64748B]"
            >
              {label}
            </span>
          ))}
        </div>
        <div className="grid w-full grid-cols-7 gap-1.5">
          {Array.from({ length: leadingEmpty }).map((_, idx) => (
            <div key={`pad-${idx}`} aria-hidden="true" className="aspect-square w-full" />
          ))}
          {cells.map((cell) => (
            <div
              key={cell.date}
              data-date={cell.date}
              title={`${cell.date}: ${cell.count} activities`}
              className={`aspect-square w-full rounded-[8px] transition-colors ${cellFillClass(
                cell.count,
                maxCount
              )} ${cell.isToday ? 'ring-2 ring-[#FF9600] ring-offset-1' : ''}`}
            />
          ))}
        </div>
      </div>
    </motion.section>
  );
}
