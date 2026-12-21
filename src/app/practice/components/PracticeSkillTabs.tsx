"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { SKILL_THEMES, type SkillId } from "@/components/practice/colors";
import { normalizeSkillId, SKILL_ORDER } from "./practiceFilters";

function SkillTabIcon({ skill }: { skill: SkillId | "grammar" }) {
  if (skill === "reading") {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </svg>
    );
  }
  if (skill === "listening") {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
      </svg>
    );
  }
  if (skill === "writing") {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    );
  }
  if (skill === "speaking") {
    return (
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" x2="12" y1="19" y2="22" />
      </svg>
    );
  }
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="18" height="18" x="3" y="3" rx="3" />
      <path d="M7 8h10" />
      <path d="M7 12h10" />
      <path d="M7 16h6" />
    </svg>
  );
}

export function PracticeSkillTabs() {
  const params = useParams<{ group?: string }>();
  const activeSkill = normalizeSkillId(params?.group);

  return (
    <nav
      aria-label="IELTS Practice Skills"
      className="w-full border-b-2 border-[#E2E8F0] bg-white"
    >
      <div className="mx-auto max-w-[1380px] overflow-x-auto px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-max items-center justify-start sm:justify-center gap-1 py-2.5">
          {SKILL_ORDER.map((skill, idx) => {
            const isActive = activeSkill === skill;
            const theme = SKILL_THEMES[skill];

            return (
              <div key={skill} className="flex items-center">
                {idx > 0 && (
                  <span
                    className="mx-2 hidden h-4 w-[1.5px] bg-[#E2E8F0] sm:block"
                    aria-hidden="true"
                  />
                )}
                <Link
                  href={`/practice/${skill}`}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative inline-flex items-center gap-2 rounded-full border-2 px-4 py-1.5 text-sm font-extrabold transition-all ${
                    isActive
                      ? `${theme.activeTabBorder} ${theme.activeTabBg} ${theme.accentText} shadow-[0_2px_0_rgba(15,23,42,0.08)]`
                      : "border-transparent text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  }`}
                >
                  <span className={isActive ? theme.accentText : theme.iconText}>
                    <SkillTabIcon skill={skill} />
                  </span>
                  <span>{theme.label}</span>
                </Link>
              </div>
            );
          })}

          <span
            className="mx-2 hidden h-4 w-[1.5px] bg-[#E2E8F0] sm:block"
            aria-hidden="true"
          />

          <Link
            href="/grammar"
            className="inline-flex items-center gap-2 rounded-full border-2 border-transparent px-4 py-1.5 text-sm font-extrabold text-[#475569] transition-all hover:border-[#BBF7D0] hover:bg-[#F0FDF4] hover:text-[#15803D]"
          >
            <span className="text-[#16A34A]">
              <SkillTabIcon skill="grammar" />
            </span>
            <span>Grammar Studio</span>
          </Link>
        </div>
      </div>
    </nav>
  );
}
