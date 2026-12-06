"use client";

export type SkillTabKey = "all" | "reading" | "listening" | "writing" | "speaking" | "placement";
export type TimeRangeKey = "7d" | "30d" | "90d" | "all";
export type ExamTypeFilter = "all" | "academic" | "general";
export type SortKey = "newest" | "highest" | "lowest";

export interface FilterBarProps {
  activeSkill: SkillTabKey;
  counts: Record<SkillTabKey, number>;
  onSkillChange: (next: SkillTabKey) => void;

  timeRange: TimeRangeKey;
  onTimeRangeChange: (next: TimeRangeKey) => void;

  examType: ExamTypeFilter;
  onExamTypeChange: (next: ExamTypeFilter) => void;
  showExamTypeFilter?: boolean;

  sort: SortKey;
  onSortChange: (next: SortKey) => void;

  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

const SKILL_TABS: Array<{ key: SkillTabKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "reading", label: "Reading" },
  { key: "listening", label: "Listening" },
  { key: "writing", label: "Writing" },
  { key: "speaking", label: "Speaking" },
  { key: "placement", label: "Placement" },
];

const TIME_OPTIONS: Array<{ key: TimeRangeKey; label: string }> = [
  { key: "all", label: "All time" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
];

const EXAM_OPTIONS: Array<{ key: ExamTypeFilter; label: string }> = [
  { key: "all", label: "All exams" },
  { key: "academic", label: "Academic" },
  { key: "general", label: "General Training" },
];

const SORT_OPTIONS: Array<{ key: SortKey; label: string }> = [
  { key: "newest", label: "Newest first" },
  { key: "highest", label: "Highest band" },
  { key: "lowest", label: "Lowest band" },
];

function SelectChevron() {
  return (
    <svg
      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#64748B]"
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
  );
}

const SELECT_CLASS =
  "duo-input h-9 pl-3 pr-8 text-xs font-bold text-[#334155] appearance-none cursor-pointer";

export function FilterBar({
  activeSkill,
  counts,
  onSkillChange,
  timeRange,
  onTimeRangeChange,
  examType,
  onExamTypeChange,
  showExamTypeFilter = true,
  sort,
  onSortChange,
  hasActiveFilters,
  onClearFilters,
}: FilterBarProps) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
      {/* Skill tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {SKILL_TABS.map((tab) => {
          const isActive = activeSkill === tab.key;
          const count = counts[tab.key] ?? 0;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSkillChange(tab.key)}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-bold border-2 transition-all cursor-pointer ${
                isActive
                  ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:translate-y-[2px] active:shadow-[0_1px_0_#38BDF8]"
                  : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:translate-y-[2px] active:shadow-[0_1px_0_#CBD5E1]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums leading-none pt-[1px] ${
                  isActive
                    ? "bg-[#2563EB] text-white"
                    : "bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline filter controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <select
            aria-label="Time range"
            value={timeRange}
            onChange={(e) => onTimeRangeChange(e.target.value as TimeRangeKey)}
            className={SELECT_CLASS}
          >
            {TIME_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          <SelectChevron />
        </div>

        {showExamTypeFilter && (
          <div className="relative">
            <select
              aria-label="Exam type"
              value={examType}
              onChange={(e) => onExamTypeChange(e.target.value as ExamTypeFilter)}
              className={SELECT_CLASS}
            >
              {EXAM_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
            <SelectChevron />
          </div>
        )}

        <div className="relative">
          <select
            aria-label="Sort by"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortKey)}
            className={SELECT_CLASS}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          <SelectChevron />
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="duo-btn-secondary h-9 px-3.5 text-xs cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}
