"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  getStoredAdminUser,
  hasAdminPortalAccess,
  clearStoredAdminUser,
  loginAdmin,
} from "../_lib/adminAuth";
import { getToken } from "@/utils/cookie";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const existing = getStoredAdminUser();
    const token = getToken();
    if (existing && hasAdminPortalAccess(existing.roles) && token) {
      router.replace("/admin/dashboard");
    } else if (!token) {
      clearStoredAdminUser();
    }
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const res = await loginAdmin(email, password);
    if (res.success) {
      router.replace("/admin/dashboard");
    } else {
      setError(res.message || "Invalid email or password.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#F8FAFC] text-[#0F172A] px-4 py-8 font-sans">
      <div className="min-h-full flex items-center justify-center">
        <div className="duo-card relative w-full max-w-md p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-[14px] border-2 border-[#1D4ED8] bg-[#2563EB] shadow-[0_3px_0_#1D4ED8] inline-flex items-center justify-center font-bold text-white mx-auto text-lg leading-none pt-[1px] tracking-tight">
              LF
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              Langfens Admin Portal
            </h1>
            <p className="text-sm font-normal text-[#64748B]">
              Sign in as Administrator or Content Reviewer to manage exams, AI workbench, and platform content.
            </p>
          </div>

          <div className="p-3.5 rounded-[14px] bg-[#EFF6FF] border-2 border-[#93C5FD] text-xs text-[#334155] space-y-1">
            <div className="flex items-center gap-2 font-bold text-[#1D4ED8]">
              <span className="w-2 h-2 rounded-full bg-[#58CC02]" />
              Role-Based Editorial &amp; Admin Access
            </div>
            <p className="text-[#334155]">
              Verified <code className="font-mono font-semibold">ADMIN</code> and{" "}
              <code className="font-mono font-semibold">CONTENT_REVIEWER</code> credentials are enforced at the gateway.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-[14px] bg-[#FFF1F2] border-2 border-[#FDA4AF] text-xs font-bold text-[#B91C1C] text-center"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-bold uppercase tracking-wider text-[#334155]"
              >
                Email Address
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@langfens.com"
                className="duo-input h-11 w-full px-3.5 text-sm font-sans font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#334155]"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="duo-input h-11 w-full px-3.5 text-sm font-sans font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="duo-btn-primary h-11 w-full px-4 text-sm cursor-pointer disabled:cursor-not-allowed mt-2"
            >
              {isSubmitting ? "Signing In..." : "Sign In"}
            </button>
          </form>

          <div className="pt-4 text-center border-t border-[#E2E8F0]">
            <Link
              href="/home"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#2563EB] transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              <span>Back to Learner Application</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
