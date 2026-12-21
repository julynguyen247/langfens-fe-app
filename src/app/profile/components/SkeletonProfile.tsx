"use client";

export function SkeletonProfile() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Hero skeleton */}
      <div className="duo-card p-8 flex flex-col items-center">
        <div className="w-[88px] h-[88px] rounded-full bg-[#EFF6FF] mb-5" />
        <div className="h-7 w-48 bg-[#E2E8F0] rounded-[8px] mb-3" />
        <div className="h-4 w-32 bg-[#F1F5F9] rounded-[6px] mb-5" />
        <div className="h-3.5 w-full max-w-sm bg-[#E2E8F0] rounded-full" />
      </div>

      {/* Stats row skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="duo-card p-5 text-center space-y-2"
          >
            <div className="h-8 w-16 bg-[#E2E8F0] rounded-[8px] mx-auto" />
            <div className="h-3 w-20 bg-[#F1F5F9] rounded-[6px] mx-auto" />
          </div>
        ))}
      </div>

      {/* Tab area skeleton */}
      <div className="space-y-4">
        <div className="flex gap-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 w-24 bg-[#E2E8F0] rounded-full" />
          ))}
        </div>
        <div className="duo-card p-6">
          <div className="h-5 w-40 bg-[#E2E8F0] rounded-[6px] mb-5" />
          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-4 bg-[#F1F5F9] rounded-full" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
