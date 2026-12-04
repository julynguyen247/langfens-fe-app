"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { getAchievements } from "@/services/gamification";

type Achievement = {
  id: string;
  slug: string;
  title: string;
  description: string;
  iconUrl?: string;
  category: string;
  tier: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
  requiredValue: number;
  xpReward: number;
  isUnlocked: boolean;
  unlockedAt?: string;
};

const TIER_STYLES: Record<
  Achievement["tier"],
  { pill: string; iconBg: string; iconText: string; iconBorder: string; cardAccent: string }
> = {
  COMMON: {
    pill: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
    iconBg: "bg-[#EFF6FF] shadow-[0_3px_0_#BFDBFE]",
    iconText: "text-[#2563EB]",
    iconBorder: "border-[#93C5FD]",
    cardAccent: "",
  },
  RARE: {
    pill: "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]",
    iconBg: "bg-[#2563EB] shadow-[0_3px_0_#1D4ED8]",
    iconText: "text-white",
    iconBorder: "border-[#1D4ED8]",
    cardAccent: "!border-[#93C5FD] !shadow-[0_4px_0_#BFDBFE]",
  },
  EPIC: {
    pill: "bg-[#F5F3FF] text-[#7C3AED] border-[#C4B5FD]",
    iconBg: "bg-[#7C3AED] shadow-[0_3px_0_#5B21B6]",
    iconText: "text-white",
    iconBorder: "border-[#5B21B6]",
    cardAccent: "!border-[#C4B5FD] !shadow-[0_4px_0_#DDD6FE]",
  },
  LEGENDARY: {
    pill: "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]",
    iconBg: "bg-[#D97706] shadow-[0_3px_0_#B45309]",
    iconText: "text-white",
    iconBorder: "border-[#B45309]",
    cardAccent: "!border-[#FCD34D] !shadow-[0_4px_0_#FDE68A]",
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  GENERAL: "General",
  STREAK: "Streak",
  TEST: "Tests",
  VOCABULARY: "Vocabulary",
  COURSE: "Courses",
};

function formatCategoryLabel(category: string): string {
  if (category === "all") return "All";
  const key = category.toUpperCase().trim();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  return category
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

const TIER_LABELS: Record<Achievement["tier"], string> = {
  COMMON: "Common",
  RARE: "Rare",
  EPIC: "Epic",
  LEGENDARY: "Legendary",
};

function normalizeTier(raw: unknown): Achievement["tier"] {
  const upper = typeof raw === "string" ? raw.toUpperCase() : "";
  if (upper === "RARE" || upper === "EPIC" || upper === "LEGENDARY") return upper;
  return "COMMON";
}

function TrophyIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export default function AchievementsPage() {
  const router = useRouter();
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    loadAchievements();
  }, []);

  async function loadAchievements() {
    setLoading(true);
    setError(null);
    try {
      const res = await getAchievements();
      const data = (res as any)?.data?.data ?? (res as any)?.data ?? [];
      setAchievements(
        Array.isArray(data)
          ? data.map((a: any, idx: number) => ({
              id: String(a.id ?? a.achievementId ?? idx),
              slug: String(a.slug ?? ""),
              title: String(a.title ?? a.name ?? "Achievement"),
              description: String(a.description ?? ""),
              iconUrl: a.iconUrl,
              category: String(a.category ?? "GENERAL"),
              tier: normalizeTier(a.tier),
              requiredValue: Number(a.requiredValue ?? 0),
              xpReward: Number(a.xpReward ?? 0),
              isUnlocked: Boolean(a.isUnlocked ?? a.unlocked),
              unlockedAt: a.unlockedAt,
            }))
          : []
      );
    } catch {
      setError("Could not load achievements right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const categories = ["all", ...new Set(achievements.map((a) => a.category))];
  const filteredAchievements =
    filter === "all"
      ? achievements
      : achievements.filter((a) => a.category === filter);

  const unlockedCount = achievements.filter((a) => a.isUnlocked).length;
  const totalCount = achievements.length;
  const completionPct = Math.round((unlockedCount / Math.max(totalCount, 1)) * 100);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonAchievements />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => router.push("/profile")}
            className="duo-btn-secondary inline-flex h-10 items-center gap-1.5 px-4 text-sm cursor-pointer"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
            Back
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              Achievement Collection
            </h1>
            <p className="mt-0.5 text-sm font-normal text-[#64748B]">
              Unlocked{" "}
              <span className="font-semibold tabular-nums text-[#0F172A]">
                {unlockedCount}/{totalCount}
              </span>{" "}
              badges
            </p>
          </div>
        </div>
      </motion.div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="duo-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 !border-[#FDA4AF] !bg-[#FFF1F2] !shadow-[0_4px_0_#FECDD3] p-5"
        >
          <p className="text-sm font-bold text-[#B91C1C]">{error}</p>
          <button
            type="button"
            onClick={loadAchievements}
            className="duo-btn-primary h-9 px-4 text-xs shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Progress Bar */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="duo-card p-5 sm:p-6"
      >
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-sm font-bold text-[#334155]">
            Collection Progress
          </span>
          <span className="text-sm font-bold tabular-nums text-[#15803D]">
            {completionPct}%
          </span>
        </div>
        <div className="duo-progress-track">
          <motion.div
            initial={{ width: 0 }}
            animate={{
              width: `${(unlockedCount / Math.max(totalCount, 1)) * 100}%`,
            }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            className="h-full bg-[#58CC02] rounded-full duo-progress-shine"
          />
        </div>
      </motion.div>

      {/* Category Tabs */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="flex flex-wrap gap-2.5"
      >
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`h-10 px-4 rounded-full text-sm font-bold whitespace-nowrap border-2 transition-all cursor-pointer ${
              filter === cat
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:translate-y-[2px] active:shadow-[0_1px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:translate-y-[2px] active:shadow-[0_1px_0_#CBD5E1]"
            }`}
          >
            {formatCategoryLabel(cat)}
          </button>
        ))}
      </motion.div>

      {/* Achievements Grid */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.12 }}
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
      >
        {filteredAchievements.map((achievement, index) => (
          <AchievementCard
            key={achievement.id}
            achievement={achievement}
            index={index}
          />
        ))}
      </motion.div>

      {!error && filteredAchievements.length === 0 && (
        <div className="duo-card p-10 text-center text-sm font-semibold text-[#64748B]">
          No achievements in this category.
        </div>
      )}
    </div>
  );
}

