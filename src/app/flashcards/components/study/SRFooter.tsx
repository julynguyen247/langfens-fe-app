// app/flashcards/components/study/SRFooter.tsx
"use client";

type Grade = "again" | "hard" | "good" | "easy";

export default function SRFooter(props: {
  flipped: boolean;
  onFlip: () => void;
  onGrade: (g: Grade) => void;
  onPrev: () => void;
  onNext: () => void;
  index: number;
  total: number;
  shuffle?: boolean;
  onToggleShuffle?: () => void;
}) {
  const {
    flipped,
    onFlip,
    onGrade,
    onPrev,
    onNext,
    index,
    total,
    shuffle,
    onToggleShuffle,
  } = props;

  // When not flipped, show a single "Show answer" button
  if (!flipped) {
    return (
      <footer className="sticky bottom-4 mt-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-3">
          <div className="hidden items-center gap-2 sm:flex">
            <NavBtn onClick={onPrev} title="Previous card">
              ←
            </NavBtn>
          </div>

          <button
            onClick={onFlip}
            className="h-11 flex-1 rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] font-bold text-white transition-all hover:bg-[var(--primary-hover)] active:scale-[0.98]"
            title="Space"
          >
            Show Answer<span className="hidden sm:inline"> (Space)</span>
          </button>

          <div className="hidden items-center gap-2 sm:flex">
            <NavBtn onClick={onNext} title="Next card">
              →
            </NavBtn>
          </div>
        </div>

        <BarBottomMeta
          index={index}
          total={total}
          shuffle={!!shuffle}
          onToggleShuffle={onToggleShuffle}
          onPrev={onPrev}
          onNext={onNext}
        />
      </footer>
    );
  }

  // Flipped: show 4 SR grade ghost buttons
  return (
    <footer className="sticky bottom-4 mt-8">
      <div className="mx-auto grid max-w-3xl grid-cols-2 gap-2 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-3 sm:grid-cols-6">
        {/* Prev (hidden on mobile) */}
        <div className="hidden sm:block">
          <NavBtn onClick={onPrev} title="Previous card">
            ←
          </NavBtn>
        </div>

        {/* 4 grade levels - ghost button style */}
        <SRBtn label="Again" hotkey="1" onClick={() => onGrade("again")} className="bg-white text-[var(--destructive)] border-[2px] border-red-200 hover:bg-red-50 active:scale-[0.98]" />
        <SRBtn label="Hard"  hotkey="2" onClick={() => onGrade("hard")}  className="bg-white text-slate-600 border-[2px] border-slate-300 hover:bg-slate-50 active:scale-[0.98]" />
        <SRBtn label="Good"  hotkey="3" onClick={() => onGrade("good")}  className="bg-white text-emerald-700 border-[2px] border-emerald-200 hover:bg-emerald-50 active:scale-[0.98]" />
        <SRBtn label="Easy"  hotkey="4" onClick={() => onGrade("easy")}  className="bg-white text-[var(--primary)] border-[2px] border-blue-200 hover:bg-blue-50 active:scale-[0.98]" />

        {/* Next (hidden on mobile) */}
        <div className="hidden sm:block">
          <NavBtn onClick={onNext} title="Next card">
            →
          </NavBtn>
        </div>
      </div>

      <BarBottomMeta
        index={index}
        total={total}
        shuffle={!!shuffle}
        onToggleShuffle={onToggleShuffle}
        onPrev={onPrev}
        onNext={onNext}
      />
    </footer>
  );
}

/** ===== Sub components ===== */
function SRBtn({
  label,
  hotkey,
  onClick,
  className = "",
}: {
  label: string;
  hotkey: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`h-11 w-full rounded-full transition-all ${className}`}
      title={`${label} (${hotkey})`}
    >
      <div className="flex items-center justify-center gap-2">
        <span className="text-sm font-bold">{label}</span>
        <kbd className="rounded-full border-[2px] border-current/30 px-1.5 text-[10px] font-bold opacity-70">{hotkey}</kbd>
      </div>
    </button>
  );
}

function NavBtn({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="h-11 w-11 rounded-full border-[2px] border-[var(--border)] bg-white font-bold text-[var(--foreground)] transition-all hover:bg-[var(--background)] hover:border-[var(--primary)] active:scale-[0.98]"
    >
      {children}
    </button>
  );
}

function BarBottomMeta({
  index,
  total,
  shuffle,
  onToggleShuffle,
  onPrev,
  onNext,
}: {
  index: number;
  total: number;
  shuffle: boolean;
  onToggleShuffle?: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="mx-auto mt-2 flex max-w-3xl items-center justify-between text-xs font-bold text-[var(--text-muted)]">
      <div style={{ fontFamily: "var(--font-mono)" }}>
        {index + 1} / {total}
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onPrev}
          title="Previous card"
          className="sm:hidden rounded-full border-[2px] border-[var(--border)] bg-white px-2.5 py-[2px] font-bold text-[var(--foreground)] active:scale-[0.98]"
        >
          ←
        </button>
        <button
          onClick={onNext}
          title="Next card"
          className="sm:hidden rounded-full border-[2px] border-[var(--border)] bg-white px-2.5 py-[2px] font-bold text-[var(--foreground)] active:scale-[0.98]"
        >
          →
        </button>
        <button
          onClick={onToggleShuffle}
          className={`rounded-full border-[2px] px-3 py-[2px] font-bold transition-all active:scale-[0.98] ${shuffle ? "border-[var(--primary-dark)] bg-[var(--primary)] text-white" : "border-[var(--border)] bg-white hover:border-[var(--primary)] hover:text-[var(--primary)]"}`}
          title="Toggle shuffle"
        >
          Shuffle
        </button>
      </div>
    </div>
  );
}
