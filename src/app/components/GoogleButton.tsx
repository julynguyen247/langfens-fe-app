"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useRouter, useSearchParams } from "next/navigation";
import { loginWithGoogle } from "@/services/auth";
import { useUserStore } from "@/stores/userStore";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { setTokenCookie } from "@/utils/cookie";

const GOOGLE_CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim();

declare global {
  interface Window {
    google?: any;
  }
}

type GoogleLoginButtonProps = {
  redirectTo?: string;
  className?: string;
};

export default function GoogleLoginButton({
  redirectTo = "/home",
  className = "",
}: GoogleLoginButtonProps) {
  const router = useRouter();
  const search = useSearchParams();
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const callbackUrlRef = useRef(redirectTo);
  const [gisReady, setGisReady] = useState(false);
  const [btnWidth, setBtnWidth] = useState<number>(360);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const clientId = GOOGLE_CLIENT_ID;

  const callbackUrl = (() => {
    const url = search?.get("callbackUrl");
    if (url && url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\")) {
      return url;
    }
    return redirectTo;
  })();
  callbackUrlRef.current = callbackUrl;

  useEffect(() => {
    if (!clientId) return;
    if (typeof window !== "undefined" && window.google?.accounts?.id) {
      setGisReady(true);
    }
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const raw = el.getBoundingClientRect().width || el.offsetWidth;
      if (!raw) return;
      const clamped = Math.max(200, Math.min(400, Math.floor(raw)));
      setBtnWidth((prev) => (Math.abs(prev - clamped) >= 2 ? clamped : prev));
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [clientId]);

  useEffect(() => {
    if (!clientId || !gisReady || !window.google?.accounts?.id || !btnRef.current) return;

    if (!initializedRef.current) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: "popup",
        auto_select: false,
        itp_support: true,
        callback: async ({ credential }: { credential: string }) => {
          try {
            setLoading(true);
            setErr(null);
            const response = await loginWithGoogle(credential);
            if (!response?.isSuccess) {
              setErr("Google sign-in failed. Please try again.");
              setLoading(false);
              return;
            }
            const token =
              typeof response.data === "string"
                ? response.data
                : response.data?.accessToken ?? response.data?.token ?? null;
            if (typeof token === "string" && token.length > 0) {
              setTokenCookie(token);
              useAttemptStore.getState().clear();
            }
            await useUserStore.getState().fetchUser(true);
            setLoading(false);
            router.replace(callbackUrlRef.current);
            router.refresh();
          } catch {
            setErr("Google sign-in failed. Please try again.");
            setLoading(false);
          }
        },
      });
      initializedRef.current = true;
    }

    btnRef.current.innerHTML = "";
    window.google.accounts.id.renderButton(btnRef.current, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "rectangular",
      locale: "en",
      width: btnWidth,
    });
  }, [clientId, gisReady, btnWidth, router]);

  if (!clientId) {
    return (
      <div className={`w-full ${className}`.trim()}>
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="h-11 w-full rounded-[12px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 text-xs font-bold text-[#64748B] cursor-not-allowed"
        >
          Google Sign-In unavailable (not configured)
        </button>
      </div>
    );
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client?hl=en"
        strategy="afterInteractive"
        onLoad={() => setGisReady(true)}
      />
      <div ref={containerRef} className={`w-full ${className}`.trim()}>
        <div ref={btnRef} className="w-full min-h-[44px] flex items-center justify-center" />
        {loading && (
          <p className="mt-2 text-sm text-[#64748B] text-center">
            Signing in with Google…
          </p>
        )}
        {err && (
          <p role="alert" className="mt-2 text-sm font-semibold text-[#B91C1C] text-center">
            {err}
          </p>
        )}
      </div>
    </>
  );
}
