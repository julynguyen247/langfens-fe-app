export function SkeletonPracticeCard() {
  return (
    <div className="duo-card overflow-hidden animate-pulse">
      <div className="relative aspect-[16/10] w-full bg-[#E2E8F0]">
        <div className="absolute top-2.5 left-2.5 h-5 w-20 rounded-full bg-white/80" />
        <div className="absolute bottom-2.5 left-2.5 h-6 w-20 rounded-[10px] bg-[#CBD5E1]" />
      </div>
      <div className="p-3.5 space-y-2.5">
        <div className="h-4 w-5/6 rounded-full bg-[#E2E8F0]" />
        <div className="h-4 w-2/3 rounded-full bg-[#E2E8F0]" />
        <div className="pt-1 space-y-1.5">
          <div className="h-3 w-3/4 rounded-full bg-[#F1F5F9]" />
          <div className="h-3 w-1/2 rounded-full bg-[#F1F5F9]" />
        </div>
      </div>
    </div>
  );
}
