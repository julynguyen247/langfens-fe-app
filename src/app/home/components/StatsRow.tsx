'use client';

import { motion, useReducedMotion } from 'framer-motion';

interface StatsRowProps {
  totalAttempts: number;
  avgScore: number;
  totalStudyTimeMin: number;
  streak: number;
}

function formatTime(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

const STATS_CONFIG = [
  { key: 'tests', label: 'Tests Taken', suffix: '', accentClass: 'text-[#2563EB]' },
  { key: 'avg', label: 'Avg Score', suffix: '%', accentClass: 'text-[#15803D]' },
  { key: 'time', label: 'Study Time', suffix: '', accentClass: 'text-[#7C3AED]', isTime: true },
  { key: 'streak', label: 'Day Streak', suffix: 'd', accentClass: 'text-[#B45309]' },
];

function StatTile({
  label,
  value,
  suffix,
  accentClass,
  isTime,
  prefersReducedMotion,
  index,
}: {
  label: string;
  value: number;
  suffix: string;
  accentClass: string;
  isTime: boolean;
  prefersReducedMotion: boolean | null;
  index: number;
}) {
  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.06, ease: 'easeOut' }}
      className="duo-card flex min-w-0 flex-col items-center justify-center px-3 py-4 sm:px-3.5 sm:py-5 xl:px-4 xl:py-6 text-center"
    >
      <span className={`text-2xl lg:text-[22px] xl:text-3xl whitespace-nowrap font-extrabold tabular-nums ${accentClass}`}>
        {isTime ? formatTime(value) : value}
        {suffix && <span className="text-base font-bold">{suffix}</span>}
      </span>
      <span className="mt-1.5 text-xs font-bold text-[#64748B] text-center">
        {label}
      </span>
    </motion.div>
  );
}

export function StatsRow({
  totalAttempts,
  avgScore,
  totalStudyTimeMin,
  streak,
}: StatsRowProps) {
  const prefersReducedMotion = useReducedMotion();
  const values = [
    totalAttempts,
    Math.round(avgScore),
    totalStudyTimeMin,
    streak,
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      {STATS_CONFIG.map((stat, i) => (
        <StatTile
          key={stat.key}
          label={stat.label}
          value={values[i]}
          suffix={stat.suffix}
          accentClass={stat.accentClass}
          isTime={stat.isTime ?? false}
          prefersReducedMotion={prefersReducedMotion}
          index={i}
        />
      ))}
    </div>
  );
}
