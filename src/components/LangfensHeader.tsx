"use client";

import { logout } from "@/services/auth";
import { removeTokenCookie } from "@/utils/cookie";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useUserStore } from "@/stores/userStore";
import { NotificationBell } from "./NotificationBell";

const NAV_ITEMS: Array<{ label: string; href: string; matchPrefixes?: string[] }> = [
  { label: "Home", href: "/home" },
  { label: "Practice", href: "/practice", matchPrefixes: ["/practice", "/writing", "/speaking"] },
  { label: "Grammar", href: "/grammar" },
  { label: "Courses", href: "/courses" },
  { label: "Vocabulary", href: "/flashcards" },
  { label: "Dictionary", href: "/dictionary" },
  { label: "History", href: "/history" },
  { label: "Analytics", href: "/analytics" },
  { label: "Study Plan", href: "/study-plan" },
];

function isNavItemActive(pathname: string, item: (typeof NAV_ITEMS)[number]): boolean {
  if (item.matchPrefixes?.length) {
    return item.matchPrefixes.some((prefix) => pathname.startsWith(prefix));
  }
  return pathname.startsWith(item.href);
}

export default function LangfensHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const [userOpen, setUserOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const user = useUserStore((s) => s.user);
  const fetchUser = useUserStore((s) => s.fetchUser);
  const clearUser = useUserStore((s) => s.clearUser);

  useEffect(() => {
    if (user) return;
    void fetchUser();
  }, [user, fetchUser]);

  useEffect(() => {
    setMobileNavOpen(false);
    setUserOpen(false);
    setRouteLoading(false);
  }, [pathname]);

  useEffect(() => {
    if (!userOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setUserOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [userOpen]);

  const userRecord = user as (typeof user & { fullName?: string; name?: string; displayName?: string; avatarUrl?: string }) | null;
  const displayName = userRecord?.fullName || userRecord?.name || userRecord?.displayName || user?.email || "User";
  const avatarUrl = userRecord?.avatarUrl || "";
  const email = user?.email || "";

  const handleProfile = () => {
    setUserOpen(false);
    if (!pathname.startsWith("/profile")) setRouteLoading(true);
    router.push("/profile");
  };

  const handleLogout = async () => {
    try {
      setRouteLoading(true);
      await logout();
      localStorage.removeItem("access_token");
      removeTokenCookie();
      clearUser();
      router.replace("/auth/login");
    } catch {
      setRouteLoading(false);
    }
  };

  return (
    <>
      {/* Loading bar */}
      {routeLoading && (
        <div className="fixed inset-x-0 top-0 z-[60]">
          <div className="h-1 w-full bg-[var(--primary)] animate-pulse rounded-b-full" />
        </div>
      )}

      {/* Header */}
      <header className="fixed inset-x-0 top-0 z-50 h-16 bg-white/95 backdrop-blur-sm border-b-2 border-[#E2E8F0]">
        <div className="mx-auto h-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="h-full flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-4">
            {/* Left: Logo */}
            <Link
              href="/home"
              onClick={() => pathname !== "/home" && setRouteLoading(true)}
              className="flex items-center justify-self-start"
            >
              <span className="text-xl font-extrabold tracking-wide text-[#2563EB]">
                LANGFENS
              </span>
            </Link>

            {/* Center: Text-only Navigation (desktop 1024px+) */}
            <nav className="hidden lg:flex items-center justify-self-center gap-0.5 xl:gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = isNavItemActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => !isActive && setRouteLoading(true)}
                    className={`inline-flex h-9 items-center px-3 xl:px-3.5 rounded-[12px] text-xs xl:text-sm font-bold whitespace-nowrap transition-all duration-100 border-2 ${
                      isActive
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                        : "border-transparent text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Notification Bell + User Avatar + Mobile/Tablet Menu Toggle */}
            <div className="flex items-center justify-self-end gap-2 sm:gap-2.5">
              <NotificationBell />

              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserOpen((v) => !v)}
                  aria-expanded={userOpen}
                  aria-haspopup="menu"
                  aria-label="User account menu"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] shadow-[0_2px_0_#BFDBFE] hover:border-[#1CB0F6] active:translate-y-[1px] active:shadow-none overflow-hidden transition-all duration-100"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} className="w-full h-full object-cover" alt="Avatar" />
                  ) : (
                    <span className="text-sm font-extrabold text-[#1D4ED8] leading-none pt-[1px]">
                      {initialsFromName(displayName)}
                    </span>
                  )}
                </button>

                {/* Dropdown Menu */}
                {userOpen && (
                  <div role="menu" className="absolute right-0 top-full mt-2.5 w-60 rounded-[18px] bg-white border-2 border-[#E2E8F0] shadow-[0_6px_0_#CBD5E1] overflow-hidden">
                    <div className="px-4 py-3.5 border-b border-[#E2E8F0]">
                      <p className="text-sm font-bold text-[#0F172A] truncate">{displayName}</p>
                      {email && email !== displayName && (
                        <p className="text-xs text-[#64748B] truncate mt-0.5">{email}</p>
                      )}
                    </div>

                    <div className="py-1.5">
                      <button
                        type="button"
                        onClick={handleProfile}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
                      >
                        My Profile
                      </button>
                      <Link
                        href="/bookmarks"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
                      >
                        Bookmarks
                      </Link>
                      <Link
                        href="/notes"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
                      >
                        My Notes
                      </Link>
                      <Link
                        href="/achievements"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
                      >
                        Achievements
                      </Link>
                      <Link
                        href="/leaderboard"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors"
                      >
                        Leaderboard
                      </Link>
                    </div>

                    <div className="border-t border-[#E2E8F0] py-1.5">
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-[#DC2626] hover:bg-red-50 transition-colors"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMobileNavOpen((v) => !v)}
                aria-expanded={mobileNavOpen}
                aria-label="Toggle navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#2563EB] transition-colors duration-150"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                  {mobileNavOpen ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Panel */}
        {mobileNavOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-3 shadow-md"
          >
            <div className="mx-auto max-w-7xl grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NAV_ITEMS.map((item) => {
                const isActive = isNavItemActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      setMobileNavOpen(false);
                      if (!isActive) setRouteLoading(true);
                    }}
                    className={`inline-flex h-10 items-center justify-center px-3 rounded-[10px] text-sm font-semibold text-center whitespace-nowrap transition-colors duration-150 border ${
                      isActive
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                        : "bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:border-[#2563EB] hover:text-[#2563EB]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      {/* Header spacer */}
      <div className="h-16" />
    </>
  );
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "U") + (parts[1]?.[0] ?? "")).toUpperCase();
}
