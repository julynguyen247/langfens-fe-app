"use client";

import { Separator } from "react-resizable-panels";

interface ExamSplitHandleProps {
  orientation?: "horizontal" | "vertical";
  label?: string;
}

export default function ExamSplitHandle({
  orientation = "horizontal",
  label = "Resize panels",
}: ExamSplitHandleProps) {
  const isHorizontal = orientation === "horizontal";

  return (
    <Separator
      aria-label={label}
      title="Drag to resize panels"
      className={
        isHorizontal
          ? "group relative flex h-full w-[15px] shrink-0 cursor-col-resize items-center justify-center bg-transparent transition-colors hover:bg-[#EFF6FF]/40 focus-visible:outline-none"
          : "group relative flex h-[15px] w-full shrink-0 cursor-row-resize items-center justify-center bg-transparent transition-colors hover:bg-[#EFF6FF]/40 focus-visible:outline-none"
      }
    >
      <span
        aria-hidden="true"
        className={
          isHorizontal
            ? "pointer-events-none absolute inset-y-0 left-[7px] w-px bg-[#E2E8F0] transition-colors group-hover:bg-[#93C5FD] group-focus-visible:bg-[#2563EB]"
            : "pointer-events-none absolute inset-x-0 top-[7px] h-px bg-[#E2E8F0] transition-colors group-hover:bg-[#93C5FD] group-focus-visible:bg-[#2563EB]"
        }
      />
      <span
        aria-hidden="true"
        className={`relative z-10 flex items-center justify-center gap-[3px] rounded-full border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-colors group-hover:border-[#2563EB] group-focus-visible:border-[#2563EB] group-focus-visible:ring-2 group-focus-visible:ring-[#2563EB]/30 ${
          isHorizontal ? "h-8 w-[12px] flex-col" : "h-[12px] w-8 flex-row"
        }`}
      >
        <span className="h-[2px] w-[2px] rounded-full bg-[#94A3B8] transition-colors group-hover:bg-[#2563EB] group-focus-visible:bg-[#2563EB]" />
        <span className="h-[2px] w-[2px] rounded-full bg-[#94A3B8] transition-colors group-hover:bg-[#2563EB] group-focus-visible:bg-[#2563EB]" />
        <span className="h-[2px] w-[2px] rounded-full bg-[#94A3B8] transition-colors group-hover:bg-[#2563EB] group-focus-visible:bg-[#2563EB]" />
      </span>
    </Separator>
  );
}
