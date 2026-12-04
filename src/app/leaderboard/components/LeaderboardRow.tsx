"use client";

import { motion } from "framer-motion";

import { type LeaderboardEntry } from "../types";

export function LeaderboardRow({
  entry,
  index,
  isCurrentUser,
}: {
  entry: LeaderboardEntry;
  index: number;
  isCurrentUser: boolean;
}) {
  const rankColors: Record<number, string> = {
    0: "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D] shadow-[0_2px_0_#FDE68A]",
    1: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1] shadow-[0_2px_0_#CBD5E1]",
    2: "bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74] shadow-[0_2px_0_#FED7AA]",
  };

  const displayName = entry.displayName?.trim() || "IELTS Learner";
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase() || "IL";

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.02 }}
      className={`flex items-center gap-4 px-5 py-3.5 ${
        isCurrentUser ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
      } transition-colors`}
    >
      {/* Rank */}
      <div
        className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-sm font-bold leading-none pt-[1px] tabular-nums border-2 shrink-0 ${
          rankColors[index] || "bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]"
        }`}
      >
        {entry.rank}
      </div>

      {/* Avatar/Initials */}
      <div className="w-10 h-10 rounded-full bg-[#2563EB] inline-flex items-center justify-center text-white font-bold text-sm leading-none pt-[1px] border-2 border-[#1D4ED8] shadow-[0_2px_0_#1D4ED8] shrink-0">
        {initials}
      </div>

      {/* Name & Level */}
      <div className="flex-1 min-w-0">
        <div className={`font-bold truncate ${isCurrentUser ? "text-[#1D4ED8]" : "text-[#0F172A]"}`}>
          {displayName}
          {isCurrentUser && (
            <span className="ml-2 text-xs bg-[#DBEAFE] text-[#1D4ED8] px-2.5 py-0.5 rounded-full font-bold border-2 border-[#93C5FD]">
              You
            </span>
          )}
        </div>
        <div className="text-xs font-semibold text-[#64748B] tabular-nums">
          Level {entry.level}
        </div>
      </div>

      {/* Streak */}
      {entry.currentStreak > 0 && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFFBEB] border-2 border-[#FCD34D] shadow-[0_2px_0_#FDE68A] shrink-0">
          <span className="text-xs font-bold tabular-nums text-[#B45309]">
            {entry.currentStreak}
          </span>
          <span className="text-xs font-bold text-[#B45309]">streak</span>
        </div>
      )}

      {/* XP */}
      <div className="text-right shrink-0">
        <div className="font-bold tabular-nums text-[#0F172A]">
          {entry.totalXp.toLocaleString("en-US")}
        </div>
        <div className="text-xs font-semibold text-[#64748B]">XP</div>
      </div>
    </motion.div>
  );
}
