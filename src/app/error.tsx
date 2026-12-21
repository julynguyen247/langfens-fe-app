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
    console.error("Route error boundary caught:", error);
  }, [error]);

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div
        role="alert"
        className="w-full max-w-md rounded-[2rem] border-[3px] border-[#E2E8F0] bg-white p-7 sm:p-8 text-center"
      >
        <div className="mx-auto mb-4 inline-flex items-center rounded-full border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3.5 py-1 text-xs font-bold text-[#B91C1C]">
          Page Error
        </div>

        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm font-medium leading-relaxed text-[#475569]">
          We ran into an unexpected issue loading this page. Try again or return to your dashboard.
        </p>
        {error?.digest && (
          <p
            className="mt-2 text-xs text-[#64748B]"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            Reference: {error.digest}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-6 text-sm font-bold text-white hover:bg-[#1D4ED8] transition-colors active:scale-[0.98] cursor-pointer"
          >
            Try Again
          </button>
          <Link
            href="/home"
            className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white px-6 text-sm font-bold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors active:scale-[0.98]"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
