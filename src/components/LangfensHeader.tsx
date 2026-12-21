"use client";

import { logoutAndWipe } from "@/services/auth";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  isAdminUser,
  isContentReviewerUser,
  useUserStore,
} from "@/stores/userStore";
import { NotificationBell } from "./NotificationBell";

type SubTab = {
  label: string;
  href: string;
  exact?: boolean;
  matchPrefixes?: string[];
  excludePrefixes?: string[];
};

type HubTab = {
  key: "home" | "practice" | "speaking" | "assistant" | "learn" | "progress";
  label: string;
  href: string;
  matchPrefixes: string[];
  subTabs?: SubTab[];
};

const HEADER_TABS: HubTab[] = [
  {
    key: "home",
    label: "Home",
    href: "/home",
    matchPrefixes: ["/home"],
  },
  {
    key: "practice",
    label: "Practice",
    href: "/practice",
    matchPrefixes: ["/practice", "/writing", "/grammar", "/error-review"],
    subTabs: [
      { label: "Practice Bank", href: "/practice", excludePrefixes: ["/practice/writing"] },
      { label: "Writing Lab", href: "/writing", matchPrefixes: ["/writing", "/practice/writing"] },
      { label: "Grammar", href: "/grammar" },
      { label: "Error Review", href: "/error-review" },
    ],
  },
  {
    key: "speaking",
    label: "Speaking",
    href: "/speaking",
    matchPrefixes: ["/speaking"],
    subTabs: [
      { label: "Speaking Hub", href: "/speaking", exact: true },
      { label: "Read-Aloud Lab", href: "/speaking/read-aloud" },
      { label: "Roleplay", href: "/speaking/roleplay" },
    ],
  },
  {
    key: "assistant",
    label: "AI Tutor",
    href: "/assistant",
    matchPrefixes: ["/assistant"],
  },
  {
    key: "learn",
    label: "Learn",
    href: "/courses",
    matchPrefixes: ["/courses", "/flashcards", "/dictionary"],
    subTabs: [
      { label: "Courses", href: "/courses" },
      { label: "Flashcards", href: "/flashcards" },
      { label: "Dictionary", href: "/dictionary" },
    ],
  },
  {
    key: "progress",
    label: "Progress",
    href: "/analytics",
    matchPrefixes: ["/analytics", "/history", "/study-plan", "/achievements", "/leaderboard"],
    subTabs: [
      { label: "Analytics", href: "/analytics" },
      { label: "History", href: "/history" },
      { label: "Study Plan", href: "/study-plan" },
      { label: "Achievements", href: "/achievements" },
      { label: "Leaderboard", href: "/leaderboard" },
    ],
  },
];

function isHubActive(pathname: string, hub: HubTab): boolean {
  return hub.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}

