'use client';

import { motion, useReducedMotion } from 'framer-motion';

interface TodayGoalProps {
  currentXP: number;
  dailyTarget: number;
}

export function TodayGoal({ currentXP, dailyTarget }: TodayGoalProps) {
  const prefersReducedMotion = useReducedMotion();
  const progress =
    dailyTarget > 0 ? Math.min((currentXP / dailyTarget) * 100, 100) : 0;
  const remainingXP = Math.max(dailyTarget - currentXP, 0);
  const isGoalReached = currentXP >= dailyTarget;

  const getMotivationalMessage = () => {
    if (progress === 0) return "Let's get started!";
    if (progress < 25) return "Let's get started!";
    if (progress < 50) return 'Great start! Keep going!';
    if (progress < 75) return "You're on fire!";
    if (progress < 100) return 'Almost there!';
    return 'Goal reached! Amazing!';
  };

  const milestones = [
    { position: 25, label: '25%' },
    { position: 50, label: '50%' },
    { position: 75, label: '75%' },
    { position: 100, label: '100%' },
  ];

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="duo-card p-6"
    >
      {/* Header */}
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#0F172A]">Daily Goal</h2>
        <div className="flex items-center gap-2">
          <span className="rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] px-3 py-0.5 text-xs font-extrabold text-[#B45309] shadow-[0_2px_0_#FDE68A] tabular-nums">
            {currentXP} / {dailyTarget} XP
          </span>
          <span
            className={`rounded-full border-2 px-3 py-0.5 text-xs font-extrabold tabular-nums ${
              isGoalReached
                ? 'border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#86EFAC]'
                : 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]'
            }`}
          >
            {Math.round(progress)}%
          </span>
        </div>
      </div>

      {/* Progress Bar with Milestones */}
      <div className="mb-4">
        {/* Track */}
        <div className="duo-progress-track relative">
          {/* Fill */}
          <motion.div
            className={`duo-progress-shine h-full rounded-full ${
              isGoalReached
                ? 'bg-[#58CC02]'
                : 'bg-[#FF9600]'
            }`}
            initial={
              prefersReducedMotion ? { width: `${progress}%` } : { width: 0 }
            }
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          />

          {/* Milestone markers (25, 50, 75) */}
          {milestones.slice(0, 3).map((milestone) => (
            <div
              key={milestone.position}
              className="absolute top-0 bottom-0 flex items-center"
              style={{ left: `${milestone.position}%` }}
            >
              <div
                className={`h-full w-0.5 ${
                  progress >= milestone.position
                    ? 'bg-white/60'
                    : 'bg-[#CBD5E1]'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Milestone labels */}
        <div className="relative h-4 mt-1.5">
          {milestones.map((milestone) =>
            milestone.position === 100 ? (
              <span
                key={milestone.position}
                className={`absolute top-0 right-0 translate-x-0 inline-flex items-center text-[11px] font-bold ${
                  isGoalReached ? 'text-[#15803D]' : 'text-[#64748B]'
                }`}
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                <span className="sr-only">100%</span>
              </span>
            ) : (
              <span
                key={milestone.position}
                className="absolute top-0 -translate-x-1/2 text-[11px] font-semibold text-[#64748B] tabular-nums"
                style={{ left: `${milestone.position}%` }}
              >
                {milestone.label}
              </span>
            )
          )}
        </div>
      </div>

      {/* Motivational Message */}
      <p
        className={`mb-2 text-center text-sm font-bold ${
          isGoalReached ? 'text-[#15803D]' : 'text-[#B45309]'
        }`}
      >
        {getMotivationalMessage()}
      </p>

      {/* XP Stats */}
      <div className="flex items-center justify-between text-sm">
        <div className="text-[#64748B]">
          {isGoalReached ? (
            <span className="font-semibold text-[#15803D]">Great job today!</span>
          ) : (
            <span>
              <span className="font-extrabold text-[#0F172A] tabular-nums">
                {remainingXP}
              </span>{' '}
              XP to go
            </span>
          )}
        </div>
        <div className="text-[#64748B] tabular-nums">
          <span className="font-extrabold text-[#0F172A]">{currentXP}</span>
          <span className="mx-1">/</span>
          <span>{dailyTarget} XP</span>
        </div>
      </div>
    </motion.div>
  );
}
