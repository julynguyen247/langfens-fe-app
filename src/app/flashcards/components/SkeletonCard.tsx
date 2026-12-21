"use client";

export function SkeletonCard() {
  return (
    <div className="duo-card animate-pulse p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="h-5 bg-[#E2E8F0] rounded-[8px] w-3/4 mb-2.5" />
          <div className="h-4 bg-[#F1F5F9] rounded-[8px] w-full mb-2" />
        </div>
        <div className="w-12 h-12 rounded-full bg-[#F1F5F9]" />
      </div>
      <div className="flex gap-2 mt-4 mb-5">
        <div className="h-7 bg-[#F1F5F9] rounded-full w-24" />
        <div className="h-7 bg-[#F1F5F9] rounded-full w-16" />
      </div>
      <div className="h-10 bg-[#E2E8F0] rounded-[14px]" />
    </div>
  );
}
