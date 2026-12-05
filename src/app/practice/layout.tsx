import type { ReactNode } from "react";
import { Suspense } from "react";
import PracticeSidebar from "./components/Sidebar";
import { PracticeSkillTabs } from "./components/PracticeSkillTabs";

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-[#F8FAFC]">
      <PracticeSkillTabs />

      <div className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-6">
          <Suspense fallback={<div className="hidden lg:block w-[264px] shrink-0" />}>
            <PracticeSidebar />
          </Suspense>

          <div className="flex-1 min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
