import { create } from "zustand";
import { getMe } from "@/services/auth";
import { getToken } from "@/utils/cookie";

export type UserRole = "USER" | "CONTENT_REVIEWER" | "ADMIN" | (string & {});

export type User = {
  email: string;
  emailConfirmed: boolean;
  id: string;
  roles?: UserRole[];
  name?: string;
  fullName?: string;
  displayName?: string | null;
  userName?: string | null;
  username?: string;
  avatarUrl?: string;
  targetBand?: number | null;
  currentLevel?: string | null;
  studyFocus?: string | null;
  dailyMinutes?: number | null;
  onboardingCompleted?: boolean;
  consentAiMemory?: boolean;
  updatedAtUtc?: string;
  createdAt?: string;
};

export function hasUserRole(user: User | null | undefined, role: string): boolean {
  if (!user?.roles || !Array.isArray(user.roles)) return false;
  const target = role.trim().toUpperCase();
  return user.roles.some((r) => typeof r === "string" && r.trim().toUpperCase() === target);
}

export function isAdminUser(user: User | null | undefined): boolean {
  return hasUserRole(user, "ADMIN");
}

export function isContentReviewerUser(user: User | null | undefined): boolean {
  return hasUserRole(user, "CONTENT_REVIEWER");
}

export function isEditorialStaffUser(user: User | null | undefined): boolean {
  return isAdminUser(user) || isContentReviewerUser(user);
}

export function normalizeUser(raw: unknown): User | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === "string" ? rec.id : "";
  const email = typeof rec.email === "string" ? rec.email : "";
  if (!id && !email) return null;

  const roles = Array.isArray(rec.roles)
    ? rec.roles
        .filter((r): r is string => typeof r === "string" && r.trim().length > 0)
        .map((r) => r.trim().toUpperCase())
    : [];

  const userName =
    typeof rec.userName === "string"
      ? rec.userName
      : typeof rec.username === "string"
        ? rec.username
        : undefined;

  return {
    id,
    email,
    emailConfirmed: Boolean(rec.emailConfirmed),
    roles,
    name: typeof rec.name === "string" ? rec.name : undefined,
    fullName: typeof rec.fullName === "string" ? rec.fullName : undefined,
    displayName: typeof rec.displayName === "string" ? rec.displayName : null,
    userName: userName ?? null,
    username: userName,
    avatarUrl: typeof rec.avatarUrl === "string" ? rec.avatarUrl : undefined,
    targetBand: typeof rec.targetBand === "number" ? rec.targetBand : null,
    currentLevel: typeof rec.currentLevel === "string" ? rec.currentLevel : null,
    studyFocus: typeof rec.studyFocus === "string" ? rec.studyFocus : null,
    dailyMinutes: typeof rec.dailyMinutes === "number" ? rec.dailyMinutes : null,
    onboardingCompleted:
      typeof rec.onboardingCompleted === "boolean" ? rec.onboardingCompleted : undefined,
    consentAiMemory:
      typeof rec.consentAiMemory === "boolean" ? rec.consentAiMemory : undefined,
    updatedAtUtc: typeof rec.updatedAtUtc === "string" ? rec.updatedAtUtc : undefined,
    createdAt: typeof rec.createdAt === "string" ? rec.createdAt : undefined,
  };
}

type UserStore = {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
  clearUser: () => void;
  fetchUser: (force?: boolean) => Promise<User | null>;
};

let inFlightUserFetch: Promise<User | null> | null = null;

export const useUserStore = create<UserStore>((set, get) => ({
  user: null,
  loading: false,
  setUser: (u: User | null) => set({ user: u }),
  clearUser: () => {
    inFlightUserFetch = null;
    set({ user: null, loading: false });
  },
  fetchUser: async (force = false) => {
    const existing = get().user;
    if (existing && !force) return existing;

    if (!force && !getToken()) {
      return null;
    }

    if (inFlightUserFetch) {
      return inFlightUserFetch;
    }

    set({ loading: true });
    inFlightUserFetch = getMe()
      .then((res: any) => {
        const raw = res?.data?.data ?? res?.data ?? null;
        const data = normalizeUser(raw);
        set({ user: data });
        return data;
      })
      .catch(() => null)
      .finally(() => {
        inFlightUserFetch = null;
        set({ loading: false });
      });

    return inFlightUserFetch;
  },
}));
