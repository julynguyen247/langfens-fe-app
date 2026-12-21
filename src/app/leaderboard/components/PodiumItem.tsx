"use client";

import { type LeaderboardEntry } from "../types";

export function PodiumItem({
  entry,
  position,
  currentUserId,
}: {
  entry: LeaderboardEntry;
  position: 1 | 2 | 3;
  currentUserId?: string;
}) {
  const isCurrentUser = currentUserId === entry.userId;

  const podiumConfig = {
    1: {
      height: "h-32",
      bg: "bg-[#D97706]",
      borderColor: "border-[#B45309]",
      lip: "shadow-[0_4px_0_#92400E]",
      pillBg: "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]",
      size: "w-20 h-20",
      label: "1st",
    },
    2: {
      height: "h-24",
      bg: "bg-[#64748B]",
      borderColor: "border-[#475569]",
      lip: "shadow-[0_4px_0_#334155]",
      pillBg: "bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]",
      size: "w-16 h-16",
      label: "2nd",
    },
    3: {
      height: "h-20",
      bg: "bg-[#C2410C]",
      borderColor: "border-[#9A3412]",
      lip: "shadow-[0_4px_0_#7C2D12]",
      pillBg: "bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]",
      size: "w-16 h-16",
      label: "3rd",
    },
  };

  const config = podiumConfig[position];

  return (
    <div className="flex flex-col items-center min-w-0">
      {/* Avatar Circle */}
      <div
        className={`${config.size} rounded-full ${config.bg} flex items-center justify-center text-white font-bold border-2 ${config.borderColor} ${config.lip} mb-2.5 ${
          isCurrentUser ? "ring-4 ring-[#1CB0F6] ring-offset-2" : ""
        }`}
      >
        <span className="inline-flex items-center justify-center text-lg font-bold leading-none pt-[1px] tabular-nums">
          {config.label}
        </span>
      </div>

      {/* Name */}
      <div
        className={`text-sm font-bold text-center max-w-[112px] truncate ${
          isCurrentUser ? "text-[#2563EB]" : "text-[#0F172A]"
        }`}
      >
        {entry.displayName?.trim() || "IELTS Learner"}
      </div>

      {/* XP */}
      <div
        className={`mt-1 inline-flex items-center rounded-full border-2 px-2.5 py-0.5 text-xs font-bold tabular-nums ${config.pillBg}`}
      >
        {entry.totalXp.toLocaleString("en-US")} XP
      </div>

      {/* Podium Block */}
      <div
        className={`mt-3 w-24 sm:w-28 ${config.height} rounded-t-[16px] ${config.bg} border-2 ${config.borderColor} ${config.lip} flex items-center justify-center`}
      >
        <span className="inline-flex items-center justify-center text-3xl font-bold text-white leading-none pt-[1px] tabular-nums">
          {position}
        </span>
      </div>
    </div>
  );
}
