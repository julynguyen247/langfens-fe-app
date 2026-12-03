"use client";

import GoogleLoginButton from "@/app/components/GoogleButton";
import { useLoadingStore } from "@/stores/loading";
import { useUserStore } from "@/stores/userStore";
import { AuthBrandPanel } from "../components/AuthBrandPanel";
import { login } from "@/services/auth";
import { setTokenCookie } from "@/utils/cookie";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { setLoading } = useLoadingStore();

  useEffect(() => {
    router.prefetch("/home");
  }, [router]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const isEmailValid = emailRegex.test(email);
  const isFormValid = isEmailValid && password.length > 0;

  const emailChangeHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value);
    setError("");
  };

  const passwordChangeHandler = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    setError("");
  };

  const loginHandler = async () => {
    if (submitting) return;
    if (!isEmailValid) {
      setError("Enter a valid email address");
      return;
    }

    setSubmitting(true);
    try {
      const res = await login(email, password);
      const token = res?.data?.data;
      if (typeof token === "string" && token.length > 0) {
        setTokenCookie(token);
        // Pre-warm user profile in parallel with navigation (deduplicated with Header & Home)
        void useUserStore.getState().fetchUser(true);
        setLoading(false);
        router.replace("/home");
        return;
      }
      setError("Login failed. Please try again.");
    } catch (err: any) {
      const data = err?.response?.data;
      if (
        err?.response?.status === 401 &&
        data?.mfa_authenticate &&
        data?.session_token
      ) {
        setError("");
        return;
      }
      if (err?.response?.status === 401) {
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
      <div className="lg:w-[60%] bg-[var(--background)] flex items-center justify-center px-4 py-10 lg:py-0 lg:min-h-screen">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="w-full max-w-md rounded-[2rem] bg-white border-[3px] border-[var(--border)] p-8"
        >
          <h1
            className="text-2xl xl:text-3xl font-bold text-[var(--primary)] text-center"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            Sign in to your account
          </h1>

          <p className="text-sm text-[var(--text-muted)] mt-2 text-center">
            Learn with Langfens and track your progress.
          </p>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await loginHandler();
            }}
            className="w-full mt-8"
          >
            <div className="flex flex-col gap-1">
              <label
                htmlFor="email"
                className="text-sm font-medium text-[var(--text-body)] mb-1 block"
              >
                Email
              </label>
              <Input
                id="email"
                value={email}
                onChange={emailChangeHandler}
                placeholder="name@email.com"
                type="email"
              />
            </div>

            <div className="flex flex-col gap-1 mt-5">
              <label
                htmlFor="password"
                className="text-sm font-medium text-[var(--text-body)] mb-1 block"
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
                  className="pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--foreground)] transition-colors"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-[var(--destructive)] text-sm font-medium mt-3 bg-[var(--destructive)]/10 border-[2px] border-[var(--destructive)]/20 rounded-xl px-4 py-2.5">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between mt-5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[2px] border-[var(--border)] accent-[var(--primary)]"
                />
                <span className="text-sm text-[var(--text-body)]">Remember me</span>
              </label>
              <Link
                href="/auth/reset-password"
                className="text-sm font-semibold text-[var(--primary)] hover:underline transition-colors"
              >
                Forgot password?
              </Link>
            </div>

            <button
              disabled={!isFormValid || submitting}
              type="submit"
              className="w-full mt-6 py-3 rounded-full font-bold text-base text-white bg-[var(--primary)] border-[2px] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)] active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="relative w-full flex items-center justify-center my-6">
            <div className="w-full border-t-[2px] border-[var(--border)]"></div>
            <span className="absolute bg-white px-3 text-[var(--text-muted)] text-sm font-medium">
              or
            </span>
          </div>

          <GoogleLoginButton className="w-full" redirectTo="/home" />

          <p className="mt-6 text-sm text-[var(--text-body)] text-center">
            Don&apos;t have a Langfens account?{" "}
            <Link
              href="/auth/register"
              className="text-[var(--primary)] font-bold hover:underline transition-colors"
            >
              Sign up
            </Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
