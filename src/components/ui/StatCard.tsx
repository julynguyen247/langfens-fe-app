"use client";

// Stat tile shown in the 4-up strip near the top of the page.

import type { ReactNode } from "react";

export interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Optional smaller secondary line, e.g. "+2 vs last week". */
  subLabel?: ReactNode;
  /** When true, applies tabular-nums numeric alignment. */
  numeric?: boolean;
  /** When true, renders a shimmer placeholder instead of real value. */
  loading?: boolean;
}

export function StatCard({
  label,
  value,
  subLabel,
  numeric = true,
  loading = false,
}: StatCardProps) {
  return (
    <div className="duo-card flex flex-col justify-between p-5">
      <p className="text-xs font-semibold text-[#64748B] tracking-wide mb-2">
        {label}
      </p>

      {loading ? (
        <div className="h-9 w-24 rounded-[8px] bg-[#E2E8F0] animate-pulse" />
      ) : (
        <div className="flex items-baseline gap-1.5">
          <span
            className={`text-2xl sm:text-3xl font-bold text-[#0F172A] ${numeric ? "tabular-nums" : ""}`}
          >
            {value}
          </span>
        </div>
      )}

      <p className="text-xs mt-2 min-h-[16px] font-medium text-[#64748B]">
        {!loading && subLabel ? subLabel : "\u00A0"}
      </p>
    </div>
  );
}

export default StatCard;
