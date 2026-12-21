'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ProgressRing } from '@/components/ui/ProgressRing';
import PenguinLottie from '@/components/PenguinLottie';

interface HeroDashboardProps {
  userName: string;
  streak: number;
  level: number;
  currentXP: number;
  dailyTarget: number;
  totalXP?: number;
  nextLevelXP?: number;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getMotivationalText(progress: number): string {
  if (progress >= 100) return "Amazing! You've reached your goal!";
  if (progress >= 75) return 'Almost there! Keep it up!';
  if (progress >= 50) return "You're on fire! Great progress!";
  if (progress >= 25) return 'Great start! Keep going!';
  return "Let's get started!";
}

function getPenguinMessage(progress: number): string {
  if (progress >= 100) return "Goal reached! You're amazing!";
  if (progress >= 75) return 'So close! You can do it!';
  if (progress >= 50) return 'Looking good! Keep it up!';
  if (progress >= 25) return "Good progress! Let's go!";
  return "Ready to learn? Let's begin!";
}

function FlameIcon() {
  return (
    <svg
      className="h-4 w-4 text-[#FF9600]"
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4" />
    </svg>
  );
}

function BouncingPenguin({ className }: { className?: string }) {
  const [isBouncing, setIsBouncing] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion) return;

    const interval = setInterval(() => {
      setIsBouncing(true);
      setTimeout(() => setIsBouncing(false), 600);
    }, 3000);

    return () => clearInterval(interval);
  }, [prefersReducedMotion]);

  return (
    <motion.div
      animate={isBouncing ? { y: [0, -10, 0] } : { y: 0 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
      className="relative"
    >
      <PenguinLottie className={className} />
    </motion.div>
  );
}

export function HeroDashboard({
  userName,
  streak,
  level,
  currentXP,
  dailyTarget,
  totalXP,
  nextLevelXP,
}: HeroDashboardProps) {
  const prefersReducedMotion = useReducedMotion();
  const xpProgress =
    dailyTarget > 0 ? Math.min((currentXP / dailyTarget) * 100, 100) : 0;
  const xpRemaining = Math.max(dailyTarget - currentXP, 0);
  const xpToNextLevel =
    typeof nextLevelXP === 'number' && nextLevelXP > 0
      ? Math.max(nextLevelXP - (totalXP ?? 0), 0)
      : null;

  const isGoalMet = xpProgress >= 100;

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="duo-card relative overflow-hidden rounded-[22px] border-2 border-[#BFDBFE] bg-gradient-to-br from-white via-[#F8FBFF] to-[#EFF6FF] p-4 sm:p-6 shadow-[0_5px_0_#DBEAFE]"
    >
      <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
        {/* Left: Greeting + Info */}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#2563EB] mb-1">
            {getGreeting()}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] leading-tight">
            {userName}
            <span className="text-[#2563EB]">!</span>
          </h1>
          <p className="mt-1.5 text-sm font-medium text-[#475569] max-w-md">
            {getMotivationalText(xpProgress)}
          </p>

          {/* Badges row */}
          <div className="mt-3 sm:mt-4 flex flex-wrap items-center gap-2.5">
            {streak > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] px-3 py-1 shadow-[0_2px_0_#FDE68A]">
                <FlameIcon />
                <span className="text-sm font-extrabold text-[#B45309] tabular-nums">
                  {streak}
                </span>
                <span className="text-xs font-bold text-[#92400E]">
                  day streak
                </span>
              </div>
            )}

            {level > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-3 py-1 text-white shadow-[0_2px_0_#1E40AF]">
                <span className="text-xs font-bold">Lv.</span>
                <span className="text-sm font-extrabold tabular-nums">{level}</span>
              </div>
            )}

            {xpToNextLevel !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#BFDBFE] bg-white px-3 py-1 text-[#1E40AF] shadow-[0_2px_0_#DBEAFE]">
                <span className="text-xs font-extrabold tabular-nums">
                  {xpToNextLevel} XP
                </span>
                <span className="text-xs font-semibold text-[#475569]">
                  to next level
                </span>
              </div>
            )}
          </div>

          {/* Daily progress text */}
          <p className="mt-3 sm:mt-4 text-sm text-[#475569]">
            {isGoalMet ? (
              <span className="font-bold text-[#15803D]">
                Target reached! Great work!
              </span>
            ) : (
              <>
                <span className="font-bold text-[#0F172A] tabular-nums">
                  {xpRemaining} XP
                </span>{' '}
                left to reach your daily goal.
              </>
            )}
          </p>
        </div>

        {/* Right: XP Ring + Penguin */}
        <div className="flex flex-nowrap items-center justify-center gap-3 sm:gap-6 shrink-0">
          <motion.div
            initial={
              prefersReducedMotion ? { scale: 1 } : { scale: 0.9, opacity: 0 }
            }
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.15, ease: 'easeOut' }}
            className="flex flex-col items-center"
          >
            <ProgressRing
              progress={xpProgress}
              size={120}
              strokeWidth={10}
              color={isGoalMet ? '#58CC02' : '#FF9600'}
            >
              <div className="flex flex-col items-center">
                <span
                  className={`text-2xl font-extrabold tabular-nums ${
                    isGoalMet ? 'text-[#15803D]' : 'text-[#B45309]'
                  }`}
                >
                  {currentXP}
                </span>
                <span className="text-xs font-semibold text-[#64748B] tabular-nums">
                  / {dailyTarget} XP
                </span>
              </div>
            </ProgressRing>
            <div
              className={`mt-2 whitespace-nowrap rounded-full border-2 px-3 py-0.5 ${
                isGoalMet
                  ? 'border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#86EFAC]'
                  : 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] shadow-[0_2px_0_#FDE68A]'
              }`}
            >
              <span className="text-[11px] font-extrabold">
                Daily Goal
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={
              prefersReducedMotion ? {} : { scale: 0.9, opacity: 0 }
            }
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.25, ease: 'easeOut' }}
            className="flex flex-col items-center gap-2"
          >
            <BouncingPenguin className="w-20 h-20 sm:w-24 sm:h-24" />
            <div className="max-w-[132px] rounded-[14px] border-2 border-[#E2E8F0] bg-white px-2.5 py-1 shadow-[0_3px_0_#E2E8F0]">
              <p className="text-[11px] font-bold text-center text-[#334155] leading-snug">
                {getPenguinMessage(xpProgress)}
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
