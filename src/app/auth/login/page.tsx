"use client";

import GoogleLoginButton from "@/app/components/GoogleButton";
import { useLoadingStore } from "@/stores/loading";
import { useUserStore } from "@/stores/userStore";
import { AuthBrandPanel } from "../components/AuthBrandPanel";
import { login } from "@/services/auth";
import { getToken, isTokenExpired, setTokenCookie } from "@/utils/cookie";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";

const REMEMBER_EMAIL_KEY = "langfens_remember_email";
const HAS_GOOGLE_OAUTH = Boolean((process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim());

export default function Login() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusMessage =
    searchParams.get("verified") === "1"
      ? "Your email has been verified. You can now sign in."
      : searchParams.get("reset") === "1"
        ? "Your password has been reset. Please sign in with your new password."
        : searchParams.get("erased") === "1"
          ? "Your account and associated learning data have been permanently erased."
          : "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { setLoading } = useLoadingStore();

  useEffect(() => {
    const token = getToken();
    if (token && !isTokenExpired(token)) {
      router.replace("/home");
      return;
    }
    router.prefetch("/home");
    try {
      const savedEmail = localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (savedEmail) {
        setEmail(savedEmail);
        setRememberMe(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [router]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const isEmailValid = emailRegex.test(email);
  const isFormValid = isEmailValid && password.length > 0;

  const emailChangeHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    setError("");
    setNeedsVerification(false);
  };

  const passwordChangeHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    setError("");
    setNeedsVerification(false);
  };

  const loginHandler = async () => {
    if (submitting) return;
    setNeedsVerification(false);
    if (!isEmailValid) {
      setError("Enter a valid email address");
      return;
    }

    setSubmitting(true);
    try {
      const res = await login(email, password);
      const token = res?.data?.data;
      if (typeof token === "string" && token.length > 0) {
        try {
          if (rememberMe) {
            localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
          } else {
            localStorage.removeItem(REMEMBER_EMAIL_KEY);
          }
        } catch {
          // ignore storage errors
        }
        setTokenCookie(token);
        // Clear any leftover in-memory attempt state from a prior user before fetching new user profile
        const { useAttemptStore } = await import("@/stores/useAttemptStore");
        useAttemptStore.getState().clear();
        // Pre-warm user profile in parallel with navigation (deduplicated with Header & Home)
        void useUserStore.getState().fetchUser(true);
        setLoading(false);
        router.replace("/home");
        return;
      }
      setError("Login failed. Please try again.");
    } catch (err: any) {
      if (err?.response?.status === 401) {
        setNeedsVerification(true);
        setError("Please activate your account");
        return;
      }
      if (err?.response?.status === 400) {
        setError("Invalid email or password");
        return;
      }
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Panel - Branding */}
      <AuthBrandPanel description={"Your journey to conquer IELTS starts here"} />

      {/* Right Panel - Form */}
      <div className="flex-1 lg:w-[60%] bg-[#F8FAFC] flex items-center justify-center px-4 py-10 lg:py-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="duo-card w-full max-w-md p-6 sm:p-8"
        >
          <h1 className="text-[28px] sm:text-3xl font-bold tracking-tight text-[#0F172A] text-center">
            Sign in to your account
          </h1>

          <p className="text-sm font-normal text-[#64748B] mt-2 text-center">
            Learn with Langfens and track your progress.
          </p>

          {statusMessage && !error && (
            <div
              role="status"
              className="mt-5 rounded-[14px] border-2 border-[#86EFAC] bg-[#F0FDF4] px-4 py-2.5 text-sm font-bold text-[#15803D]"
            >
              {statusMessage}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await loginHandler();
            }}
            className="w-full mt-7 space-y-5"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-sm font-bold text-[#334155]"
              >
                Email
              </label>
              <Input
                id="email"
                value={email}
                onChange={emailChangeHandler}
                placeholder="name@email.com"
                type="email"
                autoComplete="email"
                className="duo-input h-12 px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-sm font-bold text-[#334155]"
              >
                Password
              </label>
              <div className="relative">
                <Input
                  id="password"
                  value={password}
                  onChange={passwordChangeHandler}
                  placeholder="Password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="duo-input h-12 pl-3.5 pr-16 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-2.5 rounded-[8px] text-xs font-bold text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2.5 text-sm font-bold text-[#B91C1C]"
              >
                <p>{error}</p>
                {needsVerification && (
                  <Link
                    href={`/auth/verify?email=${encodeURIComponent(email.trim())}`}
                    className="mt-1.5 inline-flex min-h-[32px] items-center text-xs font-bold text-[#1D4ED8] underline underline-offset-2 hover:text-[#1E40AF]"
                  >
                    Verify your email →
                  </Link>
                )}
              </div>
            )}

            <div className="flex items-center justify-between">
              <label className="group inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRememberMe(checked);
                    if (!checked) {
                      try {
                        localStorage.removeItem(REMEMBER_EMAIL_KEY);
                      } catch {
                        // ignore storage errors
                      }
                    }
                  }}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-2 transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-[#1CB0F6]/40 ${
                    rememberMe
                      ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_2px_0_#1D4ED8]"
                      : "border-[#CBD5E1] bg-white group-hover:border-[#1CB0F6]"
                  }`}
                >
                  {rememberMe && (
                    <svg
                      aria-hidden="true"
                      className="h-3 w-3"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2.8}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  )}
                </span>
                <span className="text-sm font-semibold text-[#334155]">Remember me</span>
              </label>
              <Link
                href="/auth/reset-password"
                className="text-sm font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline transition-colors"
              >
                Forgot password?
              </Link>
            </div>

            <button
              disabled={!isFormValid || submitting}
              type="submit"
              className="duo-btn-primary h-12 w-full px-5 text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          {HAS_GOOGLE_OAUTH && (
            <>
              <div className="relative w-full flex items-center justify-center my-6">
                <div className="w-full border-t border-[#E2E8F0]" />
                <span className="absolute bg-white px-3 text-[#64748B] text-xs font-medium">
                  or
                </span>
              </div>

              <GoogleLoginButton className="w-full" redirectTo="/home" />
            </>
          )}

          <p className="mt-6 text-sm text-[#334155] text-center">
            Don&apos;t have a Langfens account?{" "}
            <Link
              href="/auth/register"
              className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold hover:underline transition-colors"
            >
              Sign up
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
