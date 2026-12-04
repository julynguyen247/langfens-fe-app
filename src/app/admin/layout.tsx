"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRequireAdmin, clearStoredAdminUser } from "./_lib/adminAuth";
import { removeTokenCookie } from "@/utils/cookie";
import { apisAuth } from "@/utils/api.customize";

const NAV_ITEMS = [
  {
    name: "AI Exam Generation",
    description: "Author & verify drafts",
    href: "/admin/generate",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
      </svg>
    ),
  },
  {
    name: "Exams",
    description: "Drafts, review & publish",
    href: "/admin/exams",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    ),
  },
  {
    name: "Question Bank",
    description: "Browse indexed items",
    href: "/admin/questions",
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 5.625c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125m16.5 5.625c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125" />
      </svg>
    ),
  },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isLoginPage = pathname === "/admin/login";
  const { user, isLoading, isAuthorized } = useRequireAdmin("/admin/login", !isLoginPage);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F8FAFC] text-[#0F172A]">
        <div className="w-10 h-10 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
        <p className="mt-4 text-sm font-medium text-[#64748B]">
          Verifying administrator credentials...
        </p>
      </div>
    );
  }

  if (!isAuthorized) {
    return null;
  }

  const handleLogout = async () => {
    try {
      await apisAuth.post("/auth/logout");
    } catch {
      // ignore
    } finally {
      clearStoredAdminUser();
      removeTokenCookie();
      router.replace("/admin/login");
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="h-14 flex items-center justify-between px-5 border-b-2 border-[#E2E8F0]">
          <Link href="/admin/exams" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-[12px] border-2 border-[#1D4ED8] bg-[#2563EB] shadow-[0_3px_0_#1D4ED8] inline-flex items-center justify-center font-bold text-xs text-white leading-none pt-[1px] tracking-tight">
              LF
            </div>
            <div className="flex flex-col leading-tight">
              <span className="font-bold text-[15px] text-[#0F172A] group-hover:text-[#2563EB] transition-colors">
                Langfens
              </span>
              <span className="text-[10px] uppercase font-bold tracking-widest text-[#2563EB]">
                Exam Admin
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

        <nav className="py-4 px-3 space-y-1.5" aria-label="Admin navigation">
          <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Workspace
          </p>
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-[14px] text-sm transition-all border-2 ${
                  isActive
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold shadow-[0_3px_0_#38BDF8]"
                    : "text-[#334155] border-transparent hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                }`}
              >
                <span className={isActive ? "text-[#2563EB]" : "text-[#64748B]"}>
                  {item.icon}
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="truncate leading-snug">{item.name}</span>
                  <span className={`text-[11px] font-medium truncate ${isActive ? "text-[#1D4ED8]" : "text-[#64748B]"}`}>
                    {item.description}
                  </span>
                </span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="py-4 border-t-2 border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
        <div className="px-4">
          <div className="duo-card-sm px-3.5 py-2.5">
            <div className="text-xs font-bold text-[#0F172A] truncate" title={user?.email}>
              {user?.email || "Administrator"}
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded-full bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#93C5FD]">
                Admin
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
            className="flex items-center gap-2.5 px-5 py-2 text-xs font-semibold text-[#334155] hover:text-[#0F172A] hover:bg-white transition-colors"
          >
            <svg className="w-4 h-4 text-[#64748B]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
            </svg>
            Exit to Learner App
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-2.5 px-5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-rose-50 transition-colors text-left w-full cursor-pointer"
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
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] h-full border-r-2 border-[#E2E8F0] shadow-xl z-10">
            {sidebarContent}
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
          <span className="font-bold text-sm text-[#0F172A]">Langfens Admin</span>
          <Link href="/home" className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8]">
            Learner App
          </Link>
        </header>

        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}
