"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { resendEmailForgot, verifyEmailForgot } from "@/services/auth";
import { useLoadingStore } from "@/stores/loading";
import { AuthBrandPanel } from "../components/AuthBrandPanel";
import { motion } from "framer-motion";

export default function VerifyForgotPasswordPage() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("email") || "";
  const { setLoading } = useLoadingStore();

  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [resendCooldown, setResendCooldown] = useState(60);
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

  const canSubmit = !!email && isOtpComplete && passOk && confirmOk;

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const handleChange = (idx: number, val: string) => {
    setError("");
    setInfo("");
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      setDigits((prev) => prev.map((d, i) => (i === idx ? "" : d)));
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

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) inputsRef.current[idx - 1]?.focus();
    if (e.key === "ArrowLeft" && idx > 0) inputsRef.current[idx - 1]?.focus();
    if (e.key === "ArrowRight" && idx < 5) inputsRef.current[idx + 1]?.focus();
  };

  const submit = async () => {
    setInfo("");
    setError("");

    if (!email) return setError("Missing email. Go back to enter your email.");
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

  const handleResend = async () => {
    if (!email) {
      setError("Missing email. Go back to enter your email.");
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

          <p className="text-sm font-normal text-[#64748B] mt-2 text-center">
            OTP sent to:{" "}
            <span className="font-semibold text-[#334155]">{email || "—"}</span>
          </p>

          <div className="mt-7 grid grid-cols-6 gap-2">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => { inputsRef.current[i] = el; }}
                aria-label={`OTP digit ${i + 1}`}
                inputMode="numeric"
                pattern="\d*"
                maxLength={1}
                value={d}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                className="duo-input h-12 w-full text-center text-lg font-bold tabular-nums text-[#0F172A]"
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
              <input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => {
                  setError("");
                  setInfo("");
                  setNewPassword(e.target.value);
                }}
                placeholder="At least 8 characters"
                className="duo-input h-12 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-password"
                className="block text-sm font-bold text-[#334155]"
              >
                Confirm Password
              </label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => {
                  setError("");
                  setInfo("");
                  setConfirmPassword(e.target.value);
                }}
                placeholder="Confirm password"
                className="duo-input h-12 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
              />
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
            type="button"
            disabled={!canSubmit}
            onClick={submit}
            className="duo-btn-primary h-12 w-full mt-6 px-5 text-sm cursor-pointer disabled:cursor-not-allowed"
          >
            Confirm & Change Password
          </button>

          <div className="mt-5 text-center text-sm text-[#334155]">
            Did not receive the code?{" "}
            <button
              type="button"
              disabled={resendCooldown > 0 || resendLoading}
              onClick={handleResend}
              className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline tabular-nums disabled:text-[#475569] disabled:cursor-not-allowed disabled:no-underline cursor-pointer transition-colors"
            >
              {resendLoading
                ? "Sending..."
                : `Resend ${resendCooldown > 0 ? `(${resendCooldown}s)` : ""}`}
            </button>
          </div>

          <div className="mt-3 text-center">
            <button
              type="button"
              onClick={() => router.replace("/auth/reset-password")}
              className="text-sm font-semibold text-[#64748B] hover:text-[#0F172A] hover:underline transition-colors cursor-pointer"
            >
              Back to enter email
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
