"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken, setTokenCookie, removeTokenCookie } from "@/utils/cookie";
import { apisAuth } from "@/utils/api.customize";

export interface AdminUser {
  id: string;
  email: string;
  emailConfirmed: boolean;
  roles: string[];
}

export const ADMIN_AUTH_KEY = "langfens_admin_auth";

export const ROLE_ADMIN = "ADMIN";
export const ROLE_CONTENT_REVIEWER = "CONTENT_REVIEWER";

function normalizeRoles(roles?: string[] | null): string[] {
  if (!roles || !Array.isArray(roles)) return [];
  return roles
    .filter((r): r is string => typeof r === "string" && r.trim().length > 0)
    .map((r) => r.trim().toUpperCase());
}

export function isAdminRole(roles?: string[] | null): boolean {
  return normalizeRoles(roles).includes(ROLE_ADMIN);
}

export function isContentReviewerRole(roles?: string[] | null): boolean {
  const norm = normalizeRoles(roles);
  return norm.includes(ROLE_CONTENT_REVIEWER) || norm.includes("CONTENTREVIEWER");
}

export function hasAdminPortalAccess(roles?: string[] | null): boolean {
  return isAdminRole(roles) || isContentReviewerRole(roles);
}

const REVIEWER_ALLOWED_PREFIXES = [
  "/admin/dashboard",
  "/admin/ai-workbench",
  "/admin/generate",
  "/admin/exams",
  "/admin/writing",
  "/admin/speaking",
  "/admin/questions",
  "/admin/kb",
];

export function canAccessAdminPath(roles: string[] | null | undefined, pathname: string): boolean {
  if (isAdminRole(roles)) return true;
  if (!isContentReviewerRole(roles)) return false;
  if (pathname === "/admin" || pathname === "/admin/login") return true;
  return REVIEWER_ALLOWED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + "/")
  );
}

export function getStoredAdminUser(): AdminUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ADMIN_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      "roles" in parsed &&
      Array.isArray(parsed.roles) &&
      hasAdminPortalAccess(parsed.roles)
    ) {
      return {
        id: typeof parsed.id === "string" ? parsed.id : "",
        email: typeof parsed.email === "string" ? parsed.email : "",
        emailConfirmed: Boolean(parsed.emailConfirmed),
        roles: parsed.roles,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setStoredAdminUser(user: AdminUser): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ADMIN_AUTH_KEY, JSON.stringify(user));
}

export function clearStoredAdminUser(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ADMIN_AUTH_KEY);
}

/**
 * Authenticates an administrator or content reviewer using auth-service.
 * Validates credentials via /auth/login and confirms ADMIN or CONTENT_REVIEWER role via /auth/me.
 */
export async function loginAdmin(
  email: string,
  pass: string
): Promise<{ success: boolean; message?: string }> {
  const normalizedEmail = email.trim();
  const password = pass.trim();

  if (!normalizedEmail || !password) {
    return { success: false, message: "Email and password are required." };
  }

  try {
    const loginRes = await apisAuth.post("/auth/login", {
      email: normalizedEmail,
      password,
    });

    const token =
      typeof loginRes.data?.data === "string"
        ? loginRes.data.data
        : typeof loginRes.data === "string"
        ? loginRes.data
        : null;

    if (!token) {
      return {
        success: false,
        message: loginRes.data?.message || "Login failed. No token received.",
      };
    }

    setTokenCookie(token);

    const meRes = await apisAuth.get("/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const userData = meRes.data?.data || meRes.data;
    const roles = Array.isArray(userData?.roles) ? userData.roles : [];

    if (!hasAdminPortalAccess(roles)) {
      removeTokenCookie();
      clearStoredAdminUser();
      return {
        success: false,
        message:
          "Access denied. Your account does not have administrator privileges (ADMIN or CONTENT_REVIEWER role required).",
      };
    }

    const adminUser: AdminUser = {
      id: userData?.id || "",
      email: userData?.email || normalizedEmail,
      emailConfirmed: Boolean(userData?.emailConfirmed),
      roles,
    };

    setStoredAdminUser(adminUser);
    return { success: true };
  } catch (err: unknown) {
    removeTokenCookie();
    clearStoredAdminUser();
    let errMsg = "Authentication failed. Please check your credentials.";
    if (err && typeof err === "object" && "response" in err) {
      const errResp = err as { response?: { data?: { message?: string; detail?: string } } };
      const data = errResp.response?.data;
      if (typeof data?.message === "string") errMsg = data.message;
      else if (typeof data?.detail === "string") errMsg = data.detail;
    }
    return { success: false, message: errMsg };
  }
}

export async function fetchCurrentAdminUser(): Promise<AdminUser | null> {
  const token = getToken();
  if (!token) {
    clearStoredAdminUser();
    return null;
  }

  try {
    const meRes = await apisAuth.get("/auth/me");
    const userData = meRes.data?.data || meRes.data;
    const roles = Array.isArray(userData?.roles) ? userData.roles : [];

    if (!hasAdminPortalAccess(roles)) {
      clearStoredAdminUser();
      removeTokenCookie();
      return null;
    }

    const adminUser: AdminUser = {
      id: userData?.id || "",
      email: userData?.email || "",
      emailConfirmed: Boolean(userData?.emailConfirmed),
      roles,
    };
    setStoredAdminUser(adminUser);
    return adminUser;
  } catch {
    clearStoredAdminUser();
    return null;
  }
}

export interface UseRequireAdminResult {
  user: AdminUser | null;
  isLoading: boolean;
  isAuthorized: boolean;
}

export function useRequireAdmin(
  redirectTo = "/admin/login",
  enabled = true
): UseRequireAdminResult {
  const router = useRouter();

  const [user, setUser] = useState<AdminUser | null>(null);
  const [isAuthorized, setIsAuthorized] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(enabled);

  useEffect(() => {
    if (!enabled) {
      setUser(null);
      setIsAuthorized(false);
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    const token = getToken();
    if (!token) {
      clearStoredAdminUser();
      setUser(null);
      setIsAuthorized(false);
      setIsLoading(false);
      router.replace(redirectTo);
      return;
    }

    const stored = getStoredAdminUser();
    if (stored && hasAdminPortalAccess(stored.roles)) {
      setUser(stored);
      setIsAuthorized(true);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }

    async function checkAuth() {
      const admin = await fetchCurrentAdminUser();
      if (isMounted) {
        if (admin && hasAdminPortalAccess(admin.roles)) {
          setUser(admin);
          setIsAuthorized(true);
        } else {
          clearStoredAdminUser();
          removeTokenCookie();
          setUser(null);
          setIsAuthorized(false);
          router.replace(redirectTo);
        }
        setIsLoading(false);
      }
    }

    void checkAuth();

    return () => {
      isMounted = false;
    };
  }, [router, redirectTo, enabled]);

  return { user, isLoading, isAuthorized };
}
