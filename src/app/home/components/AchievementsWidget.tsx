"use client";

import Link from "next/link";

interface Achievement {
  id: string;
  title: string;
  description?: string;
  progress: number; // 0-100
  unlocked: boolean;
}

interface AchievementsWidgetProps {
  achievements: Achievement[];
}

export function AchievementsWidget({ achievements }: AchievementsWidgetProps) {
  const unlocked = achievements.filter((a) => a.unlocked);
  const inProgress = achievements.filter((a) => !a.unlocked);

  const closestToUnlock = [...inProgress].sort(
    (a, b) => b.progress - a.progress
  );

  const displayInProgress = closestToUnlock.slice(0, 2);
  const displayUnlocked = unlocked.slice(0, 1);
  const hasItems = displayInProgress.length + displayUnlocked.length > 0;

  return (
    <section className="duo-card p-5">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-extrabold text-[#0F172A]">Achievements</h2>
        <Link
          href="/achievements"
          className="text-sm font-bold text-[#7C3AED] transition-colors hover:text-[#6D28D9]"
        >
          View All
        </Link>
      </div>

      {!hasItems ? (
        <div className="rounded-[14px] border-2 border-[#C4B5FD] bg-[#F5F3FF] p-4 text-center shadow-[0_3px_0_#DDD6FE]">
          <p className="text-xs font-bold text-[#7C3AED]">
            Start practicing to track milestones and unlock achievement badges.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {displayInProgress.map((achievement) => (
            <InProgressAchievement
              key={achievement.id}
              achievement={achievement}
            />
          ))}
          {displayUnlocked.map((achievement) => (
            <UnlockedAchievement
              key={achievement.id}
              achievement={achievement}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function InProgressAchievement({ achievement }: { achievement: Achievement }) {
  return (
    <div className="rounded-[14px] border-2 border-[#DDD6FE] bg-[#F5F3FF]/60 p-3 shadow-[0_2px_0_#EDE9FE]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="truncate text-sm font-bold text-[#0F172A]">
          {achievement.title}
        </span>
        <span className="shrink-0 text-xs font-extrabold text-[#7C3AED] tabular-nums">
          {achievement.progress}%
        </span>
      </div>
      <div className="duo-progress-track h-2.5">
        <div
          className="duo-progress-shine h-full rounded-full bg-[#A855F7] transition-all duration-500"
          style={{ width: `${achievement.progress}%` }}
        />
      </div>
    </div>
  );
}

function UnlockedAchievement({ achievement }: { achievement: Achievement }) {
  return (
    <div className="rounded-[14px] border-2 border-[#C4B5FD] bg-[#F5F3FF] p-3 text-[#7C3AED] shadow-[0_3px_0_#DDD6FE]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#7C3AED] bg-[#A855F7] text-white shadow-[0_2px_0_#7C3AED]">
            <svg
              className="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" />
            </svg>
          </div>
          <span className="truncate text-sm font-bold text-[#0F172A]">
            {achievement.title}
          </span>
        </div>
        <span className="shrink-0 rounded-full border-2 border-[#C4B5FD] bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#7C3AED]">
          Unlocked
        </span>
      </div>
    </div>
  );
}
