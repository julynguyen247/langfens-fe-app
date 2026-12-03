"use client";

type Passage = { id: string; label: string; total: number; done: number };

export default function PassageFooter({
  passages,
  currentPassageId,
  onChangePassage,
  onJumpRange,
  rangeLabel,
  rangePrevLabel,
  hasPrev = true,
  hasNext = true,
}: {
  passages: Passage[];
  currentPassageId: string;
  onChangePassage: (id: string) => void;
  onJumpRange: (dir: "prev" | "next") => void;
  rangeLabel?: string;
  rangePrevLabel?: string;
  hasPrev?: boolean;
  hasNext?: boolean;
}) {
  return (
    <nav aria-label="Reading passages" className="z-40 shrink-0 border-t-[2px] border-[var(--border)] bg-white">
      <div className="px-3 py-2 sm:px-8 sm:py-3">
        <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full py-0.5">
            {passages.map((p, idx) => {
              const active = p.id === currentPassageId;
              return (
                <button
                  key={`${p.id}-${idx}`}
                  onClick={() => onChangePassage(p.id)}
                  className={`shrink-0 whitespace-nowrap px-3 h-9 rounded-full border-[2px] text-sm font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[var(--primary)] text-white border-[var(--primary-dark)]"
                      : "bg-white text-[var(--text-body)] border-[var(--border)] hover:bg-slate-50 hover:border-[var(--primary)]"
                  }`}
                  title={`${p.label} (${p.done}/${p.total})`}
                  aria-current={active ? "true" : undefined}
                >
                  {p.label}{" "}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-center gap-2">
            <button
              onClick={() => onJumpRange("prev")}
              disabled={!hasPrev}
              className={`inline-flex items-center gap-1 h-9 px-3 rounded-full border-[2px] border-[var(--border)] bg-white text-[var(--text-body)] transition-colors font-bold text-sm ${
                hasPrev
                  ? "hover:bg-slate-50 hover:text-[var(--foreground)]"
                  : "opacity-40 cursor-not-allowed pointer-events-none"
              }`}
            >
              {rangePrevLabel || "Prev"}
            </button>
            <button
              onClick={() => onJumpRange("next")}
              disabled={!hasNext}
              className={`inline-flex items-center gap-1 h-9 px-3 rounded-full border-[2px] border-[var(--border)] bg-white text-[var(--text-body)] transition-colors font-bold text-sm ${
                hasNext
                  ? "hover:bg-slate-50 hover:text-[var(--foreground)]"
                  : "opacity-40 cursor-not-allowed pointer-events-none"
              }`}
            >
              {rangeLabel || "Next"}
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
