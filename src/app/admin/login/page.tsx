"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  getStoredAdminUser,
  isAdminRole,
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
    if (existing && isAdminRole(existing.roles) && token) {
      router.replace("/admin/exams");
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
      router.replace("/admin/exams");
    } else {
      setError(res.message || "Invalid email or password.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#F8FAFC] text-slate-900 p-4 font-sans">
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.10),_transparent_55%)]" />
      <div className="relative w-full max-w-md rounded-3xl bg-white border-2 border-slate-200 p-8 shadow-xl shadow-slate-200/70 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] flex items-center justify-center font-extrabold text-white shadow-lg shadow-blue-600/25 mx-auto text-xl tracking-tight">
            LF
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Langfens Admin Portal
          </h1>
          <p className="text-sm text-slate-500">
            Sign in to author IELTS exams, review drafts, and manage question banks.
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-xs text-slate-700 space-y-1">
          <div className="flex items-center gap-2 font-semibold text-[#1D4ED8]">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Protected Administrator Access
          </div>
          <p className="text-slate-600">
            Authenticates against <span className="font-mono text-[11px]">auth-service</span> and enforces Admin JWT role claims on Gateway routes.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Email Address
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@langfens.com"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 font-mono transition"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 font-mono transition"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold shadow-md shadow-blue-600/25 transition active:scale-[0.99] disabled:opacity-50 cursor-pointer mt-2"
          >
            {isSubmitting ? "Signing In..." : "Sign In as Admin"}
          </button>
        </form>

        <div className="pt-4 text-center border-t border-slate-200">
          <Link
            href="/home"
            className="text-xs font-semibold text-slate-500 hover:text-[#2563EB] transition"
          >
            ← Back to Learner Application
          </Link>
        </div>
      </div>
    </div>
  );
}
