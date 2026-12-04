"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { SkillBadge } from "@/components/ui/SkillBadge";
import type { PracticeItem } from "@/components/PracticeBank";
import type { SkillId } from "./colors";
import { PracticeMeta } from "./PracticeMeta";

type PracticeCardProps = {
  item: PracticeItem;
  index: number;
  skill: SkillId;
  onStart: (id: string) => void;
  loading?: boolean;
};

function StartSpinner() {
  return (
    <span
      className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
      aria-hidden="true"
    />
  );
}

function ArrowRightIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export function PracticeCard({
  item,
  index,
  skill,
  onStart,
  loading = false,
}: PracticeCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const hasImage = Boolean(item.imageUrl) && !imgFailed;

  const subParts: string[] = [];
  if (item.source) subParts.push(item.source);
  if (typeof item.lastScore === "number") {
    subParts.push(`Last attempt: ${String(item.lastScore)}`);
  }
  if (typeof item.attempts === "number" && item.attempts > 0) {
    subParts.push(
      `Attempted ${item.attempts} ${item.attempts === 1 ? "time" : "times"}`
    );
  }

  const hasMeta = Boolean(
    (typeof item.durationMin === "number" && item.durationMin >= 1) ||
      (typeof item.passages === "number" && item.passages >= 1) ||
      (typeof item.sections === "number" && item.sections >= 1) ||
      (typeof item.totalQuestions === "number" && item.totalQuestions >= 1)
  );

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03, duration: 0.3, ease: "easeOut" }}
      className="group relative flex h-full flex-col overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors duration-150 hover:border-[#2563EB]"
    >
      {/* Hero header */}
      {hasImage ? (
        <div className="relative aspect-[16/10] bg-[#EFF6FF] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.imageUrl}
            alt=""
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute top-3 left-3 z-10">
            <SkillBadge skill={skill} size="sm" />
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 z-10 p-4">
            <h3 className="line-clamp-2 text-base font-bold leading-snug text-white">
              {item.title}
            </h3>
          </div>
        </div>
      ) : (
        <div className="flex min-h-[136px] flex-col justify-between border-b border-[#E2E8F0] bg-[#EFF6FF] p-4">
          <div>
            <SkillBadge skill={skill} size="sm" />
          </div>
          <h3 className="mt-4 line-clamp-2 text-base font-bold leading-snug text-[#0F172A]">
            {item.title}
          </h3>
        </div>
      )}

      {/* Meta strip */}
      {hasMeta && (
        <div className="border-b border-[#F1F5F9] px-4 pt-3 pb-2.5">
          <PracticeMeta
            skill={skill}
            durationMin={item.durationMin}
            passages={item.passages}
            sections={item.sections}
            totalQuestions={item.totalQuestions}
          />
        </div>
      )}

      {/* Sub-line */}
      {subParts.length > 0 && (
        <div className="px-4 pt-2.5 pb-1 text-xs font-medium text-[#64748B]">
          {subParts.map((part, i) => (
            <span key={`p-${i}`}>
              {i > 0 && <span className="mx-1.5">·</span>}
              <SubPart part={part} />
            </span>
          ))}
        </div>
      )}

      {/* CTA footer */}
      <div
        className={`mt-auto px-4 ${subParts.length > 0 ? "pt-2.5 pb-4" : "pt-3.5 pb-4"}`}
      >
        <button
          type="button"
          onClick={() => onStart(item.id)}
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-transparent bg-[#2563EB] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
        >
          {loading ? (
            <StartSpinner />
          ) : (
            <>
              <span>Start practice</span>
              <ArrowRightIcon />
            </>
          )}
        </button>
      </div>
    </motion.article>
  );
}

function SubPart({ part }: { part: string }) {
  const match = part.match(/^Last attempt: (.+)$/);
  if (match) {
    return (
      <>
        <span>Last attempt: </span>
        <span className="font-bold text-[#2563EB] tabular-nums">
          {match[1]}
        </span>
      </>
    );
  }
  return <span className="tabular-nums">{part}</span>;
}
