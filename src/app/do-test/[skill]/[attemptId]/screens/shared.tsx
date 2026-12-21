"use client";
export { formatTestTime as formatTime } from "@/lib/time";

export function Icon({ name, className = "" }: { name: string; className?: string }) {
  const sizeClass = /\b(h|w)-/.test(className) ? "" : "h-[1em] w-[1em]";
  const svgClass = `inline-block shrink-0 ${sizeClass} ${className}`.trim();

  switch (name) {
    case "mic":
      return (
        <svg className={svgClass} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
        </svg>
      );
    default:
      return (
        <svg className={svgClass} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8h.01M12 12v4" />
        </svg>
      );
  }
}

export function ExamScreenLoading({
  message = "Loading test and saved answers...",
}: {
  message?: string;
}) {
  return (
    <div className="flex h-full items-center justify-center bg-[#F8FAFC] p-6">
      <div
        role="status"
        className="flex w-full max-w-sm flex-col items-center gap-3 rounded-[14px] border border-[#E2E8F0] bg-white p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <div
          aria-hidden="true"
          className="h-7 w-7 animate-spin rounded-full border-2 border-[#DBEAFE] border-t-[#2563EB]"
        />
        <p className="text-sm font-medium text-[#64748B]">{message}</p>
      </div>
    </div>
  );
}

export function ExamScreenError({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center bg-[#F8FAFC] p-6">
      <div
        role="alert"
        className="flex w-full max-w-md items-start gap-3 rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <svg
          className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.9}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01" />
        </svg>
        <p className="text-sm font-medium text-[#DC2626]">{message}</p>
      </div>
    </div>
  );
}
