"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled root application error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8FAFC] text-[#0F172A] antialiased font-sans">
        <main className="flex min-h-screen w-full items-center justify-center px-4 py-12">
          <div
            role="alert"
            className="w-full max-w-md rounded-[2rem] border-[3px] border-[#E2E8F0] bg-white p-7 sm:p-8 text-center"
          >
            <div className="mx-auto mb-4 inline-flex items-center rounded-full border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3.5 py-1 text-xs font-bold text-[#B91C1C]">
              Application Error
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm font-medium leading-relaxed text-[#475569]">
              A critical error interrupted this view. Retry loading the page or return to the home screen.
            </p>
            {error?.digest && (
              <p className="mt-2 text-xs font-mono text-[#64748B]">
                Reference: {error.digest}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => reset()}
                className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-6 text-sm font-bold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
              >
                Try Again
              </button>
              <a
                href="/home"
                className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white px-6 text-sm font-bold text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
              >
                Back to Home
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
