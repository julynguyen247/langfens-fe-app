import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";

function HeadphonesIcon() {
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
      <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
      <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3z" />
      <path d="M3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
    </svg>
  );
}

export default function ListeningFeedbackPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-listening-border)] bg-[var(--skill-listening-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-listening)] shadow-[0_2px_0_#CCFBF1]">
          Listening
        </span>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Listening Answer Explanations
        </h1>
      </div>

      <section className="duo-card">
        <EmptyState
          title="Listening Answer Explanations"
          subtitle="AI answer explanations with transcript evidence appear directly on every graded Listening attempt and in Error Review."
          icon={<HeadphonesIcon />}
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
