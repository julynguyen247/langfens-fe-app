"use client";

import Link from "next/link";

export interface EmptyStateProps {
  variant: "no-data" | "no-matches";
}

export function EmptyState({ variant }: EmptyStateProps) {
  return (
    <div className="duo-card py-12 px-6 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#2563EB] shadow-[0_3px_0_#BFDBFE]">
        <svg
          width={22}
          height={22}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="M9 12h6" />
          <path d="M9 16h4" />
        </svg>
      </div>
      <p className="text-lg font-bold text-[#0F172A] mb-1.5">
        {variant === "no-matches" ? "No matching attempts" : "No attempts yet"}
      </p>
      <p className="text-sm font-normal text-[#64748B] mb-5 max-w-md mx-auto">
        {variant === "no-matches"
          ? "Try widening the time range or clearing the exam-type filter to see more results."
          : "Take your first practice test to start building your history."}
      </p>

      <Link
        href="/practice"
        className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm"
      >
        Start Practice
      </Link>
    </div>
  );
}
