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
    <header className="flex items-center justify-between rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-4">
      <div>
        <h2
          className="text-lg font-bold text-[var(--foreground)]"
          style={{ fontFamily: "var(--font-heading)" }}
        >
          {deckTitle}
        </h2>
        <p
          className="text-sm font-bold text-[var(--primary)]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          Card {current}/{total}
        </p>
      </div>
      <button
        onClick={onExit}
        className="inline-flex items-center gap-2 rounded-full border-[2px] border-[var(--border)] bg-white px-4 py-1.5 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] active:scale-[0.98] transition-all"
      >
        Exit
      </button>
    </header>
  );
}
