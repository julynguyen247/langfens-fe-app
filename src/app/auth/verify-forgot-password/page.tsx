"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { resendEmailForgot, verifyEmailForgot } from "@/services/auth";
import { useLoadingStore } from "@/stores/loading";
import { AuthBrandPanel } from "../components/AuthBrandPanel";
import { motion } from "framer-motion";

export default function VerifyForgotPasswordPage() {
  const router = useRouter();
  const params = useSearchParams();
  const email = (params.get("email") || "").trim();
  const hasEmail = Boolean(email);
  const { setLoading } = useLoadingStore();

  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [resendCooldown, setResendCooldown] = useState(() => (email ? 60 : 0));
  const [resendLoading, setResendLoading] = useState(false);

  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  const code = useMemo(() => digits.join(""), [digits]);
  const isOtpComplete = code.length === 6 && /^\d{6}$/.test(code);

  const passOk = useMemo(() => {
    return newPassword.trim().length >= 8;
  }, [newPassword]);

  const confirmOk = useMemo(() => {
    return newPassword.trim().length > 0 && newPassword === confirmPassword;
  }, [newPassword, confirmPassword]);

  const passwordMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const canSubmit = hasEmail && isOtpComplete && passOk && confirmOk;

  useEffect(() => {
    if (hasEmail) {
      inputsRef.current[0]?.focus();
    }
  }, [hasEmail]);

  useEffect(() => {
    if (!hasEmail || resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [hasEmail, resendCooldown]);

  const handleChange = (idx: number, val: string) => {
    if (!hasEmail) return;
    setError("");
    setInfo("");
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => prev.map((d, i) => (i === idx ? "" : d)));
      return;
    }
    if (clean.length === 2 && digits[idx] && clean.includes(digits[idx])) {
      const replacement = clean[0] === digits[idx] ? clean[1] : clean[0];
      setDigits((prev) => prev.map((d, i) => (i === idx ? replacement : d)));
      if (idx < 5) inputsRef.current[idx + 1]?.focus();
      return;
    }
    if (clean.length >= 6) {
      setDigits(clean.slice(0, 6).split(""));
      inputsRef.current[5]?.focus();
      return;
    }
    const chars = clean.split("").slice(0, 6 - idx);
    setDigits((prev) => {
      const next = [...prev];
      for (let i = 0; i < chars.length; i++) next[idx + i] = chars[i];
      return next;
    });
    const nextIndex = Math.min(idx + chars.length, 5);
    inputsRef.current[nextIndex]?.focus();
  };

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (!hasEmail) return;
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    setError("");
    setInfo("");
    const startIdx = pasted.length >= 6 ? 0 : idx;
    const chars = pasted.slice(0, 6 - startIdx).split("");
    setDigits((prev) => {
      const next = [...prev];
      for (let i = 0; i < chars.length; i++) next[startIdx + i] = chars[i];
      return next;
    });
    const nextFocus = Math.min(startIdx + chars.length, 5);
    inputsRef.current[nextFocus]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) inputsRef.current[idx - 1]?.focus();
    if (e.key === "ArrowLeft" && idx > 0) inputsRef.current[idx - 1]?.focus();
    if (e.key === "ArrowRight" && idx < 5) inputsRef.current[idx + 1]?.focus();
  };

  const submit = async () => {
    setInfo("");
    setError("");

    if (!hasEmail) return setError("No email address was provided. Request a password reset code first.");
    if (!isOtpComplete) return setError("Please enter all 6 OTP digits.");
    if (!passOk) return setError("New password must be at least 8 characters.");
    if (!confirmOk) return setError("Passwords do not match.");

    try {
      setLoading(true);
      const res = await verifyEmailForgot(email, code, newPassword);
      if (res?.status === 200) {
        setLoading(false);
        router.replace("/auth/login?reset=1");
        return;
      }
      setError("Failed to reset password. Please try again.");
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (err?.response?.status === 400
          ? "Invalid or expired OTP."
          : "An error occurred. Please try again.");
      setError(typeof msg === "string" ? msg : "An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submit();
  };

  const handleResend = async () => {
    if (!hasEmail) {
      setError("No email address was provided. Request a password reset code first.");
      return;
    }
    try {
      setResendLoading(true);
      setError("");
      setInfo("");
      await resendEmailForgot(email);
      setInfo("OTP resent. Please check your email.");
      setDigits(Array(6).fill(""));
      inputsRef.current[0]?.focus();
      setResendCooldown(60);
    } catch {
      setError("Failed to resend code. Please try again later.");
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Panel - Branding */}
      <AuthBrandPanel description={"Reset your password and continue your journey"} />

      {/* Right Panel - Form */}
      <div className="flex-1 lg:w-[60%] bg-[#F8FAFC] flex items-center justify-center px-4 py-10 lg:py-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="duo-card w-full max-w-md p-6 sm:p-8"
        >
          <h1 className="text-[28px] sm:text-3xl font-bold tracking-tight text-[#0F172A] text-center">
            Reset Password
          </h1>

          {hasEmail ? (
            <>
              <p className="text-sm font-normal text-[#64748B] mt-2 text-center">
                6-digit reset code sent to:{" "}
                <span className="font-semibold text-[#334155]">{email}</span>
              </p>
              <p className="text-xs text-[#64748B] mt-1 text-center">
                Check your inbox or spam folder for the 6-digit code.
              </p>
            </>
          ) : (
            <div
              role="alert"
              className="mt-4 rounded-[14px] border-2 border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-center text-sm font-semibold text-[#92400E] space-y-2.5"
            >
              <p>No email address was provided. Request a password reset code first.</p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/auth/reset-password"
                  className="duo-btn-primary inline-flex h-9 items-center px-4 text-xs"
                >
                  Request Reset Code
                </Link>
                <Link
                  href="/auth/login"
                  className="duo-btn-secondary inline-flex h-9 items-center px-4 text-xs"
                >
                  Back to Sign in
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="mt-7 grid grid-cols-6 gap-2">
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => { inputsRef.current[i] = el; }}
                  aria-label={`Reset code digit ${i + 1}`}
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  pattern="\d*"
                  disabled={!hasEmail}
                  value={d}
                  onChange={(e) => handleChange(i, e.target.value)}
                  onPaste={(e) => handlePaste(i, e)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                  className="duo-input h-12 w-full text-center text-lg font-bold tabular-nums text-[#0F172A] disabled:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-60"
                />
              ))}
            </div>

            <div className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-password"
                  className="block text-sm font-bold text-[#334155]"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showNewPassword ? "text" : "password"}
                    autoComplete="new-password"
                    disabled={!hasEmail}
                    value={newPassword}
                    onChange={(e) => {
                      setError("");
                      setInfo("");
                      setNewPassword(e.target.value);
                    }}
                    placeholder="At least 8 characters"
                    className="duo-input h-12 w-full pl-3.5 pr-16 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B] disabled:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <button
                    type="button"
                    disabled={!hasEmail}
                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                    aria-pressed={showNewPassword}
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-2.5 rounded-[8px] text-xs font-bold text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {showNewPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirm-password"
                  className="block text-sm font-bold text-[#334155]"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    autoComplete="new-password"
                    disabled={!hasEmail}
                    aria-invalid={passwordMismatch || undefined}
                    value={confirmPassword}
                    onChange={(e) => {
                      setError("");
                      setInfo("");
                      setConfirmPassword(e.target.value);
                    }}
                    placeholder="Confirm password"
                    className="duo-input h-12 w-full pl-3.5 pr-16 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B] disabled:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <button
                    type="button"
                    disabled={!hasEmail}
                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                    aria-pressed={showConfirmPassword}
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 px-2.5 rounded-[8px] text-xs font-bold text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {showConfirmPassword ? "Hide" : "Show"}
                  </button>
                </div>
                {passwordMismatch && (
                  <p role="alert" className="text-xs font-bold text-[#B91C1C]">
                    Passwords do not match
                  </p>
                )}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2.5 text-sm font-bold text-[#B91C1C]"
              >
                {error}
              </div>
            )}
            {info && !error && (
              <div className="mt-4 rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-4 py-2.5 text-sm font-bold text-[#1D4ED8]">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="duo-btn-primary h-12 w-full mt-6 px-5 text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              Confirm &amp; Change Password
            </button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-1 text-center text-sm text-[#334155]">
            <span>Did not receive the code?</span>
            <button
              type="button"
              disabled={!hasEmail || resendCooldown > 0 || resendLoading}
              onClick={handleResend}
              className="inline-flex min-h-[36px] items-center rounded-md px-2 font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6]/50 disabled:text-[#475569] disabled:cursor-not-allowed disabled:no-underline cursor-pointer transition-colors"
            >
              {resendLoading
                ? "Sending..."
                : `Resend${hasEmail && resendCooldown > 0 ? ` (${resendCooldown}s)` : ""}`}
            </button>
          </div>

          <div className="mt-3 flex items-center justify-center gap-4 text-sm">
            <Link
              href="/auth/reset-password"
              className="inline-flex min-h-[36px] items-center font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline transition-colors"
            >
              Request Reset Code
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex min-h-[36px] items-center font-semibold text-[#475569] hover:text-[#0F172A] hover:underline transition-colors"
            >
              Back to Sign in
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
