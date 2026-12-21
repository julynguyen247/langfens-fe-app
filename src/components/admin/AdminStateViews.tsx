"use client";

import React from "react";
import Link from "next/link";

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b-2 border-[#E2E8F0]">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1 break-words">
          {eyebrow}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] leading-tight break-words">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm font-normal text-[#64748B]">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function AdminLoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="duo-card p-12 text-center" role="status" aria-live="polite">
      <div className="w-9 h-9 mx-auto border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
      <p className="mt-3 text-sm font-medium text-[#64748B]">{label}</p>
    </div>
  );
}

export function AdminEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="duo-card p-10 sm:p-14 text-center space-y-3">
      <div className="w-11 h-11 mx-auto rounded-[14px] bg-[#EFF6FF] border-2 border-[#93C5FD] flex items-center justify-center text-[#2563EB]">
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m6 4.125l2.25 2.25m0 0l2.25 2.25M12 13.875l2.25-2.25M12 13.875l-2.25 2.25M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
        </svg>
      </div>
      <h2 className="text-base font-bold text-[#0F172A]">{title}</h2>
      {description && <p className="text-sm text-[#64748B] max-w-md mx-auto">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function AdminErrorState({
  title = "Unable to load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="duo-card !border-[#FDA4AF] !bg-[#FFF1F2] !shadow-[0_4px_0_#FECDD3] p-6 sm:p-8 text-center space-y-3"
    >
      <h2 className="text-base font-bold text-[#B91C1C]">{title}</h2>
      <p className="text-sm text-[#7F1D1D] max-w-xl mx-auto">{message}</p>
      {onRetry && (
        <div>
          <button
            type="button"
            onClick={onRetry}
            className="duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

export function AdminDegradedAiBanner({
  message,
  detail,
  onRetry,
}: {
  message: string;
  detail?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[16px] border-2 border-[#FCD34D] bg-[#FFFBEB] shadow-[0_3px_0_#FDE68A] px-4 py-3 text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
    >
      <div className="flex items-start gap-2.5">
        <svg className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
        <div>
          <span className="font-bold">Degraded AI Mode: </span>
          <span>{message}</span>
          {detail && <span className="block text-[11px] opacity-85 mt-0.5">{detail}</span>}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="duo-btn-secondary h-8 px-3 text-xs shrink-0 cursor-pointer self-start sm:self-auto"
        >
          Recheck AI
        </button>
      )}
    </div>
  );
}

export function AdminRestrictedView({
  requiredRole = "ADMIN",
  pathname,
}: {
  requiredRole?: string;
  pathname: string;
}) {
  return (
    <div className="p-6 lg:p-8 max-w-3xl mx-auto">
      <div className="duo-card !border-[#FCD34D] !bg-[#FFFBEB] !shadow-[0_4px_0_#FDE68A] p-8 text-center space-y-3">
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-white border-2 border-[#FCD34D] text-[#B45309]">
          403 • Restricted Scope
        </span>
        <h1 className="text-xl font-bold text-[#0F172A]">Administrator Role Required</h1>
        <p className="text-sm text-[#334155] max-w-lg mx-auto">
          Your account has <strong className="text-[#1D4ED8]">CONTENT_REVIEWER</strong> editorial access.
          Route <code className="font-mono text-xs bg-white px-1.5 py-0.5 rounded border border-[#E2E8F0]">{pathname}</code> requires{" "}
          <strong>{requiredRole}</strong> privileges.
        </p>
        <div className="pt-2">
          <Link
            href="/admin/dashboard"
            className="duo-btn-primary h-10 px-5 inline-flex items-center justify-center text-sm"
          >
            Return to Editorial Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminToast({
  toast,
}: {
  toast: { text: string; kind: "success" | "error" | "info" } | null;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-6 right-6 z-[70] px-4 py-2.5 rounded-[14px] shadow-xl text-xs font-bold border-2 backdrop-blur-sm ${
        toast.kind === "success"
          ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]"
          : toast.kind === "error"
          ? "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
          : "bg-white text-[#0F172A] border-[#CBD5E1]"
      }`}
    >
      {toast.text}
    </div>
  );
}

export function extractApiError(err: unknown, fallback = "An unexpected error occurred"): string {
  if (err && typeof err === "object") {
    if ("response" in err && err.response && typeof err.response === "object") {
      const resp = err.response as { status?: number; data?: unknown };
      if (resp.data && typeof resp.data === "object") {
        const d = resp.data as { message?: unknown; detail?: unknown; title?: unknown };
        if (typeof d.message === "string" && d.message.trim()) return d.message;
        if (typeof d.detail === "string" && d.detail.trim()) return d.detail;
        if (typeof d.title === "string" && d.title.trim()) return d.title;
      }
      if (typeof resp.data === "string" && resp.data.trim()) return resp.data;
    }
    if ("message" in err && typeof (err as { message?: unknown }).message === "string") {
      return (err as { message: string }).message;
    }
  }
  return fallback;
}
