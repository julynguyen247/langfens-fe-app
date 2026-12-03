"use client";

import { RoleplayScenario, Difficulty, IeltsPart } from "@/types/speaking";
import { cn } from "@/lib/utils";

interface Props {
  scenario: RoleplayScenario;
  onSelect: (scenario: RoleplayScenario) => void;
  isLoading?: boolean;
}

const difficultyConfig: Record<Difficulty, { label: string; className: string }> = {
  BAND_5: { label: "Band 5", className: "bg-blue-50 text-blue-600 border-[2px] border-blue-200" },
  BAND_6: { label: "Band 6", className: "bg-blue-100 text-blue-700 border-[2px] border-blue-300" },
  BAND_7: { label: "Band 7", className: "bg-sky-50 text-sky-700 border-[2px] border-sky-200" },
  BAND_8: { label: "Band 8+", className: "bg-slate-100 text-slate-800 border-[2px] border-slate-300" },
};

const partConfig: Record<IeltsPart, { label: string }> = {
  PART_1: { label: "Part 1" },
  PART_2: { label: "Part 2" },
  PART_3: { label: "Part 3" },
  PART_4: { label: "Part 4" },
  SITUATIONAL: { label: "Situational" },
};

export function ScenarioCard({ scenario, onSelect, isLoading }: Props) {
  const difficulty = difficultyConfig[scenario.difficulty];
  const part = partConfig[scenario.ielts_part];

  return (
    <button
      onClick={() => onSelect(scenario)}
      disabled={isLoading}
      className={cn(
        "w-full text-left p-5 rounded-[2rem] border-[3px] transition-colors duration-200",
        "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2",
        "bg-white border-[var(--border)] hover:border-blue-400 hover:bg-[#EFF6FF]/40",
        isLoading && "opacity-50 cursor-not-allowed"
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <h3 className="font-semibold text-slate-900 truncate">
              {scenario.title}
            </h3>
            <span className={cn("px-2.5 py-0.5 text-xs font-semibold rounded-full shrink-0", difficulty.className)}>
              {difficulty.label}
            </span>
          </div>

          <p className="text-sm text-slate-600 mb-3 line-clamp-2">
            {scenario.context}
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="px-2.5 py-0.5 bg-slate-100 border-[2px] border-slate-200 rounded-lg font-medium text-slate-700">
              {part.label}
            </span>
            <span className="flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              ~{scenario.duration_min} min
            </span>
            <span className="flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              {scenario.turn_count_target} turns
            </span>
          </div>
        </div>

        <div className="shrink-0">
          <svg
            className="w-5 h-5 text-slate-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </div>
      </div>
    </button>
  );
}
