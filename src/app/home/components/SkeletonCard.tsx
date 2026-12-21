"use client";

export function SkeletonCard({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-[20px] border-2 border-[#E2E8F0] bg-[#E2E8F0]/60 ${className}`}
    />
  );
}
