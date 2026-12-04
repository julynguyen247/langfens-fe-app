"use client";

export function SkeletonAnalytics() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header band */}
      <div className="duo-card p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8">
          <div className="lg:flex-1 space-y-2.5">
            <div className="h-7 w-64 bg-[#E2E8F0] rounded-[8px]" />
            <div className="h-4 w-80 bg-[#F1F5F9] rounded-[6px]" />
          </div>
          <div className="lg:w-[440px] space-y-2">
            <div className="h-3.5 w-40 bg-[#E2E8F0] rounded-[6px]" />
            <div className="h-9 w-full bg-[#F1F5F9] rounded-[8px]" />
          </div>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={`kpi-${i}`}
            className="h-28 duo-card"
          />
        ))}
      </div>

      {/* Trend chart */}
      <div className="h-56 duo-card" />

      {/* Skill cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={`skill-${i}`}
            className="h-36 duo-card"
          />
        ))}
      </div>

      {/* Two-col row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="h-56 duo-card" />
        <div className="h-56 duo-card" />
      </div>
    </div>
  );
}
