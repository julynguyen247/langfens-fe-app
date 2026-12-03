import { create } from "zustand";
import { getMe } from "@/services/auth";
import { getToken } from "@/utils/cookie";

export type User = {
  email: string;
  emailConfirmed: boolean;
  id: string;
  name?: string;
  displayName?: string;
  username?: string;
  avatarUrl?: string;
  createdAt?: string;
};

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
        const data: User | null = res?.data?.data ?? res?.data ?? null;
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
