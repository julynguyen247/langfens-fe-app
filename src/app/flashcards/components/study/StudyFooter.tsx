export default function StudyFooter({
  flipped,
  onFlip,
  onPrev,
  onNext,
  onAgain,
  onKnow,
  index,
  total,
  shuffle,
  onToggleShuffle,
}: {
  flipped: boolean;
  onFlip: () => void;
  onPrev: () => void;
  onNext: () => void;
  onAgain: () => void;
  onKnow: () => void;
  index: number;
  total: number;
  shuffle: boolean;
  onToggleShuffle: () => void;
}) {
  return (
    <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-4">
      <div
        className="text-sm font-bold text-[var(--primary)]"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {index + 1}/{total}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={onPrev}
          className="rounded-full border-[2px] border-[var(--border)] bg-white px-3 py-1.5 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] active:scale-[0.98] transition-all"
        >
          Prev
        </button>
        <button
          onClick={onFlip}
          className="rounded-full border-[2px] border-[var(--border)] bg-white px-3 py-1.5 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] active:scale-[0.98] transition-all"
        >
          {flipped ? "Hide Answer" : "Show Answer"}
        </button>
        <button
          onClick={onNext}
          className="rounded-full border-[2px] border-[var(--border)] bg-white px-3 py-1.5 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] active:scale-[0.98] transition-all"
        >
          Next
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={onAgain}
          className="rounded-full border-[2px] border-red-200 bg-white px-3 py-1.5 text-sm font-bold text-[var(--destructive)] hover:bg-red-50 active:scale-[0.98] transition-all"
        >
          Don&apos;t Know
        </button>
        <button
          onClick={onKnow}
          className="rounded-full border-[2px] border-emerald-200 bg-white px-3 py-1.5 text-sm font-bold text-emerald-700 hover:bg-emerald-50 active:scale-[0.98] transition-all"
        >
          Know
        </button>
        <button
          onClick={onToggleShuffle}
          className={`rounded-full border-[2px] px-3 py-1.5 text-sm font-bold transition-all active:scale-[0.98] ${
            shuffle
              ? "border-[var(--primary-dark)] bg-[var(--primary)] text-white"
              : "border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
          }`}
        >
          {shuffle ? "Shuffled" : "Shuffle"}
        </button>
      </div>
    </footer>
  );
}
