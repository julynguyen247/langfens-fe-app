import type { ReactNode } from 'react';
import Link from 'next/link';

interface EmptyStateProps {
  title: string;
  subtitle?: string;
  ctaText?: string;
  ctaHref?: string;
  icon?: ReactNode;
}

export function EmptyState({ title, subtitle, ctaText, ctaHref, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      {icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[16px] border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#2563EB] shadow-[0_3px_0_#BFDBFE]">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-extrabold text-[#0F172A] mb-1.5">{title}</h3>
      {subtitle && (
        <p className="text-sm font-medium text-[#64748B] mb-6 max-w-md">{subtitle}</p>
      )}
      {ctaText && ctaHref && (
        <Link
          href={ctaHref}
          className="duo-btn-primary inline-flex h-11 items-center justify-center px-6 text-sm focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          {ctaText}
        </Link>
      )}
    </div>
  );
}
