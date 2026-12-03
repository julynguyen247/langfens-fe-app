"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken } from "@/utils/cookie";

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
    return Boolean(getToken());
  });

  useEffect(() => {
    clientHydrated = true;
    const token = getToken();

    if (!token) {
      setChecked(false);
      router.replace("/auth/login");
      return;
    }

    setChecked(true);
  }, [router]);

  if (!checked) {
    return null;
  }

  return <>{children}</>;
}
