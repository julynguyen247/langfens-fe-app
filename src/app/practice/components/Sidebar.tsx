"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { GROUPS, GroupId } from "@/lib/practice.meta";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";

const SKILL_NODE_STYLES: Record<
  GroupId,
  {
    activeDot: string;
    activeRing: string;
    activeText: string;
    activeLine: string;
    activeItemBg: string;
    activeSubDot: string;
  }
> = {
  reading: {
    activeDot: "bg-[#2563EB] border-[#1D4ED8]",
    activeRing: "ring-4 ring-[#EFF6FF]",
    activeText: "text-[#2563EB]",
    activeLine: "bg-[#93C5FD]",
    activeItemBg:
      "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] font-bold shadow-[0_3px_0_#38BDF8]",
    activeSubDot: "bg-[#2563EB]",
  },
  listening: {
    activeDot: "bg-[#0F766E] border-[#115E59]",
    activeRing: "ring-4 ring-[#F0FDFA]",
    activeText: "text-[#0F766E]",
    activeLine: "bg-[#5EEAD4]",
    activeItemBg:
      "border-[#14B8A6] bg-[#F0FDFA] text-[#0F766E] font-bold shadow-[0_3px_0_#5EEAD4]",
    activeSubDot: "bg-[#0F766E]",
  },
  writing: {
    activeDot: "bg-[#D97706] border-[#B45309]",
    activeRing: "ring-4 ring-[#FFFBEB]",
    activeText: "text-[#B45309]",
    activeLine: "bg-[#FCD34D]",
    activeItemBg:
      "border-[#F59E0B] bg-[#FFFBEB] text-[#B45309] font-bold shadow-[0_3px_0_#FDE68A]",
    activeSubDot: "bg-[#D97706]",
  },
  speaking: {
    activeDot: "bg-[#7C3AED] border-[#6D28D9]",
    activeRing: "ring-4 ring-[#F5F3FF]",
    activeText: "text-[#7C3AED]",
    activeLine: "bg-[#C4B5FD]",
    activeItemBg:
      "border-[#A855F7] bg-[#F5F3FF] text-[#7C3AED] font-bold shadow-[0_3px_0_#DDD6FE]",
    activeSubDot: "bg-[#7C3AED]",
  },
};

