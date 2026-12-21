"use client";

import { useRouter } from "next/navigation";
import React from "react";

interface TopBarProps {
  title?: React.ReactNode;
  onClose?: () => void;
  centerSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export default function TopBar({
  title = "Reading Test",
  onClose,
  centerSlot,
  rightSlot,
}: TopBarProps) {
  const router = useRouter();

  const handleClose = () => {
    if (onClose) onClose();
    else router.back();
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50 h-[56px] border-b-2 border-[#E2E8F0] bg-white">
      <div className="flex h-full w-full items-center justify-between gap-3 px-4 sm:grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-3 sm:px-5">
        {/* LEFT: Circular Close + Exam Title */}
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:flex-none">
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[1px] active:shadow-none"
            title="Exit test"
            aria-label="Exit test"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.1}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-[14.5px] font-bold tracking-[-0.01em] text-[#0F172A] leading-tight">
              {title}
            </h1>
          </div>
        </div>

        {/* CENTER: Dead-center Timer Pill */}
        <div
          className={`${
            centerSlot ? "flex" : "hidden sm:flex"
          } shrink-0 items-center justify-center`}
        >
          {centerSlot}
        </div>

        {/* RIGHT: Utility Controls (View notes, Settings) */}
        <div className="flex shrink-0 items-center justify-end gap-2 sm:min-w-0">
          {rightSlot}
        </div>
      </div>
    </header>
  );
}
