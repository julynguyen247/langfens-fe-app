import type { ReactNode } from "react";
import PracticeSidebar from "./components/Sidebar";

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="w-full bg-[#F8FAFC]">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
          {/* Left Sidebar - Skill Tree */}
          <PracticeSidebar />

          {/* Right Content - Quest Board */}
          <div className="flex-1 min-w-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
