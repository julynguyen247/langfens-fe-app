"use client";

import Link from "next/link";
import PenguinLottie from "@/components/PenguinLottie";

export function EmptyState({
  title,
  subtitle,
  actionLabel,
  actionHref,
}: {
  title: string;
  subtitle: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="duo-card py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="w-28 h-28 mb-4">
        <PenguinLottie />
      </div>

      <p className="text-lg font-extrabold text-[#0F172A] mb-1.5">
        {title}
      </p>
      <p className="text-sm font-medium text-[#64748B] max-w-md">
        {subtitle}
      </p>

      {actionLabel && actionHref && (
        <Link
          href={actionHref}
          className="duo-btn-primary mt-5 inline-flex items-center justify-center h-10 px-5 text-sm"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
