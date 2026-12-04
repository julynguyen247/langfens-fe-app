"use client";

import React from "react";

interface AdminPreviewFrameProps {
  title?: string;
  hint?: string;
  children: React.ReactNode;
  variant?: "light" | "dark";
}

export function AdminPreviewFrame({
  title = "PREVIEW — As learner sees it",
  hint,
  children,
  variant = "light",
}: AdminPreviewFrameProps) {
  const isLight = variant === "light";
  return (
    <div className="rounded-[14px] border border-[#BFDBFE] bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#EFF6FF] border-b border-[#BFDBFE]">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#2563EB]" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
            {title}
          </span>
        </div>
        {hint && <span className="text-xs font-medium text-[#64748B]">{hint}</span>}
      </div>
      <div
        className={
          isLight
            ? "p-4 sm:p-5 bg-white text-[#0F172A]"
            : "p-4 sm:p-5 bg-slate-950 text-slate-100"
        }
      >
        {children}
      </div>
    </div>
  );
}