export default function PracticeSidebar({
  className = "",
}: {
  className?: string;
}) {
  const params = useParams<{ group?: string }>();
  const searchParams = useSearchParams();

  const currentGroup = params.group as GroupId | undefined;
  const currentItem = searchParams.get("item") ?? undefined;

  const [openGroup, setOpenGroup] = useState<GroupId | null>(
    currentGroup || null
  );
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);

  useEffect(() => {
    if (currentGroup) setOpenGroup(currentGroup);
  }, [currentGroup]);

  const selectedId = useMemo(
    () =>
      currentGroup && currentItem ? `${currentGroup}:${currentItem}` : "",
    [currentGroup, currentItem]
  );

  const handleGroupClick = (group: GroupId) => {
    setOpenGroup(openGroup === group ? null : group);
  };

  const groupKeys = Object.keys(GROUPS) as GroupId[];

  return (
    <aside
      className={[
        "duo-card w-full lg:w-64 lg:shrink-0 lg:sticky lg:top-24 h-auto lg:max-h-[calc(100vh-7rem)] overflow-hidden flex flex-col",
        className,
      ].join(" ")}
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setMobileTreeOpen((v) => !v)}
        aria-expanded={mobileTreeOpen}
        className="w-full text-left p-5 flex items-center justify-between gap-3 lg:cursor-default"
      >
        <div>
          <h2 className="text-base font-extrabold text-[#0F172A]">Skill Tree</h2>
          <p className="text-xs font-medium text-[#64748B] mt-0.5">
            Choose your quest path
          </p>
        </div>
        <span className="lg:hidden rounded-full border-2 border-[#CBD5E1] bg-white px-3 py-1 text-xs font-bold text-[#334155] shadow-[0_2px_0_#CBD5E1]">
          {mobileTreeOpen ? "Hide" : "Browse"}
        </span>
      </button>

      {/* Skill Tree - Vertical Node Tree */}
      <div
        className={`${
          mobileTreeOpen ? "block" : "hidden"
        } lg:block flex-1 overflow-y-auto py-4 px-5 border-t-2 border-[#E2E8F0]`}
      >
        <div className="relative flex flex-col items-start">
          {groupKeys.map((g, groupIndex) => {
            const isCurrentGroup = currentGroup === g;
            const isOpen = openGroup === g;
            const styles = SKILL_NODE_STYLES[g];
            const isActive = isCurrentGroup;
            const isLastGroup = groupIndex === groupKeys.length - 1;
            const groupItems = GROUPS[g].items;

            return (
              <div
                key={g}
                className={`relative w-full ${!isLastGroup ? "pb-2" : ""}`}
              >
                {/* Upper stem from previous node into circle center */}
                {groupIndex > 0 && (
                  <div
                    className="pointer-events-none absolute left-[11px] top-0 h-5 w-[2px] bg-[#E2E8F0]"
                    aria-hidden="true"
                  />
                )}

                {/* Lower stem: continuous to next group, or to sub-items for last group */}
                {!isLastGroup ? (
                  <div
                    className={`pointer-events-none absolute left-[11px] top-5 bottom-0 w-[2px] ${
                      isActive && isOpen ? styles.activeLine : "bg-[#E2E8F0]"
                    }`}
                    aria-hidden="true"
                  />
                ) : (
                  isOpen && (
                    <div
                      className={`pointer-events-none absolute left-[11px] top-5 h-5 w-[2px] ${
                        isActive ? styles.activeLine : "bg-[#E2E8F0]"
                      }`}
                      aria-hidden="true"
                    />
                  )
                )}

                {/* Main skill node */}
                <button
                  type="button"
                  onClick={() => handleGroupClick(g)}
                  aria-expanded={isOpen}
                  className="relative z-10 flex w-full items-center gap-3 py-2 text-left transition-colors"
                >
                  {/* Node circle (24px, centered on left-[11px] 2px stem) */}
                  <div
                    className={`relative z-10 h-6 w-6 shrink-0 rounded-full border-2 flex items-center justify-center transition-colors ${
                      isActive
                        ? `${styles.activeDot} ${styles.activeRing}`
                        : "bg-white border-[#CBD5E1]"
                    }`}
                  >
                    {isActive && (
                      <span className="h-2 w-2 rounded-full bg-white" />
                    )}
                  </div>

                  {/* Label */}
                  <span
                    className={`text-sm font-semibold transition-colors ${
                      isActive ? styles.activeText : "text-[#334155] hover:text-[#0F172A]"
                    }`}
                  >
                    {GROUPS[g].title}
                  </span>

                  {/* Expand chevron */}
                  <svg
                    className={`ml-auto h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform duration-200 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {/* Sub-items (tree branches) */}
                {isOpen && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.15 }}
                    className="ml-[11px] pl-5 relative"
                  >
                    {groupItems.map((it, itemIndex) => {
                      const href = `/practice/${g}?item=${encodeURIComponent(
                        it.id
                      )}`;
                      const active = selectedId === `${g}:${it.id}`;
                      const isLastChild = itemIndex === groupItems.length - 1;

                      return (
                        <div key={it.id} className="relative">
                          {/* Last-group vertical stem segment aligned cleanly with left-[11px] */}
                          {isLastGroup && (
                            <div
                              className={`pointer-events-none absolute -left-5 top-0 w-[2px] ${
                                isLastChild ? "h-1/2" : "bottom-0"
                              } ${isActive ? styles.activeLine : "bg-[#E2E8F0]"}`}
                              aria-hidden="true"
                            />
                          )}

                          {/* Horizontal branch connector cleanly touching vertical stem */}
                          <div
                            className={`pointer-events-none absolute -left-5 top-1/2 w-5 h-[2px] -translate-y-1/2 ${
                              active ? styles.activeSubDot : "bg-[#E2E8F0]"
                            }`}
                            aria-hidden="true"
                          />

                          <Link
                            href={href}
                            className={`my-1 flex items-center gap-2 rounded-[12px] border-2 py-2 px-3 text-sm transition-all ${
                              active
                                ? styles.activeItemBg
                                : "border-transparent text-[#64748B] font-semibold hover:border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                            }`}
                          >
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                active ? styles.activeSubDot : "bg-[#CBD5E1]"
                              }`}
                            />
                            <span>{it.label}</span>
                          </Link>
                        </div>
                      );
                    })}
                  </motion.div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div
        className={`${
          mobileTreeOpen ? "block" : "hidden"
        } lg:block border-t-2 border-[#E2E8F0] p-4`}
      >
        <Link
          href="/grammar"
          className="block rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-4 py-3 shadow-[0_3px_0_#BFDBFE] transition-all hover:-translate-y-[1px] hover:border-[#38BDF8] hover:shadow-[0_4px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_2px_0_#BAE6FD]"
        >
          <span className="block text-sm font-extrabold text-[#1D4ED8]">
            Grammar Studio
          </span>
          <span className="block text-xs font-medium text-[#334155] mt-0.5">
            Drills, rules &amp; AI checker
          </span>
        </Link>
      </div>
    </aside>
  );
}
