import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-[#F8FAFC] flex items-center justify-center px-4 py-12">
      <div className="duo-card w-full max-w-md p-7 sm:p-8 text-center">
        <span className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-1 text-xs font-extrabold tabular-nums text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]">
          404
        </span>

        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#0F172A]">
          Page not found
        </h1>
        <p className="mt-2 text-sm font-medium leading-relaxed text-[#475569]">
          The page you are looking for does not exist or may have moved.
        </p>

        <div className="mt-6 flex justify-center">
          <Link
            href="/home"
            className="duo-btn-primary inline-flex h-11 items-center justify-center px-6 text-sm"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
