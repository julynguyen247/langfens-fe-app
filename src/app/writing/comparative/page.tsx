import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";

function CompareArrowsIcon() {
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
      <path d="M8 3 4 7l4 4" />
      <path d="M4 7h16" />
      <path d="m16 21 4-4-4-4" />
      <path d="M20 17H4" />
    </svg>
  );
}

export default function WritingComparativePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6">
        <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-writing-border)] bg-[var(--skill-writing-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-writing)] shadow-[0_2px_0_#FDE68A]">
          Writing
        </span>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Writing Comparative Analysis
        </h1>
      </div>

      <section className="duo-card">
        <EmptyState
          title="Writing Comparative Analysis"
          subtitle="AI sentence-by-sentence comparison and Band 8+ reference matching are generated automatically for your submitted essays."
          icon={<CompareArrowsIcon />}
        />
        <div className="-mt-12 flex flex-wrap items-center justify-center gap-3 px-6 pb-12">
          <Link
            href="/history"
            className="duo-btn-primary inline-flex h-11 items-center justify-center px-6 text-sm"
          >
            Open Graded Writing Attempts
          </Link>
          <Link
            href="/practice/writing"
            className="duo-btn-secondary inline-flex h-11 items-center justify-center px-6 text-sm"
          >
            Practice Writing
          </Link>
        </div>
      </section>
    </div>
  );
}
