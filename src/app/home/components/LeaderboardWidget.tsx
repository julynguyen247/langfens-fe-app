"use client";

import Link from "next/link";

interface LeaderboardUser {
  userId: string;
  name: string;
  xp: number;
  rank: number;
}

interface LeaderboardWidgetProps {
  topUsers: LeaderboardUser[];
  currentUserId?: string;
  currentUserRank?: number;
}

export function LeaderboardWidget({
  topUsers,
  currentUserId,
  currentUserRank,
}: LeaderboardWidgetProps) {
  const topThree = topUsers.slice(0, 3);
  const isCurrentUserInTopThree = topUsers.some(
    (user) => user.userId === currentUserId
  );

  return (
    <section className="duo-card p-6">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-extrabold text-[#0F172A]">Leaderboard</h2>
        <Link
          href="/leaderboard"
          className="text-sm font-bold text-[#2563EB] transition-colors hover:text-[#1D4ED8]"
        >
          See All
        </Link>
      </div>

      {topThree.length === 0 ? (
        <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center">
          <p className="text-xs font-medium text-[#64748B]">
            Complete a practice test to join the leaderboard.
          </p>
        </div>
      ) : (
        <>
          {/* Top 3 List */}
          <div className="space-y-2.5">
            {topThree.map((user) => (
              <LeaderboardRow
                key={user.userId}
                user={user}
                isCurrentUser={user.userId === currentUserId}
                isHighlighted={user.userId === currentUserId}
              />
            ))}
          </div>

          {/* Current User Rank (if not in top 3) */}
          {currentUserRank && !isCurrentUserInTopThree && (
            <>
              <div className="my-3 border-t-2 border-[#E2E8F0]" />
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-[#64748B]">Your rank:</span>
                <span className="font-extrabold text-[#0F172A] tabular-nums">
                  #{currentUserRank}
                </span>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function LeaderboardRow({
  user,
  isCurrentUser,
  isHighlighted,
}: {
  user: LeaderboardUser;
  isCurrentUser: boolean;
  isHighlighted: boolean;
}) {
  const rowStyle = isHighlighted
    ? "border-[#38BDF8] bg-[#EFF6FF] shadow-[0_3px_0_#BAE6FD]"
    : user.rank === 1
      ? "border-[#FCD34D] bg-[#FFFBEB] shadow-[0_3px_0_#FDE68A]"
      : "border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_2px_0_#E2E8F0]";

  return (
    <div
      className={`flex items-center gap-3 rounded-[14px] border-2 px-3 py-2.5 transition-colors ${rowStyle}`}
    >
      <Medal rank={user.rank} />

      <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#0F172A]">
        {user.name}
        {isCurrentUser && (
          <span className="ml-1 font-semibold text-[#1D4ED8]">(you)</span>
        )}
      </span>

      <span
        className={`shrink-0 text-xs font-extrabold tabular-nums ${
          user.rank === 1 ? "text-[#B45309]" : "text-[#475569]"
        }`}
      >
        {user.xp.toLocaleString("en-US")} XP
      </span>
    </div>
  );
}

function Medal({ rank }: { rank: number }) {
  const styles =
    rank === 1
      ? "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] shadow-[0_2px_0_#FDE68A]"
      : rank === 2
        ? "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569] shadow-[0_2px_0_#CBD5E1]"
        : rank === 3
          ? "border-[#FDBA74] bg-[#FFF7ED] text-[#C2410C] shadow-[0_2px_0_#FED7AA]"
          : "border-[#E2E8F0] bg-white text-[#475569]";

  return (
    <div
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-extrabold leading-none pt-[1px] tabular-nums ${styles}`}
    >
      {rank}
    </div>
  );
}
