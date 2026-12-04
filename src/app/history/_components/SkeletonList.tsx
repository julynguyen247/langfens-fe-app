"use client";

export function SkeletonList() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="duo-card p-5 animate-pulse"
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1 space-y-2.5">
              <div className="flex gap-2">
                <div className="h-6 w-20 bg-[#E2E8F0] rounded-full" />
                <div className="h-6 w-16 bg-[#E2E8F0] rounded-full" />
                <div className="h-6 w-14 bg-[#F1F5F9] rounded-full" />
              </div>
              <div className="h-5 w-2/3 bg-[#E2E8F0] rounded-[6px]" />
              <div className="h-3.5 w-1/3 bg-[#F1F5F9] rounded-[6px]" />
            </div>
            <div className="hidden sm:block w-16 h-9 bg-[#F1F5F9] rounded-[8px]" />
            <div className="hidden sm:block w-16 h-9 bg-[#F1F5F9] rounded-[8px]" />
            <div className="w-20 h-10 bg-[#E2E8F0] rounded-[8px]" />
          </div>
        </div>
      ))}
    </div>
  );
}
