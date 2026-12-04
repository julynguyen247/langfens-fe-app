"use client";

import { useState, useMemo } from "react";
import { QuestionSkill } from "@/app/admin/_lib/types";
import {
  QUESTION_TYPE_REGISTRY,
  QuestionTypeMeta,
  QuestionCategory,
  listByCategory,
} from "@/app/admin/_lib/questionTypeRegistry";

interface QuestionTypeCardPickerProps {
  initialType: string;
  initialSkill: string;
  hasSectionPassage?: boolean;
  sectionTitle?: string;
  onConfirm: (type: string, skill: string) => void;
  onConfirmAiGenerate?: (type: string, skill: string) => void;
  onCancel: () => void;
}

const CATEGORY_LABELS: Record<QuestionCategory, string> = {
  mcq: "Multiple Choice",
  completion: "Completion & Blanks",
  matching: "Matching",
  ordering: "Ordering & Flow",
  speaking: "Speaking",
  writing: "Writing",
};

const CATEGORY_ORDER: QuestionCategory[] = [
  "mcq",
  "completion",
  "matching",
  "ordering",
  "speaking",
  "writing",
];

function TypeCard({
  meta,
  selected,
  onClick,
}: {
  meta: QuestionTypeMeta;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left p-3.5 rounded-[10px] border transition-colors relative cursor-pointer ${
        selected
          ? "bg-[#EFF6FF] border-[#2563EB]"
          : "bg-white border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
      }`}
    >
      {selected && (
        <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#2563EB]" />
      )}
      <div className="flex items-start gap-2 mb-1.5">
        <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${selected ? "bg-[#2563EB]" : "bg-[#CBD5E1]"}`} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-[#0F172A] truncate">{meta.label}</div>
        </div>
      </div>
      <p className="text-[11px] text-[#64748B] leading-snug line-clamp-2">{meta.description}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {meta.skillHints.slice(0, 2).map((s) => (
          <span
            key={s}
            className="text-[10px] px-1.5 py-0.5 rounded-[6px] bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0] font-semibold"
          >
            {s}
          </span>
        ))}
      </div>
    </button>
  );
}

export function QuestionTypeCardPicker({
  initialType,
  initialSkill,
  hasSectionPassage,
  sectionTitle,
  onConfirm,
  onConfirmAiGenerate,
  onCancel,
}: QuestionTypeCardPickerProps) {
  const [selectedType, setSelectedType] = useState<string>(initialType);
  const [skill, setSkill] = useState<string>(initialSkill);
  const [skillFilter, setSkillFilter] = useState<string>("ALL");

  const selectedMeta = QUESTION_TYPE_REGISTRY[selectedType];

  const filteredCategories = useMemo(() => {
    if (skillFilter === "ALL") {
      return CATEGORY_ORDER.map((cat) => ({
        cat,
        items: listByCategory(cat),
      })).filter((g) => g.items.length > 0);
    }
    return CATEGORY_ORDER.map((cat) => ({
      cat,
      items: listByCategory(cat).filter((m) => m.skillHints.includes(skillFilter)),
    })).filter((g) => g.items.length > 0);
  }, [skillFilter]);

  const handlePick = (meta: QuestionTypeMeta) => {
    setSelectedType(meta.type);
    if (meta.skillHints.length > 0 && !meta.skillHints.includes(skill)) {
      setSkill(meta.skillHints[0]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl rounded-[14px] bg-white border border-[#E2E8F0] shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <span>Choose Question Type</span>
              {sectionTitle && (
                <span className="text-xs font-normal text-[#64748B]">
                  for &ldquo;{sectionTitle}&rdquo;
                </span>
              )}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Select an IELTS question format from the 19 standard types.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] shrink-0 flex items-center gap-1.5 overflow-x-auto">
          <span className="text-xs font-semibold text-[#64748B] mr-2">Filter skill:</span>
          {["ALL", "READING", "LISTENING", "SPEAKING", "WRITING"].map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setSkillFilter(filter)}
              className={`h-8 px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                skillFilter === filter
                  ? "bg-[#2563EB] text-white border-[#2563EB]"
                  : "bg-white text-[#334155] hover:bg-[#F8FAFC] border-[#E2E8F0]"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {filteredCategories.length === 0 ? (
            <div className="text-center py-12 text-[#64748B] text-xs">
              No question types match the filter &ldquo;{skillFilter}&rdquo;.
            </div>
          ) : (
            filteredCategories.map(({ cat, items }) => (
              <div key={cat}>
                <div className="flex items-center gap-2 mb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    {CATEGORY_LABELS[cat]}
                  </h3>
                  <span className="text-xs text-[#64748B] tabular-nums">({items.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {items.map((meta) => (
                    <TypeCard
                      key={meta.type}
                      meta={meta}
                      selected={selectedType === meta.type}
                      onClick={() => handlePick(meta)}
                    />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 shrink-0 space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-xs text-slate-500">Selected</div>
              <div className="text-sm font-bold text-[#1D4ED8] truncate">
                {selectedMeta?.label || selectedType}
              </div>
            </div>
            <div className="shrink-0">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Skill
              </label>
              <select
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-300"
              >
                {Object.values(QuestionSkill).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <div className="text-[11px] text-slate-500 hidden sm:block">
              {hasSectionPassage && onConfirmAiGenerate ? (
                <span>Generate questions from section passage, or create a blank template.</span>
              ) : (
                <span>Choose question type and skill to create.</span>
              )}
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onCancel}
                className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold text-[#334155] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-[10px] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              {hasSectionPassage && onConfirmAiGenerate ? (
                <>
                  <button
                    type="button"
                    onClick={() => onConfirm(selectedType, skill)}
                    className="h-9 px-3.5 inline-flex items-center justify-center text-xs font-semibold text-[#334155] bg-white hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-[10px] transition-colors cursor-pointer"
                  >
                    Create Blank Question
                  </button>
                  <button
                    type="button"
                    onClick={() => onConfirmAiGenerate(selectedType, skill)}
                    className="h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-[10px] border border-transparent bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                    title="Generates question content and options from the section passage for preview before saving."
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                    </svg>
                    <span>Generate with AI Preview</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onConfirm(selectedType, skill)}
                  className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold rounded-[10px] border border-transparent bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
                >
                  Create Question
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
