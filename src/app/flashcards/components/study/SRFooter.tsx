"use client";

type Grade = "again" | "hard" | "good" | "easy";

function ArrowLeftIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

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
    shuffle,
    onToggleShuffle,
  } = props;

  if (!flipped) {
    return (
      <footer className="mt-4 sm:mt-5">
        <div className="duo-card mx-auto flex max-w-2xl items-center justify-between gap-2.5 p-3">
          <div className="hidden sm:flex">
            <NavBtn onClick={onPrev} title="Previous card">
              <ArrowLeftIcon />
            </NavBtn>
          </div>

          <button
            type="button"
            onClick={onFlip}
            className="duo-btn-primary h-11 flex-1 text-sm"
            title="Space"
          >
            Show Answer<span className="hidden sm:inline"> (Space)</span>
          </button>

          <div className="hidden sm:flex">
            <NavBtn onClick={onNext} title="Next card">
              <ArrowRightIcon />
            </NavBtn>
          </div>
        </div>

        <BarBottomMeta
          shuffle={!!shuffle}
          onToggleShuffle={onToggleShuffle}
          onPrev={onPrev}
          onNext={onNext}
        />
      </footer>
    );
  }

  return (
    <footer className="mt-4 sm:mt-5">
      <div className="duo-card mx-auto w-full max-w-2xl p-3 sm:p-3.5">
        <div className="mb-2.5 px-1 text-center">
          <p className="text-xs sm:text-[13px] font-extrabold text-[#0F172A]">
            How well did you remember this?
          </p>
          <p className="text-[11px] font-semibold text-[#64748B]">
            Harder cards return sooner automatically.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 items-stretch gap-2.5 sm:grid-cols-[auto_repeat(4,minmax(0,1fr))_auto]">
          <div className="hidden sm:flex items-center justify-start">
            <NavBtn onClick={onPrev} title="Previous card">
              <ArrowLeftIcon />
            </NavBtn>
          </div>

          <SRBtn
            label="Again"
            sublabel="Repeat now"
            hotkey="1"
            onClick={() => onGrade("again")}
            className="border-[#DC2626] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_4px_0_#FDA4AF] hover:bg-[#FEE2E2] active:shadow-[0_2px_0_#FDA4AF]"
          />
          <SRBtn
            label="Hard"
            sublabel="See soon"
            hotkey="2"
            onClick={() => onGrade("hard")}
            className="border-[#EA580C] bg-[#FFF7ED] text-[#C2410C] shadow-[0_4px_0_#FDBA74] hover:bg-[#FFEDD5] active:shadow-[0_2px_0_#FDBA74]"
          />
          <SRBtn
            label="Good"
            sublabel="Got it"
            hotkey="3"
            onClick={() => onGrade("good")}
            className="border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_4px_0_#93C5FD] hover:bg-[#DBEAFE] active:shadow-[0_2px_0_#93C5FD]"
          />
          <SRBtn
            label="Easy"
            sublabel="Very easy"
            hotkey="4"
            onClick={() => onGrade("easy")}
            className="border-[#16A34A] bg-[#F0FDF4] text-[#15803D] shadow-[0_4px_0_#86EFAC] hover:bg-[#DCFCE7] active:shadow-[0_2px_0_#86EFAC]"
          />

          <div className="hidden sm:flex items-center justify-end">
            <NavBtn onClick={onNext} title="Next card">
              <ArrowRightIcon />
            </NavBtn>
          </div>
        </div>
      </div>

      <BarBottomMeta
        shuffle={!!shuffle}
        onToggleShuffle={onToggleShuffle}
        onPrev={onPrev}
        onNext={onNext}
      />
    </footer>
  );
}

function SRBtn({
  label,
  sublabel,
  hotkey,
  onClick,
  className = "",
}: {
  label: string;
  sublabel?: string;
  hotkey: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[54px] w-full rounded-[14px] border-2 px-2 py-1.5 font-bold transition-all active:translate-y-[2px] flex flex-col items-center justify-center ${className}`}
      title={`${label} (${hotkey})`}
    >
      <div className="flex items-center justify-center gap-1.5">
        <span className="text-sm font-extrabold leading-tight">{label}</span>
        <kbd className="hidden sm:inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-current/30 bg-white/75 px-1 pt-[1px] text-[10px] font-extrabold leading-none tabular-nums">
          {hotkey}
        </kbd>
      </div>
      {sublabel && (
        <span className="mt-0.5 text-[11px] font-semibold leading-tight opacity-85">
          {sublabel}
        </span>
      )}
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
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="duo-btn-secondary h-11 w-11 inline-flex items-center justify-center"
    >
      {children}
    </button>
  );
}

function BarBottomMeta({
  shuffle,
  onToggleShuffle,
  onPrev,
  onNext,
}: {
  shuffle: boolean;
  onToggleShuffle?: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="mx-auto mt-3 flex max-w-2xl items-center justify-start gap-2 pr-16 sm:pr-0 text-xs font-bold text-[#64748B]">
      <button
        type="button"
        onClick={onPrev}
        title="Previous card"
        aria-label="Previous card"
        className="duo-btn-secondary sm:hidden h-9 w-9 inline-flex items-center justify-center"
      >
        <ArrowLeftIcon />
      </button>
      <button
        type="button"
        onClick={onNext}
        title="Next card"
        aria-label="Next card"
        className="duo-btn-secondary sm:hidden h-9 w-9 inline-flex items-center justify-center"
      >
        <ArrowRightIcon />
      </button>
      <button
        type="button"
        onClick={onToggleShuffle}
        aria-pressed={shuffle}
        className={`h-8 px-3.5 rounded-full border-2 text-xs font-bold transition-all active:translate-y-[1px] ${
          shuffle
            ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
            : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#7DD3FC]"
        }`}
        title="Toggle shuffle"
      >
        Shuffle
      </button>
    </div>
  );
}
