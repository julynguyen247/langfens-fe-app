export default function ProgressBar({ value }: { value: number }) {
  return (
    <div className="duo-progress-track w-full">
      <div
        className="duo-progress-shine h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#1CB0F6] transition-all duration-300"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}
