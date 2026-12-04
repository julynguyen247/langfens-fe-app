export function SkeletonPracticeCard() {
  return (
    <div className="flex h-full animate-pulse flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white">
      {/* Hero */}
      <div className="min-h-[136px] border-b border-[#E2E8F0] bg-[#EFF6FF]/60 p-4 flex flex-col justify-between">
        <div className="h-5 w-16 rounded-full bg-[#CBD5E1]/60" />
        <div className="space-y-2">
          <div className="h-4 w-4/5 rounded bg-[#CBD5E1]/60" />
          <div className="h-4 w-3/5 rounded bg-[#CBD5E1]/50" />
        </div>
      </div>

      {/* Meta strip */}
      <div className="flex gap-2 border-b border-[#F1F5F9] px-4 pt-3 pb-2.5">
        <div className="h-6 w-16 rounded-full bg-[#E2E8F0]" />
        <div className="h-6 w-20 rounded-full bg-[#E2E8F0]" />
        <div className="h-6 w-20 rounded-full bg-[#E2E8F0]" />
      </div>

      {/* CTA bar */}
      <div className="mt-auto px-4 pt-3.5 pb-4">
        <div className="h-11 w-full rounded-[10px] bg-[#E2E8F0]" />
      </div>
    </div>
  );
}