function isSubTabActive(pathname: string, tab: SubTab): boolean {
  if (tab.excludePrefixes?.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return false;
  }
  if (tab.exact) return pathname === tab.href;
  const prefixes = tab.matchPrefixes ?? [tab.href];
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export default function LangfensHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const [userOpen, setUserOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const subNavRef = useRef<HTMLElement>(null);
  const mobileToggleBtnRef = useRef<HTMLButtonElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);

  const user = useUserStore((s) => s.user);
  const fetchUser = useUserStore((s) => s.fetchUser);

  const isAdmin = isAdminUser(user);
  const isReviewer = isContentReviewerUser(user);
  const showStaffLink = isAdmin || isReviewer;
  const staffLabel = isAdmin ? "Admin" : "Reviewer";
  const staffHref = isAdmin ? "/admin/dashboard" : "/admin/exams";

  const activeHub = HEADER_TABS.find((hub) => isHubActive(pathname, hub)) ?? null;
  const subTabs = activeHub?.subTabs ?? [];
  const hasSubBar = subTabs.length > 0;

  useEffect(() => {
    if (user) return;
    void fetchUser();
  }, [user, fetchUser]);

  useEffect(() => {
    setMobileNavOpen(false);
    setUserOpen(false);
    setNotifOpen(false);
    setRouteLoading(false);
  }, [pathname]);

  useEffect(() => {
    const activeEl = subNavRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeEl?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
  }, [pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const focusTarget =
      mobileNavRef.current?.querySelector<HTMLElement>('[aria-current="page"]') ??
      mobileNavRef.current?.querySelector<HTMLElement>("a, button");
    focusTarget?.focus();
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!userOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [userOpen]);

  useEffect(() => {
    if (!userOpen && !mobileNavOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (mobileNavOpen) {
          setMobileNavOpen(false);
          mobileToggleBtnRef.current?.focus();
        }
        if (userOpen) {
          setUserOpen(false);
          accountBtnRef.current?.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [userOpen, mobileNavOpen]);

  const displayName =
    user?.displayName ||
    user?.fullName ||
    user?.name ||
    user?.userName ||
    user?.email ||
    "User";
  const avatarUrl = user?.avatarUrl || "";
  const email = user?.email || "";

  const handleLogout = async () => {
    setRouteLoading(true);
    setUserOpen(false);
    setNotifOpen(false);
    setMobileNavOpen(false);
    await logoutAndWipe();
    router.replace("/auth/login");
  };

  return (
    <>
      {routeLoading && (
        <div className="fixed inset-x-0 top-0 z-[60]">
          <div className="h-1 w-full bg-[var(--primary)] animate-pulse rounded-b-full" />
        </div>
      )}

      <header className="fixed inset-x-0 top-0 z-50 bg-white/95 backdrop-blur-sm border-b-2 border-[#E2E8F0]">
        {/* Row 1: Primary flat tabs (zero dropdowns) */}
        <div className="h-16 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="h-full flex items-center justify-between gap-4">
            {/* Left: Brand */}
            <Link
              href="/home"
              onClick={() => pathname !== "/home" && setRouteLoading(true)}
              className="flex items-center shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
            >
              <span className="text-xl font-extrabold tracking-wide text-[#2563EB]">
                LANGFENS
              </span>
            </Link>

            {/* Center: Clean segmented flat tab bar */}
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-1 rounded-[16px] bg-[#F8FAFC] p-1 border border-[#E2E8F0]"
            >
              {HEADER_TABS.map((hub) => {
                const isActive = activeHub?.key === hub.key;
                return (
                  <Link
                    key={hub.key}
                    href={hub.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => pathname !== hub.href && setRouteLoading(true)}
                    className={`inline-flex h-9 items-center px-4 rounded-[12px] text-sm font-bold whitespace-nowrap transition-all duration-100 border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                      isActive
                        ? "bg-white text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                        : "border-transparent text-[#475569] hover:text-[#0F172A] hover:bg-white/70"
                    }`}
                  >
                    {hub.label}
                  </Link>
                );
              })}

              {showStaffLink && (
                <Link
                  href={staffHref}
                  onClick={() => !pathname.startsWith("/admin") && setRouteLoading(true)}
                  className={`inline-flex h-9 items-center px-3.5 rounded-[12px] text-sm font-bold whitespace-nowrap transition-all duration-100 border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                    pathname.startsWith("/admin")
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                      : "border-[#BFDBFE] bg-[#EFF6FF]/70 text-[#1D4ED8] hover:bg-[#EFF6FF]"
                  }`}
                >
                  {staffLabel}
                </Link>
              )}
            </nav>

            {/* Right: Notification Bell + Account + Mobile Toggle */}
            <div className="flex items-center shrink-0 gap-2 sm:gap-2.5">
              <NotificationBell
                open={notifOpen}
                onOpenChange={(next) => {
                  setNotifOpen(next);
                  if (next) {
                    setMobileNavOpen(false);
                    setUserOpen(false);
                  }
                }}
              />

              <div className="relative" ref={dropdownRef}>
                <button
                  ref={accountBtnRef}
                  type="button"
                  onClick={() => {
                    setUserOpen((v) => {
                      const next = !v;
                      if (next) {
                        setMobileNavOpen(false);
                        setNotifOpen(false);
                      }
                      return next;
                    });
                  }}
                  aria-expanded={userOpen}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] shadow-[0_2px_0_#BFDBFE] hover:border-[#1CB0F6] active:translate-y-[1px] active:shadow-none overflow-hidden transition-all duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} className="w-full h-full object-cover" alt="Avatar" />
                  ) : (
                    <span className="text-sm font-extrabold text-[#1D4ED8] leading-none pt-[1px]">
                      {initialsFromName(displayName)}
                    </span>
                  )}
                </button>

                {userOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2.5 w-64 rounded-[18px] bg-white border-2 border-[#E2E8F0] shadow-[0_6px_0_#CBD5E1] overflow-hidden z-50"
                  >
                    <div className="px-4 py-3.5 border-b border-[#E2E8F0]">
                      <p className="text-sm font-bold text-[#0F172A] truncate">{displayName}</p>
                      {email && email !== displayName && (
                        <p className="text-xs text-[#64748B] truncate mt-0.5">{email}</p>
                      )}
                      {showStaffLink && (
                        <span className="mt-1.5 inline-flex items-center rounded-full border border-[#93C5FD] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                          {staffLabel}
                        </span>
                      )}
                    </div>

                    <div className="py-1.5">
                      <Link
                        href="/profile"
                        role="menuitem"
                        onClick={() => {
                          setUserOpen(false);
                          if (!pathname.startsWith("/profile")) setRouteLoading(true);
                        }}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                      >
                        My Profile
                      </Link>
                      <Link
                        href="/onboarding"
                        role="menuitem"
                        onClick={() => {
                          setUserOpen(false);
                          if (!pathname.startsWith("/onboarding")) setRouteLoading(true);
                        }}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                      >
                        Study Goal Setup
                      </Link>
                      <Link
                        href="/settings/memory-privacy"
                        role="menuitem"
                        onClick={() => {
                          setUserOpen(false);
                          if (!pathname.startsWith("/settings")) setRouteLoading(true);
                        }}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                      >
                        Memory &amp; Privacy
                      </Link>
                      <Link
                        href="/bookmarks"
                        role="menuitem"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                      >
                        Bookmarks
                      </Link>
                      <Link
                        href="/notes"
                        role="menuitem"
                        onClick={() => setUserOpen(false)}
                        className="block w-full text-left px-4 py-2.5 text-sm font-semibold text-[#334155] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                      >
                        My Notes
                      </Link>
                      {showStaffLink && (
                        <Link
                          href={staffHref}
                          role="menuitem"
                          onClick={() => setUserOpen(false)}
                          className="block w-full text-left px-4 py-2.5 text-sm font-bold text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                        >
                          {isAdmin ? "Admin Workspace" : "Reviewer Workbench"}
                        </Link>
                      )}
                    </div>

                    <div className="border-t border-[#E2E8F0] py-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                      >
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                ref={mobileToggleBtnRef}
                type="button"
                onClick={() => {
                  setMobileNavOpen((v) => {
                    const next = !v;
                    if (next) {
                      setUserOpen(false);
                      setNotifOpen(false);
                    }
                    return next;
                  });
                }}
                aria-expanded={mobileNavOpen}
                aria-label="Toggle navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#2563EB] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
              >
                <span className="text-base font-bold leading-none" aria-hidden="true">
                  {mobileNavOpen ? "×" : "≡"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Contextual grouped sub-tabs (always visible when inside a multi-tab hub — zero dropdowns) */}
        {hasSubBar && (
          <div className={`border-t border-[#E2E8F0] bg-[#F8FAFC]/95 ${mobileNavOpen ? "hidden lg:block" : ""}`}>
            <nav
              ref={subNavRef}
              aria-label={`${activeHub?.label ?? "Section"} tabs`}
              className="mx-auto max-w-7xl px-2.5 sm:px-6 lg:px-8 h-11 flex items-center gap-1 sm:gap-1.5 overflow-x-auto"
            >
              {subTabs.map((tab) => {
                const active = isSubTabActive(pathname, tab);
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => pathname !== tab.href && setRouteLoading(true)}
                    className={`inline-flex h-8 items-center px-2 sm:px-3.5 rounded-[10px] text-xs font-bold whitespace-nowrap transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                      active
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]"
                        : "border-transparent text-[#475569] hover:text-[#0F172A] hover:bg-white"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        )}

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileNavOpen && (
          <nav
            ref={mobileNavRef}
            aria-label="Mobile navigation"
            className="lg:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[#E2E8F0] bg-white px-4 pt-4 pb-8 shadow-md"
          >
            <div className="mx-auto max-w-7xl space-y-4">
              {HEADER_TABS.map((hub) => {
                const hubActive = isHubActive(pathname, hub);
                return (
                  <div key={hub.key} className="space-y-1.5">
                    <Link
                      href={hub.href}
                      aria-current={hubActive ? "page" : undefined}
                      onClick={() => {
                        setMobileNavOpen(false);
                        if (pathname !== hub.href) setRouteLoading(true);
                      }}
                      className={`flex min-h-[44px] items-center rounded-xl border-2 px-3.5 py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                        hubActive
                          ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                      }`}
                    >
                      {hub.label}
                    </Link>
                    {hub.subTabs && (
                      <div className="grid grid-cols-2 gap-1.5 pl-2">
                        {hub.subTabs.map((tab) => {
                          const active = isSubTabActive(pathname, tab);
                          return (
                            <Link
                              key={tab.href}
                              href={tab.href}
                              aria-current={active ? "page" : undefined}
                              onClick={() => {
                                setMobileNavOpen(false);
                                if (!active) setRouteLoading(true);
                              }}
                              className={`flex min-h-[44px] items-center rounded-lg border px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                                active
                                  ? "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
                                  : "border-[#E2E8F0] bg-white text-[#334155]"
                              }`}
                            >
                              {tab.label}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
                <p className="text-xs font-bold text-[#64748B] px-1">Account</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <Link
                    href="/profile"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    My Profile
                  </Link>
                  <Link
                    href="/onboarding"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    Study Goal Setup
                  </Link>
                  <Link
                    href="/settings/memory-privacy"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    Memory &amp; Privacy
                  </Link>
                  <Link
                    href="/bookmarks"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    Bookmarks
                  </Link>
                  <Link
                    href="/notes"
                    onClick={() => setMobileNavOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#334155] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    My Notes
                  </Link>
                  {showStaffLink && (
                    <Link
                      href={staffHref}
                      onClick={() => setMobileNavOpen(false)}
                      className="flex min-h-[44px] items-center rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-2 text-xs font-bold text-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                    >
                      {staffLabel}
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-[#FECACA] bg-[#FFF1F2] px-3.5 py-2 text-sm font-bold text-[#DC2626] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </nav>
        )}
      </header>

      {mobileNavOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 top-16 z-40 bg-slate-900/25 lg:hidden"
        />
      )}

      <div className={hasSubBar ? "h-[108px]" : "h-16"} />
    </>
  );
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "U") + (parts[1]?.[0] ?? "")).toUpperCase();
}
