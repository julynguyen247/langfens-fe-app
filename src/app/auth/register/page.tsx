"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { register } from "@/services/auth";
import { getToken, isTokenExpired } from "@/utils/cookie";
import { useLoadingStore } from "@/stores/loading";
import { AuthBrandPanel } from "../components/AuthBrandPanel";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";

export default function Register() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const { setLoading } = useLoadingStore();

  useEffect(() => {
    const token = getToken();
    if (token && !isTokenExpired(token)) {
      router.replace("/home");
    }
  }, [router]);

  const passwordScore = useMemo(() => {
    if (password.length < 8) return 0;
    let score = 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return Math.min(score, 4);
  }, [password]);

  const strengthLabel = ["Weak", "Fair", "Good", "Strong", "Very Strong"][passwordScore];
  const strengthColor = [
    "text-[#B91C1C]",
    "text-[#B45309]",
    "text-[#B45309]",
    "text-[#15803D]",
    "text-[#15803D]",
  ][passwordScore];
  const barColor = [
    "bg-[#FF4B4B]",
    "bg-[#FF9600]",
    "bg-[#FFC800]",
    "bg-[#58CC02]",
    "bg-[#58CC02]",
  ][passwordScore];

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

  const registerHandler = async () => {
    setLoading(true);

    if (!isEmailValid) {
      setError("Enter a valid email address");
      setLoading(false);
      return;
    }
    if (passwordScore < 2) {
      setError("Password is too weak. Use at least 8 characters with uppercase, numbers, and special characters.");
      setLoading(false);
      return;
    }

    try {
      const res = await register(email, password);
      if (res.status === 201 || res.status === 200) {
        router.replace(`/auth/verify?email=${encodeURIComponent(email)}`);
        return;
      }
      setError("Registration failed. Please try again.");
    } catch (err: any) {
      if (err?.response?.status === 400) {
        setError("Email already exists or is invalid");
      } else {
        setError("An error occurred. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Panel - Branding */}
      <AuthBrandPanel description={"Start your IELTS journey with Langfens"} />

      {/* Right Panel - Form */}
      <div className="flex-1 lg:w-[60%] bg-[#F8FAFC] flex items-center justify-center px-4 py-10 lg:py-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="duo-card w-full max-w-md p-6 sm:p-8"
        >
          <h1 className="text-[28px] sm:text-3xl font-bold tracking-tight text-[#0F172A] text-center">
            Create your account
          </h1>
          <p className="text-sm font-normal text-[#64748B] mt-2 text-center">
            Free account — start practicing in under a minute.
          </p>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await registerHandler();
            }}
            className="mt-7 space-y-5"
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
              <p className="text-xs text-[#64748B]">
                Use an email you check regularly to receive your verification code.
              </p>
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
                  autoComplete="new-password"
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
              <div className="pt-1 space-y-2">
                <p className="text-xs text-[#64748B]">
                  Use 8+ characters plus at least one number, uppercase letter, or symbol.
                </p>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs font-medium">
                  {[
                    { met: password.length >= 8, label: "8+ characters" },
                    {
                      met: /[a-z]/.test(password) && /[A-Z]/.test(password),
                      label: "Upper & lowercase",
                    },
                    { met: /\d/.test(password), label: "Number (0-9)" },
                    { met: /[^A-Za-z0-9]/.test(password), label: "Special character" },
                  ].map((item) => (
                    <li
                      key={item.label}
                      className={`flex items-center gap-1.5 transition-colors ${
                        item.met ? "text-[#15803D] font-semibold" : "text-[#64748B]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block h-2 w-2 shrink-0 rounded-full transition-colors ${
                          item.met ? "bg-[#58CC02]" : "bg-[#CBD5E1]"
                        }`}
                      />
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {password.length > 0 && (
              <div>
                <div className={`text-sm font-bold ${strengthColor}`}>
                  Strength: {strengthLabel}
                </div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className={`h-2.5 rounded-full transition-colors ${
                        i < Math.max(1, passwordScore) ? `${barColor} duo-progress-shine` : "bg-[#E2E8F0]"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2.5 text-sm font-bold text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            <button
              disabled={!isFormValid}
              type="submit"
              className="duo-btn-primary h-12 w-full px-5 text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              Continue
            </button>

            <p className="flex items-center justify-center pt-1 text-sm text-[#334155]">
              Already have an account?&nbsp;
              <Link
                href="/auth/login"
                className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold hover:underline transition-colors"
              >
                Sign in
              </Link>
            </p>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
