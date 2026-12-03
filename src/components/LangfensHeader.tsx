"use client";

import { logout } from "@/services/auth";
import { removeTokenCookie } from "@/utils/cookie";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useUserStore } from "@/stores/userStore";
import { NotificationBell } from "./NotificationBell";

const NAV_ITEMS = [
  { label: "Home", href: "/home" },
  { label: "Practice", href: "/practice" },
  { label: "Grammar", href: "/grammar" },
  { label: "Vocabulary", href: "/flashcards" },
  { label: "Dictionary", href: "/dictionary" },
  { label: "History", href: "/history" },
  { label: "Analytics", href: "/analytics" },
  { label: "Bookmarks", href: "/bookmarks" },
  { label: "Study Plan", href: "/study-plan" },
];

export default function LangfensHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const [userOpen, setUserOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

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
    return () => {
      if (closeTimeoutRef.current) {
        clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const displayName = user?.email || "User";
  const avatarUrl = (user as any)?.avatarUrl || "";
  const email = user?.email || "";

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setUserOpen(true);
  };

  const handleMouseLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setUserOpen(false);
    }, 300);
  };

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
      <header className="fixed inset-x-0 top-0 z-50 bg-white border-b-[3px] border-[var(--border)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between">
            {/* Left: Logo */}
            <Link
              href="/home"
              onClick={() => pathname !== "/home" && setRouteLoading(true)}
              className="flex items-center"
            >
              <span
                className="text-xl font-bold tracking-wide text-[var(--primary)]"
                style={{ fontFamily: "var(--font-heading)" }}
              >
                LANGFENS
              </span>
            </Link>

            {/* Center: Text-only Navigation (desktop 1024px+) */}
            <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => !isActive && setRouteLoading(true)}
                    className={`px-2.5 xl:px-3.5 py-1.5 rounded-full text-xs xl:text-sm font-semibold whitespace-nowrap transition-all duration-150 border-[2px] ${
                      isActive
                        ? "bg-[var(--primary)] text-white border-[var(--primary-dark)]"
                        : "border-transparent text-[var(--text-muted)] hover:text-[var(--foreground)] hover:bg-[var(--border-light)]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Notification Bell + User Avatar + Mobile/Tablet Menu Toggle */}
            <div className="flex items-center gap-2 sm:gap-3">
              <NotificationBell />

              <div
                className="relative"
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
              >
                <button
                  type="button"
                  onClick={() => setUserOpen((v) => !v)}
                  aria-expanded={userOpen}
                  aria-label="User account menu"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full border-[2px] border-[var(--border)] bg-[var(--primary-light)] hover:border-[var(--primary)] transition-all duration-150"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} className="w-10 h-10 rounded-full object-cover" alt="Avatar" />
                  ) : (
                    <span
                      className="text-sm font-bold text-[var(--primary)]"
                      style={{ fontFamily: "var(--font-heading)" }}
                    >
                      {initialsFromName(displayName)}
                    </span>
                  )}
                </button>

                {/* Dropdown Menu */}
                {userOpen && (
                  <div
                    className="absolute right-0 top-full mt-2 w-60 rounded-[2rem] bg-white border-[3px] border-[var(--border)] overflow-hidden"
                    onMouseEnter={handleMouseEnter}
                    onMouseLeave={handleMouseLeave}
                  >
                    <div className="p-4 border-b-[2px] border-[var(--border)]">
                      <p className="font-bold text-[var(--foreground)] truncate">{displayName}</p>
                      <p className="text-sm text-[var(--text-muted)] truncate">{email}</p>
                    </div>

                    <div className="py-2">
                      <button
                        onClick={handleProfile}
                        className="w-full text-left px-5 py-3 text-sm font-semibold text-[var(--text-body)] hover:bg-[var(--primary-light)] transition-colors"
                      >
                        My Profile
                      </button>
                      <Link
                        href="/achievements"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-5 py-3 text-sm font-semibold text-[var(--text-body)] hover:bg-[var(--primary-light)] transition-colors"
                      >
                        Achievements
                      </Link>
                      <Link
                        href="/leaderboard"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-5 py-3 text-sm font-semibold text-[var(--text-body)] hover:bg-[var(--primary-light)] transition-colors"
                      >
                        Leaderboard
                      </Link>
                      <Link
                        href="/notes"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-5 py-3 text-sm font-semibold text-[var(--text-body)] hover:bg-[var(--primary-light)] transition-colors"
                      >
                        My Notes
                      </Link>
                    </div>

                    <div className="border-t-[2px] border-[var(--border)] py-2">
                      <button
                        onClick={handleLogout}
                        className="w-full text-left px-5 py-3 text-sm font-semibold text-[var(--destructive)] hover:bg-[var(--destructive-light)] transition-colors"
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
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border-[2px] border-[var(--border)] bg-white text-[var(--foreground)] hover:border-[var(--primary)] transition-all duration-150"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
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
            className="lg:hidden border-t-[2px] border-[var(--border)] bg-white px-4 py-3"
          >
            <div className="mx-auto max-w-7xl grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      setMobileNavOpen(false);
                      if (!isActive) setRouteLoading(true);
                    }}
                    className={`px-3 py-2.5 rounded-full text-sm font-semibold text-center whitespace-nowrap transition-all duration-150 border-[2px] ${
                      isActive
                        ? "bg-[var(--primary)] text-white border-[var(--primary-dark)]"
                        : "bg-[var(--background)] border-[var(--border)] text-[var(--text-body)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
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
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] + (parts[1]?.[0] || "")).toUpperCase();
}
