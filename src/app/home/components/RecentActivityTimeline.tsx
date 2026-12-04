'use client';

import Link from 'next/link';
import { SkillBadge } from '@/components/ui/SkillBadge';
import { formatBand } from '@/lib/attemptDisplay';

interface RecentAttempt {
  id: string;
  title: string;
  skill: string;
  dateISO: string;
  score?: number;
  band?: number;
  scoreUnit?: 'band' | 'percent';
  href: string;
}

interface RecentActivityTimelineProps {
  attempts: RecentAttempt[];
}

function timeAgo(dateISO: string): string {
  const now = Date.now();
  const then = new Date(dateISO).getTime();
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  const diffWeeks = Math.floor(diffDays / 7);
  return `${diffWeeks}w ago`;
}

export function RecentActivityTimeline({
  attempts,
}: RecentActivityTimelineProps) {
  if (attempts.length === 0) {
    return (
      <section className="duo-card p-6">
        <h2 className="mb-4 text-base font-extrabold text-[#0F172A]">
          Recent Activity
        </h2>
        <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center">
          <p className="text-sm font-medium text-[#64748B]">
            No activity yet. Start your first test to see your progress here.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="duo-card p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-base font-extrabold text-[#0F172A]">Recent Activity</h2>
        <Link
          href="/history"
          className="text-sm font-bold text-[#2563EB] transition-colors hover:text-[#1D4ED8]"
        >
          View All
        </Link>
      </div>

      {/* Timeline */}
      <div className="relative">
        {/* Vertical connector line centered on 24px node */}
        <div className="absolute left-[11px] top-3 bottom-3 w-[2px] bg-[#E2E8F0]" />

        <div className="space-y-3">
          {attempts.map((attempt) => (
            <div
              key={attempt.id}
              className="relative flex items-center gap-3.5"
            >
              {/* Timeline dot */}
              <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#38BDF8] bg-[#EFF6FF]">
                <div className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              </div>

              {/* Content row */}
              <Link
                href={attempt.href}
                className="duo-card-sm flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-all hover:-translate-y-[1px] hover:border-[#38BDF8] hover:bg-[#F0F9FF]/50 hover:shadow-[0_4px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_2px_0_#BAE6FD]"
              >
                <SkillBadge skill={attempt.skill} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#0F172A]">
                  {attempt.title}
                </span>
                {(attempt.band !== undefined || attempt.score !== undefined) && (
                  <span className="shrink-0 rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-extrabold text-[#1D4ED8] tabular-nums">
                    {attempt.scoreUnit === 'band' || attempt.band !== undefined
                      ? `Band ${formatBand(attempt.band ?? attempt.score)}`
                      : `${Math.round(attempt.score ?? 0)}%`}
                  </span>
                )}
                <span className="shrink-0 text-xs font-semibold text-[#64748B] tabular-nums">
                  {timeAgo(attempt.dateISO)}
                </span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