function AchievementCard({
  achievement,
  index,
}: {
  achievement: Achievement;
  index: number;
}) {
  const isUnlocked = achievement.isUnlocked;
  const tier = normalizeTier(achievement.tier);
  const style = TIER_STYLES[tier];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.3) }}
      className={`duo-card relative p-5 sm:p-6 flex flex-col items-center text-center ${
        isUnlocked
          ? style.cardAccent
          : "!bg-[#F8FAFC]"
      }`}
    >
      {/* Badge Icon */}
      <div className="relative mb-4">
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center border-2 ${
            isUnlocked
              ? `${style.iconBg} ${style.iconText} ${style.iconBorder}`
              : "bg-white text-[#64748B] border-[#E2E8F0]"
          }`}
        >
          {isUnlocked ? (
            <TrophyIcon className="w-7 h-7" />
          ) : (
            <LockIcon className="w-6 h-6" />
          )}
        </div>

        {/* Status Corner Indicator */}
        {isUnlocked && (
          <div
            className="absolute -bottom-0.5 -right-0.5 w-6 h-6 bg-[#58CC02] text-white rounded-full border-2 border-white flex items-center justify-center shadow-[0_2px_0_#46A302]"
            aria-label="Unlocked"
          >
            <CheckIcon className="w-3.5 h-3.5" />
          </div>
        )}
      </div>

      {/* Tier Label */}
      <span
        className={`mb-2 inline-flex items-center rounded-full border-2 px-2.5 py-0.5 text-[11px] font-bold ${
          isUnlocked
            ? style.pill
            : "bg-white text-[#64748B] border-[#E2E8F0]"
        }`}
      >
        {TIER_LABELS[tier]}
      </span>

      {/* Text Content */}
      <h3
        className={`text-base font-bold mb-1 leading-snug ${
          isUnlocked ? "text-[#0F172A]" : "text-[#334155]"
        }`}
      >
        {achievement.title}
      </h3>
      <p className="text-xs text-[#64748B] leading-relaxed line-clamp-2 mb-4">
        {achievement.description}
      </p>

      {/* Reward Pill */}
      <div
        className={`mt-auto inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tabular-nums border-2 ${
          isUnlocked
            ? "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
            : "bg-white text-[#64748B] border-[#E2E8F0]"
        }`}
      >
        +{achievement.xpReward.toLocaleString("en-US")} XP
      </div>

      {/* Unlock Date */}
      {isUnlocked && achievement.unlockedAt && (
        <div className="mt-2.5 text-[11px] font-medium tabular-nums text-[#64748B]">
          Unlocked {formatDate(achievement.unlockedAt)}
        </div>
      )}
    </motion.div>
  );
}

function SkeletonAchievements() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-center gap-4">
        <div className="w-20 h-9 bg-[#E2E8F0] rounded-[10px]" />
        <div className="space-y-2">
          <div className="h-7 w-52 bg-[#E2E8F0] rounded-[8px]" />
          <div className="h-4 w-36 bg-[#E2E8F0] rounded-[6px]" />
        </div>
      </div>
      <div className="h-20 duo-card" />
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 w-24 bg-[#E2E8F0] rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="h-56 duo-card" />
        ))}
      </div>
    </div>
  );
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}
