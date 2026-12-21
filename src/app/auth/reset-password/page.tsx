"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { forgotPassword } from "@/services/auth";
import { AuthBrandPanel } from "../components/AuthBrandPanel";
import { motion } from "framer-motion";

export default function ResetPassword() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");

  const emailTrim = email.trim();
  const isEmailValid = useMemo(() => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailTrim);
  }, [emailTrim]);

  const canSubmit = isEmailValid && !loading;

  const submit = async () => {
    setError("");

    if (!isEmailValid) {
      setError("Invalid email address.");
      return;
    }

    try {
      setLoading(true);
      await forgotPassword(emailTrim);
      router.push(`/auth/verify-forgot-password?email=${encodeURIComponent(emailTrim)}`);
    } catch (e: any) {
      const msg =
        e?.response?.data?.message ||
        e?.response?.data?.error ||
        "Request failed. Please try again.";
      setError(typeof msg === "string" ? msg : "Request failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submit();
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Panel - Branding */}
      <AuthBrandPanel description={"Don't worry, we'll help you recover your password"} />

      {/* Right Panel - Form */}
      <div className="flex-1 lg:w-[60%] bg-[#F8FAFC] flex items-center justify-center px-4 py-10 lg:py-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="duo-card w-full max-w-md p-6 sm:p-8 space-y-6"
        >
          <div className="text-center space-y-2">
            <h1 className="text-[28px] sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              Reset Password
            </h1>
            <p className="text-sm font-normal text-[#64748B]">
              Enter your email and we&apos;ll send you a 6-digit reset code to reset your password.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-sm font-bold text-[#334155]"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@email.com"
                value={email}
                onChange={(e) => {
                  setError("");
                  setEmail(e.target.value);
                }}
                className="duo-input h-12 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
              {error && (
                <div
                  role="alert"
                  className="mt-2 rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2.5 text-sm font-bold text-[#B91C1C]"
                >
                  {error}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              className="duo-btn-primary h-12 w-full px-5 text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {loading ? "Sending..." : "Send Reset Code"}
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-[#E2E8F0]" />
            <span className="absolute bg-white px-3 text-xs text-[#64748B] font-medium">
              or
            </span>
          </div>

          <div className="text-center">
            <p className="text-sm text-[#334155]">
              Remember your password?{" "}
              <Link
                href="/auth/login"
                className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold hover:underline transition-colors"
              >
                Back to Sign in
              </Link>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
