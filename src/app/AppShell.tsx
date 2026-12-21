"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import LangfensHeader from "@/components/LangfensHeader";
import AuthWrapper, { markAuthClientHydrated } from "@/components/AuthWrapper";
import CopilotDrawer from "@/components/copilot/CopilotDrawer";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { cn } from "@/lib/utils";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const isLanding = pathname === "/";

  useEffect(() => {
    markAuthClientHydrated();
    useAttemptStore.getState().hydrate();
  }, []);

  const source = searchParams.get("source");
  const isObjectiveAttemptReview =
    pathname.startsWith("/attempts/") &&
    source !== "writing" &&
    source !== "speaking";

  const hideHeader =
    isLanding ||
    isObjectiveAttemptReview ||
    pathname.startsWith("/do-test") ||
    pathname.startsWith("/grammar/practice") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/placement") ||
    pathname.startsWith("/admin");

  const hideCopilot =
    isLanding ||
    pathname === "/flashcards/create" ||
    pathname.startsWith("/do-test") ||
    pathname.startsWith("/placement") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/assistant");

  const requireAuth =
    pathname.startsWith("/attempts") ||
    pathname.startsWith("/history") ||
    pathname.startsWith("/home") ||
    pathname.startsWith("/courses") ||
    pathname.startsWith("/dictionary") ||
    pathname.startsWith("/do-test") ||
    pathname.startsWith("/flashcards") ||
    pathname.startsWith("/placement") ||
    pathname.startsWith("/practice") ||
    pathname.startsWith("/writing") ||
    pathname.startsWith("/grammar") ||
    pathname.startsWith("/speaking") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/onboarding") ||
    pathname.startsWith("/assistant") ||
    pathname.startsWith("/achievements") ||
    pathname.startsWith("/leaderboard") ||
    pathname.startsWith("/analytics") ||
    pathname.startsWith("/notifications") ||
    pathname.startsWith("/study-plan") ||
    pathname.startsWith("/bookmarks") ||
    pathname.startsWith("/notes") ||
    pathname.startsWith("/error-review");

  const content = requireAuth ? (
    <AuthWrapper>{children}</AuthWrapper>
  ) : (
    children
  );

  return (
    <>
      {!hideHeader && <LangfensHeader />}
      <main
        className={cn(
          hideHeader ? "min-h-screen" : "min-h-[calc(100vh-4rem)]",
          !isLanding && "bg-[var(--background)]",
          !hideCopilot && "pb-24 sm:pb-20"
        )}
      >
        {content}
      </main>
      {!hideCopilot && <CopilotDrawer />}
    </>
  );
}
