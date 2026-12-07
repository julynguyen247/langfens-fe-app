"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useRequireAdmin,
  clearStoredAdminUser,
} from "./_lib/adminAuth";
import { logoutAndWipe } from "@/services/auth";
import { AdminRestrictedView } from "@/components/admin/AdminStateViews";

interface NavItem {
  name: string;
  description: string;
  href: string;
  adminOnly?: boolean;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  // Editorial (ADMIN & CONTENT_REVIEWER)
  {
    name: "Dashboard",
    description: "KPIs & quick actions",
    href: "/admin/dashboard",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
      </svg>
    ),
  },
  {
    name: "AI Workbench",
    description: "8-gate QA, patches & batch",
    href: "/admin/ai-workbench",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
      </svg>
    ),
  },
  {
    name: "AI Generation",
    description: "Run harness & evidence",
    href: "/admin/generate",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
  },
  {
    name: "Exams",
    description: "Reading, Listening & Grammar",
    href: "/admin/exams",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    ),
  },
  {
    name: "Writing Bank",
    description: "Tasks & RQ2 import",
    href: "/admin/writing",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
      </svg>
    ),
  },
  {
    name: "Speaking & Roleplay",
    description: "Prompts & CMS scenarios",
    href: "/admin/speaking",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
      </svg>
    ),
  },
  {
    name: "Question Bank",
    description: "Items & KC taxonomy",
    href: "/admin/questions",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375" />
      </svg>
    ),
  },
  {
    name: "Knowledge Base",
    description: "RAG manifest & reingest",
    href: "/admin/kb",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
      </svg>
    ),
  },
  // Administration (ADMIN only)
  {
    name: "Courses",
    description: "Course & lesson builder",
    href: "/admin/courses",
    adminOnly: true,
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342" />
      </svg>
    ),
  },
  {
    name: "Vocabulary & Dict",
    description: "Decks, words & import jobs",
    href: "/admin/vocabulary",
    adminOnly: true,
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 016-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C11.176 10.658 7.69 15.08 3 17.502m9.334-12.138c.896.061 1.785.147 2.666.257m-4.589 8.495a18.023 18.023 0 01-3.827-5.802" />
      </svg>
    ),
  },
  {
    name: "Users & RBAC",
    description: "Roles & permissions",
    href: "/admin/users",
    adminOnly: true,
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
    ),
  },
  {
    name: "AI Telemetry",
    description: "Ledger, cost & attempt stats",
    href: "/admin/telemetry",
    adminOnly: true,
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
      </svg>
    ),
  },
  {
    name: "Audit Logs",
    description: "Editorial & security trails",
    href: "/admin/audit-logs",
    adminOnly: true,
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    ),
  },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const desktopNavScrollRef = useRef<HTMLElement | null>(null);
  const isLoginPage = pathname === "/admin/login";
  const { user, isLoading, isAuthorized } = useRequireAdmin("/admin/login", !isLoginPage);

  useEffect(() => {
    const activeEl = desktopNavScrollRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [pathname, isAuthorized]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F8FAFC] text-[#0F172A]">
        <div className="w-10 h-10 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
        <p className="mt-4 text-sm font-medium text-[#64748B]">
          Verifying editorial &amp; administrator credentials...
        </p>
      </div>
    );
  }

  if (!isAuthorized) {
    return null;
  }

  const normalizedRoles = (user?.roles ?? []).map((r) => r.trim().toUpperCase());
  const isAdmin = normalizedRoles.includes("ADMIN") || normalizedRoles.includes("ROLE_ADMIN");
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const editorialItems = visibleItems.filter((item) => !item.adminOnly);
  const adminItems = visibleItems.filter((item) => item.adminOnly);
  const isRestrictedAdminRoute = NAV_ITEMS.some(
    (item) =>
      item.adminOnly &&
      (pathname === item.href || pathname.startsWith(item.href + "/"))
  );
  const routeAllowed = isAdmin || !isRestrictedAdminRoute;

  const handleLogout = async () => {
    try {
      await logoutAndWipe();
    } finally {
      clearStoredAdminUser();
      router.replace("/admin/login");
    }
  };

  const renderNavLink = (item: NavItem, isDesktop: boolean) => {
    const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
    return (
      <Link
        key={item.href}
        href={item.href}
        title={item.description}
        aria-current={isActive ? "page" : undefined}
        onClick={() => setMobileMenuOpen(false)}
        className={`flex items-center gap-2.5 px-2.5 ${
          isDesktop ? "py-1 [@media(min-height:840px)]:py-1.5" : "py-1.5"
        } rounded-[14px] text-sm transition-all border-2 ${
          isActive
            ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold shadow-[0_3px_0_#38BDF8]"
            : "text-[#334155] border-transparent hover:text-[#0F172A] hover:bg-[#F8FAFC]"
        }`}
      >
        <span className={isActive ? "text-[#2563EB]" : "text-[#64748B]"}>{item.icon}</span>
        <span className="flex flex-col min-w-0">
          <span className="truncate leading-snug">{item.name}</span>
          <span
            className={`hidden [@media(min-height:960px)]:block text-[11px] font-medium truncate ${
              isActive ? "text-[#1D4ED8]" : "text-[#64748B]"
            }`}
          >
            {item.description}
          </span>
        </span>
      </Link>
    );
  };

  const renderSidebarContent = (isDesktop: boolean) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div
        ref={
          isDesktop
            ? (el) => {
                desktopNavScrollRef.current = el;
              }
            : undefined
        }
        className="flex-1 overflow-y-auto"
      >
        <div className="h-14 flex items-center justify-between px-5 border-b-2 border-[#E2E8F0] sticky top-0 bg-white z-10">
          <Link href="/admin/dashboard" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-[12px] border-2 border-[#1D4ED8] bg-[#2563EB] shadow-[0_3px_0_#1D4ED8] inline-flex items-center justify-center font-bold text-xs text-white leading-none pt-[1px] tracking-tight">
              LF
            </div>
            <div className="flex flex-col leading-tight">
              <span className="font-bold text-[15px] text-[#0F172A] group-hover:text-[#2563EB] transition-colors">
                Langfens
              </span>
              <span className="text-[10px] uppercase font-bold tracking-widest text-[#2563EB]">
                {isAdmin ? "Admin Console" : "Editorial Studio"}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-[8px] text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
            aria-label="Close navigation"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav
          className={
            isDesktop
              ? "py-2 px-2.5 space-y-1.5 [@media(min-height:840px)]:py-2.5 [@media(min-height:840px)]:space-y-2.5"
              : "py-2.5 px-2.5 space-y-2.5"
          }
          aria-label="Admin navigation"
        >
          <div className="space-y-0.5">
            <p className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              Editorial Workbench
            </p>
            {editorialItems.map((item) => renderNavLink(item, isDesktop))}
          </div>

          {adminItems.length > 0 && (
            <div
              className={`space-y-0.5 ${
                isDesktop ? "pt-1.5 [@media(min-height:840px)]:pt-2" : "pt-2"
              } border-t-2 border-[#F1F5F9]`}
            >
              <p className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                Platform Admin
              </p>
              {adminItems.map((item) => renderNavLink(item, isDesktop))}
            </div>
          )}
        </nav>
      </div>

      <div className="py-2.5 border-t-2 border-[#E2E8F0] bg-[#F8FAFC] space-y-1.5 shrink-0">
        <div className="px-3">
          <div className="duo-card-sm px-3 py-2">
            <div className="text-xs font-bold text-[#0F172A] truncate" title={user?.email}>
              {user?.email || "Staff User"}
            </div>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded-full bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#93C5FD]">
                {isAdmin ? "ADMIN" : "CONTENT REVIEWER"}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#15803D] font-bold">
                <span className="w-2 h-2 rounded-full bg-[#58CC02]" />
                Verified
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-0.5">
          <Link
            href="/home"
            className="flex items-center gap-2.5 px-5 min-h-9 py-2 text-xs font-semibold text-[#334155] hover:text-[#0F172A] hover:bg-white transition-colors"
          >
            <svg className="w-4 h-4 text-[#64748B]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
            </svg>
            Exit to Learner App
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2.5 px-5 min-h-9 py-2 text-xs font-semibold text-[#DC2626] hover:bg-rose-50 transition-colors text-left w-full cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5.636 5.636a9 9 0 1012.728 0M12 3v9" />
            </svg>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[100] flex bg-[#F8FAFC] text-[#0F172A] font-sans antialiased select-text">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 border-r-2 border-[#E2E8F0] flex-col shrink-0">
        {renderSidebarContent(true)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] h-full border-r-2 border-[#E2E8F0] shadow-xl z-10">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Content Pane */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F8FAFC]">
        {/* Mobile Top Bar */}
        <header className="lg:hidden h-14 px-4 bg-white border-b-2 border-[#E2E8F0] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="h-9 w-9 -ml-1.5 inline-flex items-center justify-center rounded-[10px] text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
            aria-label="Open navigation"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>
          <span className="font-bold text-sm text-[#0F172A]">
            {isAdmin ? "Langfens Admin" : "Editorial Studio"}
          </span>
          <Link href="/home" className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]">
            Learner App
          </Link>
        </header>

        <div className="flex-1 overflow-y-auto">
          {routeAllowed ? children : <AdminRestrictedView pathname={pathname} />}
        </div>
      </div>
    </div>
  );
}
