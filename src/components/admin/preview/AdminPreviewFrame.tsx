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
    <div className="rounded-2xl border-2 border-dashed border-blue-200 bg-white overflow-hidden shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-blue-50/80 border-b border-blue-200/80">
        <div className="flex items-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-[#2563EB] animate-pulse" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
            {title}
          </span>
        </div>
        {hint && <span className="text-[11px] font-medium text-slate-500">{hint}</span>}
      </div>
      <div
        className={
          isLight
            ? "p-5 bg-white text-slate-900 rounded-b-2xl"
            : "p-5 bg-slate-950 text-slate-100 rounded-b-2xl"
        }
      >
        {children}
      </div>
    </div>
  );
}
