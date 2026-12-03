import Link from "next/link";

export default function PageHeader() {
  return (
    <div className="relative overflow-hidden rounded-[2rem] border-[3px] border-[var(--border)] bg-[var(--primary-light)] p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[1rem] bg-white border-[2px] border-[var(--border)]">
            <span
              className="text-lg font-bold text-[var(--primary-dark)]"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              F
            </span>
          </div>
          <div>
            <h1
              className="text-2xl font-bold text-[var(--primary-dark)]"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              Langfens Flashcards
            </h1>
            <p className="text-sm text-[var(--primary-dark)]">
              Explore vocabulary decks loved by learners.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/flashcards/create"
            className="inline-flex items-center gap-2 rounded-full border-[2px] border-[var(--primary-dark)] bg-[var(--primary)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--primary-hover)] active:scale-[0.98] transition-all"
          >
            + Create deck
          </Link>

          <Link
            href="/flashcards/explore"
            className="inline-flex items-center gap-2 rounded-full border-[2px] border-[var(--border)] bg-white px-4 py-2 text-sm font-bold text-[var(--primary-dark)] hover:border-[var(--primary)] active:scale-[0.98] transition-all"
          >
            Explore
          </Link>
        </div>
      </div>
    </div>
  );
}
