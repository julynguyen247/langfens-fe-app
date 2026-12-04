"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div
        role="alert"
        className="duo-card w-full max-w-md p-7 sm:p-8 text-center"
      >
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_3px_0_#FECDD3]">
          <svg
            className="h-7 w-7"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm font-medium leading-relaxed text-[#475569]">
          We ran into an unexpected issue loading this page. Try again or return
          to your dashboard.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="duo-btn-primary inline-flex h-11 items-center justify-center px-5 text-sm cursor-pointer"
          >
            Try Again
          </button>
          <Link
            href="/home"
            className="duo-btn-secondary inline-flex h-11 items-center justify-center px-5 text-sm"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
