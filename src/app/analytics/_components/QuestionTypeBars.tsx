"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  formatQuestionType,
  getAccuracyTier,
  type QuestionTypeAccuracy,
} from "../_lib/utils";

export interface QuestionTypeBarsProps {
  items: QuestionTypeAccuracy[];
}

type SkillTabKey = "ALL" | "READING" | "LISTENING" | "WRITING" | "SPEAKING";

const SKILL_TABS: { key: SkillTabKey; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "READING", label: "Reading" },
  { key: "LISTENING", label: "Listening" },
  { key: "WRITING", label: "Writing" },
  { key: "SPEAKING", label: "Speaking" },
];

const TIER_BG: Record<"high" | "mid" | "low", string> = {
  high: "bg-[#58CC02]",
  mid: "bg-[#FF9600]",
  low: "bg-[#FF4B4B]",
};

const TIER_TEXT: Record<"high" | "mid" | "low", string> = {
  high: "text-[#15803D]",
  mid: "text-[#B45309]",
  low: "text-[#B91C1C]",
};

export function QuestionTypeBars({ items }: QuestionTypeBarsProps) {
  const [tab, setTab] = useState<SkillTabKey>("ALL");

  const filtered = useMemo(() => {
    const base = tab === "ALL" ? items : items.filter((it) => matchesItemTab(it, tab));
    return [...base].sort((a, b) => b.accuracy - a.accuracy);
  }, [items, tab]);

  const duplicateLabels = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of filtered) {
      const lbl = formatQuestionType(it.type);
      counts.set(lbl, (counts.get(lbl) ?? 0) + 1);
    }
    return new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([lbl]) => lbl)
    );
  }, [filtered]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {SKILL_TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`h-8 px-3.5 rounded-full border-2 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8] active:translate-y-[1px] active:shadow-[0_1px_0_#38BDF8]"
                  : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:translate-y-[1px] active:shadow-[0_1px_0_#CBD5E1]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="text-sm text-[#64748B] py-8 text-center">
          No question-type data for this filter.
        </div>
      ) : (
        <div className="flex flex-col gap-3 max-h-72 overflow-y-auto pr-1">
          {filtered.map((item, idx) => {
            const pct = Math.max(0, Math.min(100, Math.round(item.accuracy)));
            const tier = getAccuracyTier(pct);
            const isDiagnostic = item.measurementKind === "diagnostic_mastery";
            const baseLabel = formatQuestionType(item.type);
            const skillShort = formatSkillPrefix(item.skill);
            const displayLabel =
              tab === "ALL" && skillShort && duplicateLabels.has(baseLabel)
                ? `${skillShort} · ${baseLabel}`
                : baseLabel;
            return (
              <div
                key={`${item.skill ?? "ALL"}-${item.type}-${idx}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[13.5rem_minmax(0,1fr)_2.75rem] items-center gap-x-3 gap-y-1.5"
              >
                <span
                  className="order-1 text-sm font-medium text-[#334155] leading-snug break-words sm:truncate"
                  title={isDiagnostic ? `${displayLabel} (diagnostic mastery)` : displayLabel}
                >
                  {displayLabel}{isDiagnostic ? " (mastery)" : ""}
                </span>
                <div
                  className="duo-progress-track order-3 col-span-2 w-full sm:order-2 sm:col-span-1"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                  aria-label={isDiagnostic ? `${baseLabel}: diagnostic mastery` : `${baseLabel}: question accuracy`}
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{
                      duration: 0.5,
                      delay: Math.min(idx * 0.04, 0.35),
                      ease: "easeOut",
                    }}
                    className={`h-full rounded-full duo-progress-shine ${TIER_BG[tier]}`}
                  />
                </div>
                <span
                  className={`order-2 sm:order-3 text-sm font-bold tabular-nums text-right shrink-0 ${TIER_TEXT[tier]}`}
                >
                  {pct}%
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function normaliseTypeKey(type: string): string {
  return type
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function formatSkillPrefix(skill: string | null | undefined): string {
  if (!skill) return "";
  const upper = skill.trim().toUpperCase();
  if (upper === "READING") return "Reading";
  if (upper === "LISTENING") return "Listening";
  if (upper === "WRITING") return "Writing";
  if (upper === "SPEAKING" || upper === "PRONUNCIATION") return "Speaking";
  return "";
}

function matchesItemTab(item: QuestionTypeAccuracy, tab: SkillTabKey): boolean {
  if (tab === "ALL") return true;
  const explicit = item.skill?.trim().toUpperCase();
  if (explicit) {
    if (explicit === "PRONUNCIATION") return tab === "SPEAKING";
    return explicit === tab;
  }
  return matchesTab(item.type, tab);
}

function matchesTab(type: string, tab: SkillTabKey): boolean {
  if (tab === "ALL") return true;
  const norm = normaliseTypeKey(type);

  const listeningTypes = new Set([
    "MCQ_SINGLE_LISTENING",
    "MCQ_MULTIPLE_LISTENING",
    "MCQ_SINGLE",
    "MCQ_MULTIPLE",
    "MULTIPLE_CHOICE",
    "MULTIPLE_CHOICE_SINGLE",
    "MULTIPLE_CHOICE_MULTIPLE",
    "MULTIPLE_CHOICE_SINGLE_IMAGE",
    "MULTIPLE_SELECTION",
    "MULTIPLE_SELECT",
    "FORM_COMPLETION",
    "NOTE_COMPLETION",
    "TABLE_COMPLETION",
    "TABLE_COMPLETION_LISTENING",
    "SENTENCE_COMPLETION",
    "SENTENCE_COMPLETION_LISTENING",
    "SUMMARY_COMPLETION",
    "SHORT_ANSWER",
    "SHORT_ANSWER_LISTENING",
    "MAP_LABEL",
    "MAP_LABELLING",
    "MAP_LABEL_LISTENING",
    "DIAGRAM_LABEL",
    "DIAGRAM_LABELLING",
    "DIAGRAM_LABEL_LISTENING",
    "FLOW_CHART",
    "MATCHING_FEATURES",
    "CLASSIFICATION",
  ]);
  const readingTypes = new Set([
    "MCQ_SINGLE",
    "MCQ_MULTIPLE",
    "MULTIPLE_CHOICE",
    "MULTIPLE_CHOICE_SINGLE",
    "MULTIPLE_CHOICE_MULTIPLE",
    "MULTIPLE_CHOICE_SINGLE_IMAGE",
    "MULTIPLE_SELECTION",
    "MULTIPLE_SELECT",
    "TRUE_FALSE_NOT_GIVEN",
    "T_F_NG",
    "YES_NO_NOT_GIVEN",
    "Y_N_NG",
    "NOT_GIVEN",
    "MATCHING_HEADING",
    "MATCHING_HEADINGS",
    "MATCHING_INFORMATION",
    "MATCHING_INFO",
    "MATCHING_FEATURES",
    "MATCHING_ENDINGS",
    "MATCHING_SENTENCE_ENDING",
    "MATCHING_SENTENCE_ENDINGS",
    "CLASSIFICATION",
    "SUMMARY_COMPLETION",
    "NOTE_COMPLETION",
    "FORM_COMPLETION",
    "TABLE_COMPLETION",
    "FLOW_CHART",
    "DIAGRAM_LABEL",
    "DIAGRAM_LABELLING",
    "MAP_LABEL",
    "MAP_LABELLING",
    "SENTENCE_COMPLETION",
    "SHORT_ANSWER",
  ]);

  if (tab === "LISTENING") return listeningTypes.has(norm) || norm.includes("LISTENING");
  if (tab === "READING") return readingTypes.has(norm) || norm.includes("READING");
  if (tab === "WRITING") return norm.includes("WRITING") || norm === "LONG_TEXT" || norm === "ESSAY";
  if (tab === "SPEAKING")
    return norm.includes("SPEAKING") || norm.includes("PRONUNCIATION") || norm === "AUDIO_RESPONSE";
  return true;
}

export default QuestionTypeBars;
