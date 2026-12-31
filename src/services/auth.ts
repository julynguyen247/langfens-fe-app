import { apisAuth } from "../utils/api.customize";
import { removeTokenCookie } from "../utils/cookie";
import { normalizeUser, useUserStore, type User } from "../stores/userStore";
import { useAttemptStore } from "../stores/useAttemptStore";
import { useLoadingStore } from "../stores/loading";
import { clearAllRoleplayOutboxes } from "../utils/roleplayOutbox";

export type UpdateProfilePayload = {
  displayName?: string;
  username?: string;
  targetBand?: number;
  currentLevel?: string;
  studyFocus?: string;
  dailyMinutes?: number;
  onboardingCompleted?: boolean;
  consentAiMemory?: boolean;
};

export async function loginWithGoogle(idToken: string) {
  const { data } = await apisAuth.post("/auth/login-google", {
    idToken,
  });
  return data;
}

export async function register(email: string, password: string) {
  const res = await apisAuth.post("/auth/register", {
    email,
    password,
  });
  return res;
}

export async function login(email: string, password: string) {
  const res = await apisAuth.post("/auth/login", {
    email,
    password,
  });
  return res;
}

export async function logout() {
  const res = await apisAuth.post("/auth/logout");
  return res;
}

export async function refresh() {
  const res = await apisAuth.post("/auth/refresh");
  return res;
}

export async function getMe() {
  const res = await apisAuth.get("/auth/me");
  return res;
}

export async function updateMeProfile(
  payload: UpdateProfilePayload
): Promise<User | null> {
  const res = await apisAuth.patch("/auth/me", payload);
  const raw = res?.data?.data ?? res?.data ?? null;
  const normalized = normalizeUser(raw);
  if (normalized) {
    useUserStore.getState().setUser(normalized);
  }
  return normalized;
}

export async function deleteMe() {
  const res = await apisAuth.delete("/auth/me");
  return res;
}

/**
 * Wipes all client-side session state, browser storage, cookies, and Zustand stores
 * so switching accounts or deleting an account leaks zero data.
 */
export function wipeAllClientAuthAndStorage(): void {
  try {
    useUserStore.getState().clearUser();
  } catch {
    // ignore store reset errors
  }
  try {
    useAttemptStore.getState().clear();
  } catch {
    // ignore store reset errors
  }
  try {
    useLoadingStore.getState().setLoading(false);
  } catch {
    // ignore store reset errors
  }

  removeTokenCookie();
  clearAllRoleplayOutboxes();

  if (typeof window !== "undefined") {
    try {
      window.localStorage.clear();
    } catch {
      // ignore storage errors
    }
    try {
      window.sessionStorage.clear();
    } catch {
      // ignore storage errors
    }
  }
}

export async function logoutAndWipe(): Promise<void> {
  try {
    await logout();
  } catch {
    // Always clear client state even if server session already expired
  } finally {
    wipeAllClientAuthAndStorage();
  }
}

export async function verifyEmail(email: string, otp: string) {
  const res = await apisAuth.get("/auth/verify", {
    params: { email, otp },
  });
  return res;
}

export async function resendEmail(email: string) {
  const res = await apisAuth.post("/auth/resend-otp", null, {
    params: { email },
  });
  return res;
}

export async function forgotPassword(email: string) {
  return apisAuth.post("/auth/forgot-password", null, { params: { email } });
}

export async function resendEmailForgot(email: string) {
  return apisAuth.post("/auth/resend-otp-reset-password", null, {
    params: { email },
  });
}

export async function verifyEmailForgot(
  email: string,
  otp: string,
  newPassword: string
) {
  return apisAuth.post("/auth/confirm-otp-reset-password", { email, otp, newPassword });
}
