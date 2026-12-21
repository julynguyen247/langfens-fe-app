export default function StudyHeader({
  deckTitle,
  current,
  total,
  onExit,
}: {
  deckTitle: string;
  current: number;
  total: number;
  onExit: () => void;
}) {
  return (
    <header className="duo-card-sm flex items-center justify-between gap-4 px-5 py-3.5">
      <div className="min-w-0">
        <h1 className="text-base font-extrabold text-[#0F172A] truncate">
          {deckTitle || "Flashcard Study"}
        </h1>
        <p className="text-xs font-bold tabular-nums text-[#2563EB] mt-0.5">
          Card {current} of {total}
        </p>
      </div>
      <button
        type="button"
        onClick={onExit}
        className="duo-btn-secondary inline-flex items-center h-9 px-4 text-[13.5px] shrink-0"
      >
        Exit
      </button>
    </header>
  );
}
