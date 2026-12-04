import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";

function ReadingBookIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

export default function ReadingFeedbackPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-reading-border)] bg-[var(--skill-reading-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-reading)] shadow-[0_2px_0_#DBEAFE]">
          Reading
        </span>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Reading Answer Explanations
        </h1>
      </div>

      <section className="duo-card">
        <EmptyState
          title="Reading Answer Explanations"
          subtitle="AI answer explanations with passage quotes appear directly on every graded Reading attempt and in Error Review."
          icon={<ReadingBookIcon />}
        />
        <div className="-mt-12 flex flex-wrap items-center justify-center gap-3 px-6 pb-12">
          <Link
            href="/history"
            className="duo-btn-primary inline-flex h-11 items-center justify-center px-6 text-sm"
          >
            View Attempt History
          </Link>
          <Link
            href="/error-review"
            className="duo-btn-secondary inline-flex h-11 items-center justify-center px-6 text-sm"
          >
            Open Error Review
          </Link>
        </div>
      </section>
    </div>
  );
}
