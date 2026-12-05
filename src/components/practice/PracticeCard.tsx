"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { PracticeItem } from "@/components/PracticeBank";
import { formatQuestionTypeLabel, type SkillId } from "./colors";
import {
  classifyPracticeItem,
  resolveMediaUrl,
} from "@/app/practice/components/practiceFilters";

type PracticeCardProps = {
  item: PracticeItem;
  index: number;
  skill: SkillId;
  onStart: (id: string) => void;
  loading?: boolean;
};

// Deterministic light/pastel Duolingo-inspired cover artwork (zero dark boxes)
const COVER_PALETTES = [
  { bg: "#EFF6FF", accent: "#BFDBFE", shape: "#60A5FA", ink: "#1D4ED8" },
  { bg: "#F0FDF4", accent: "#BBF7D0", shape: "#4ADE80", ink: "#15803D" },
  { bg: "#FFFBEB", accent: "#FDE68A", shape: "#FBBF24", ink: "#B45309" },
  { bg: "#F5F3FF", accent: "#DDD6FE", shape: "#A78BFA", ink: "#6D28D9" },
  { bg: "#F0FDFA", accent: "#99F6E4", shape: "#2DD4BF", ink: "#0F766E" },
  { bg: "#FFF1F2", accent: "#FECDD3", shape: "#FB7185", ink: "#BE123C" },
];

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function IllustratedCover({
  seed,
  index,
  skill,
}: {
  seed: string;
  index: number;
  skill: SkillId;
}) {
  const palette =
    COVER_PALETTES[(hashString(seed) + index * 2) % COVER_PALETTES.length];

  return (
    <svg
      viewBox="0 0 320 200"
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <rect width="320" height="200" fill={palette.bg} />
      <circle cx="276" cy="36" r="64" fill={palette.accent} opacity="0.65" />
      <circle cx="46" cy="176" r="56" fill={palette.accent} opacity="0.55" />
      <path
        d="M0 154 Q85 128 170 152 T320 144 L320 200 L0 200 Z"
        fill={palette.accent}
        opacity="0.45"
      />
      {/* Crisp central skill illustration */}
      <g transform="translate(124, 58)">
        <rect
          x="0"
          y="0"
          width="72"
          height="72"
          rx="20"
          fill="#FFFFFF"
          stroke={palette.shape}
          strokeWidth="3"
        />
        {skill === "reading" && (
          <g stroke={palette.ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M18 22h11a7 7 0 0 1 7 7v23a5 5 0 0 0-5-5H18z" />
            <path d="M54 22H43a7 7 0 0 0-7 7v23a5 5 0 0 1 5-5h13z" />
          </g>
        )}
        {skill === "listening" && (
          <g stroke={palette.ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M20 44v-8a16 16 0 0 1 32 0v8" />
            <rect x="18" y="42" width="8" height="12" rx="3" fill={palette.accent} />
            <rect x="46" y="42" width="8" height="12" rx="3" fill={palette.accent} />
          </g>
        )}
        {skill === "writing" && (
          <g stroke={palette.ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M22 52h28" />
            <path d="M26 44l18-18a4 4 0 1 1 6 6L32 50l-8 2z" fill={palette.accent} />
          </g>
        )}
        {skill === "speaking" && (
          <g stroke={palette.ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <rect x="30" y="18" width="12" height="22" rx="6" fill={palette.accent} />
            <path d="M22 36a14 14 0 0 0 28 0" />
            <path d="M36 50v6" />
          </g>
        )}
      </g>
    </svg>
  );
}

function buildCardBullets(
  item: PracticeItem,
  skill: SkillId,
  track: "ACADEMIC" | "GENERAL" | null
): string[] {
  const bullets: string[] = [];

  if (skill === "reading" || skill === "listening") {
    if (Array.isArray(item.questionTypeLabels) && item.questionTypeLabels.length > 0) {
      for (const lbl of item.questionTypeLabels) {
        const clean = lbl.trim();
        if (clean && !bullets.includes(clean)) bullets.push(clean);
      }
    } else if (Array.isArray(item.questionTypes) && item.questionTypes.length > 0) {
      for (const qt of item.questionTypes) {
        const label = formatQuestionTypeLabel(qt);
        if (label && !bullets.includes(label)) bullets.push(label);
      }
    }

    if (bullets.length === 0) {
      if (typeof item.totalQuestions === "number" && item.totalQuestions > 0) {
        bullets.push(`${item.totalQuestions} Questions`);
      }
      if (item.level) {
        const lvl = item.level.charAt(0).toUpperCase() + item.level.slice(1).toLowerCase();
        bullets.push(`${lvl} ${skill === "reading" ? "Reading" : "Listening"}`);
      } else {
        bullets.push(skill === "reading" ? "IELTS Reading Practice" : "IELTS Listening Practice");
      }
    }
    return bullets;
  }

  if (skill === "writing") {
    const isTask1 = item.partNumber === 1 || Number(item.examType) === 1;
    const trackLabel = track === "GENERAL" ? "General Training" : "Academic";
    const genre = item.categoryLabel || (isTask1 ? "Visual Report" : "Academic Essay");
    bullets.push(`${genre} · ${trackLabel}`);
    const minWords = item.minWords ?? (isTask1 ? 150 : 250);
    const mins = item.durationMin ?? (isTask1 ? 20 : 40);
    bullets.push(`Minimum ${minWords} words · ${mins} min`);
    if (Array.isArray(item.tags) && item.tags.length > 0) {
      bullets.push(item.tags.slice(0, 2).join(" · "));
    }
    return bullets;
  }

  // Speaking
  const category =
    item.categoryLabel ||
    (item.partNumber === 2
      ? "Cue Card (1–2 min)"
      : item.partNumber === 3
        ? "Two-Way Discussion"
        : "Personal Interview");
  bullets.push(category);
  if (Array.isArray(item.tags) && item.tags.length > 0) {
    bullets.push(`Topic: ${item.tags.slice(0, 2).join(", ")}`);
  }
  bullets.push("AI Pronunciation & Band Feedback");
  return bullets;
}

export function PracticeCard({
  item,
  index,
  skill,
  onStart,
  loading = false,
}: PracticeCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = resolveMediaUrl(item.imageUrl);
  const hasImage = Boolean(resolvedSrc) && !imgFailed;

  const { unitBadge, sourceName, track } = classifyPracticeItem(item, skill);
  const allBullets = buildCardBullets(item, skill, track);
  const visibleBullets = allBullets.slice(0, 3);
  const overflowCount = Math.max(0, allBullets.length - visibleBullets.length);

  // Top-left frosted badge: real global attempt count if > 0, else real exam specs
  const hasAttempts = typeof item.attempts === "number" && item.attempts > 0;
  let topLeftLabel: string;
  if (hasAttempts) {
    topLeftLabel = `${item.attempts!.toLocaleString("en-US")} ${
      item.attempts === 1 ? "attempt" : "attempts"
    }`;
  } else if (skill === "reading" || skill === "listening") {
    const parts: string[] = [];
    if (typeof item.totalQuestions === "number" && item.totalQuestions > 0) {
      parts.push(`${item.totalQuestions} Qs`);
    }
    if (typeof item.durationMin === "number" && item.durationMin >= 1) {
      parts.push(`${item.durationMin} min`);
    }
    topLeftLabel = parts.length > 0 ? parts.join(" · ") : "IELTS Practice";
  } else if (skill === "writing") {
    const minWords = item.minWords ?? (item.partNumber === 1 ? 150 : 250);
    const mins = item.durationMin ?? (item.partNumber === 1 ? 20 : 40);
    topLeftLabel = `${minWords}+ words · ${mins} min`;
  } else {
    const mins = item.durationMin ?? (item.partNumber === 2 ? 4 : 5);
    topLeftLabel = `${mins} min · Audio`;
  }

  // Right-side spec chip in the card eyebrow (complementary to top-left badge)
  const eyebrowSpec =
    skill === "reading" || skill === "listening"
      ? [
          typeof item.totalQuestions === "number" && item.totalQuestions > 0
            ? `${item.totalQuestions} Qs`
            : null,
          typeof item.durationMin === "number" && item.durationMin > 0
            ? `${item.durationMin}m`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : skill === "writing"
        ? `${item.durationMin ?? (item.partNumber === 1 ? 20 : 40)}m`
        : `${item.durationMin ?? (item.partNumber === 2 ? 4 : 5)}m`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.025, 0.2), duration: 0.22 }}
      className="h-full"
    >
      <button
        type="button"
        onClick={() => onStart(item.id)}
        disabled={loading}
        className="group relative flex h-full w-full flex-col overflow-hidden rounded-[20px] border-2 border-[#E2E8F0] bg-white text-left shadow-[0_4px_0_#E2E8F0] transition-all duration-150 hover:-translate-y-[2px] hover:border-[#38BDF8] hover:shadow-[0_6px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_2px_0_#BAE6FD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-80 cursor-pointer"
      >
        {/* Top Cover Thumbnail Zone */}
        <div className="relative aspect-[16/10] w-full overflow-hidden border-b-2 border-[#F1F5F9] bg-[#EFF6FF]">
          {hasImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={resolvedSrc}
              alt=""
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <IllustratedCover
              seed={`${item.id}-${item.title}`}
              index={index}
              skill={skill}
            />
          )}

          {/* Top-Left Frosted Light Pill (0 dark boxes, high contrast over any cover) */}
          <span className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-white/95 px-2.5 py-0.5 text-[11px] font-extrabold text-[#334155] shadow-sm backdrop-blur-sm tabular-nums">
            {hasAttempts ? (
              <svg className="h-3 w-3 text-[#2563EB]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            ) : (
              <svg className="h-3 w-3 text-[#2563EB]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15 14" />
              </svg>
            )}
            <span>{topLeftLabel}</span>
          </span>

          {/* Top-Right Completed / Band Pill */}
          {item.done && (
            <span className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full border-2 border-[#15803D] bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-extrabold text-[#15803D] shadow-[0_2px_0_#BBF7D0] tabular-nums">
              <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 6 9 17l-5-5" />
              </svg>
              <span>
                {typeof item.lastScore === "number" && item.lastScore > 0
                  ? `Band ${item.lastScore.toFixed(1)}`
                  : "Done"}
              </span>
            </span>
          )}

          {/* Bottom-Left Vibrant Color-Coded Unit Ribbon Pill (Passage 1/2/3 / Full Test) */}
          <span
            className={`absolute bottom-2.5 left-2.5 z-10 inline-flex items-center rounded-[10px] border-2 px-2.5 py-0.5 text-[11.5px] font-extrabold text-white shadow-[0_2px_0_rgba(15,23,42,0.18)] ${unitBadge.bgClass} ${unitBadge.borderClass}`}
          >
            {unitBadge.label}
          </span>

          {/* Loading overlay when navigating into exam */}
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
              <span
                className="h-7 w-7 animate-spin rounded-full border-[3px] border-[#DBEAFE] border-t-[#2563EB]"
                aria-label="Opening exercise"
              />
            </div>
          )}
        </div>

        {/* Bottom Metadata Body */}
        <div className="flex flex-1 flex-col p-3.5">
          {/* Source & Spec Eyebrow */}
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold text-[#64748B]">
            <span className="truncate">{sourceName}</span>
            {eyebrowSpec && (
              <span className="shrink-0 tabular-nums text-[#475569]">
                {eyebrowSpec}
              </span>
            )}
          </div>

          <h3 className="line-clamp-2 text-[14.5px] font-extrabold leading-[1.35] text-[#0F172A] transition-colors group-hover:text-[#1D4ED8]">
            {item.title}
          </h3>

          <ul className="mt-2.5 space-y-1 text-[12.5px] font-semibold text-[#475569]">
            {visibleBullets.map((bullet, i) => (
              <li key={i} className="flex items-start gap-1.5 leading-snug">
                <span
                  className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#94A3B8]"
                  aria-hidden="true"
                />
                <span className="line-clamp-1">{bullet}</span>
              </li>
            ))}
            {overflowCount > 0 && (
              <li className="pl-3 text-[11.5px] font-bold text-[#64748B]">
                +{overflowCount} more {overflowCount === 1 ? "type" : "types"}
              </li>
            )}
          </ul>
        </div>
      </button>
    </motion.div>
  );
}
