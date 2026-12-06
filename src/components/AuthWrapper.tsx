"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken, isTokenExpired, removeTokenCookie } from "@/utils/cookie";
import { refreshAccessToken } from "@/utils/api.customize";
import { useUserStore } from "@/stores/userStore";
import { useAttemptStore } from "@/stores/useAttemptStore";

type AuthWrapperProps = {
  children: React.ReactNode;
};

let clientHydrated = false;

export function markAuthClientHydrated() {
  clientHydrated = true;
}

export default function AuthWrapper({ children }: AuthWrapperProps) {
  const router = useRouter();
  const [checked, setChecked] = useState(() => {
    if (!clientHydrated) return false;
    const token = getToken();
    return Boolean(token && !isTokenExpired(token));
  });

  useEffect(() => {
    let cancelled = false;
    clientHydrated = true;
    useAttemptStore.getState().hydrate();

    async function ensureAuthenticated() {
      let token = getToken();

      if (!token || isTokenExpired(token)) {
        token = await refreshAccessToken({ redirectOnFailure: false });
      }

      if (cancelled) return;

      if (!token) {
        removeTokenCookie();
        useUserStore.getState().clearUser();
        setChecked(false);
        router.replace("/auth/login");
        return;
      }

      if (!useUserStore.getState().user) {
        void useUserStore.getState().fetchUser();
      }
      setChecked(true);
    }

    void ensureAuthenticated();

    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!checked) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[40vh] items-center justify-center px-4 text-sm font-semibold text-[var(--text-muted)]"
      >
        Checking session...
      </div>
    );
  }

  return <>{children}</>;
}
