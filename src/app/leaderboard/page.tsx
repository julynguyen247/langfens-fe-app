"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { getLeaderboard } from "@/services/gamification";
import { useUserStore } from "@/stores/userStore";

import { type LeaderboardEntry } from "./types";
import { SkeletonLeaderboard } from "./components/SkeletonLeaderboard";
import { PodiumItem } from "./components/PodiumItem";
import { LeaderboardRow } from "./components/LeaderboardRow";

export default function LeaderboardPage() {
  const router = useRouter();
  const { user } = useUserStore();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLeaderboard();
  }, []);

  async function loadLeaderboard() {
    setLoading(true);
    try {
      const res = await getLeaderboard(50);
      const data = (res as any)?.data?.data ?? (res as any)?.data ?? [];
      setEntries(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to load leaderboard:", error);
    } finally {
      setLoading(false);
    }
  }

  const top3 = entries.slice(0, 3);

  if (loading) {
    return (
      <div className="w-full min-h-screen bg-[var(--background)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <SkeletonLeaderboard />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[var(--background)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-4"
        >
          <button
            type="button"
            onClick={() => router.push("/profile")}
            className="duo-btn-secondary inline-flex h-10 items-center px-4 text-sm cursor-pointer"
          >
            Back
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              Leaderboard
            </h1>
            {entries.length > 0 && (
              <p className="text-sm text-[#64748B] tabular-nums">
                Top {entries.length} {entries.length === 1 ? "learner" : "learners"}
              </p>
            )}
          </div>
        </motion.div>

        {/* Podium - Top 3 */}
        {top3.length >= 3 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="duo-card flex items-end justify-center gap-2 sm:gap-6 px-3 sm:px-4 pt-8 pb-6"
          >
            {/* 2nd Place */}
            <PodiumItem entry={top3[1]} position={2} currentUserId={user?.id} />
            {/* 1st Place */}
            <PodiumItem entry={top3[0]} position={1} currentUserId={user?.id} />
            {/* 3rd Place */}
            <PodiumItem entry={top3[2]} position={3} currentUserId={user?.id} />
          </motion.div>
        )}

        {/* Leaderboard Table */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="duo-card overflow-hidden"
        >
          <div className="p-5 border-b-2 border-[#E2E8F0]">
            <h2 className="text-base font-bold text-[#0F172A]">
              Full rankings
            </h2>
          </div>

          <div className="divide-y-2 divide-[#F1F5F9]">
            {entries.map((entry, index) => (
              <LeaderboardRow
                key={entry.userId}
                entry={entry}
                index={index}
                isCurrentUser={user?.id === entry.userId}
              />
            ))}
          </div>

          {entries.length === 0 && (
            <div className="p-8 text-center text-sm font-medium text-[#64748B]">
              No leaderboard data available yet.
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
