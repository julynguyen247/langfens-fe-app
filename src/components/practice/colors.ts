export type SkillId = "reading" | "listening" | "writing" | "speaking";

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  TRUE_FALSE_NOT_GIVEN: "True - False - Not Given",
  YES_NO_NOT_GIVEN: "Yes - No - Not Given",
  MCQ_SINGLE: "Multiple Choice (One Answer)",
  MCQ_MULTIPLE: "Multiple Choice (Multiple)",
  MULTIPLE_CHOICE_SINGLE: "Multiple Choice (One Answer)",
  MULTIPLE_CHOICE_MULTIPLE: "Multiple Choice (Multiple)",
  MULTIPLE_CHOICE_SINGLE_IMAGE: "Multiple Choice (Visual)",
  MATCHING_HEADING: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  MATCHING_ENDINGS: "Matching Sentence Endings",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  SENTENCE_COMPLETION: "Sentence Completion",
  NOTE_COMPLETION: "Note Completion",
  FORM_COMPLETION: "Form Completion",
  FLOW_CHART: "Flow-Chart Completion",
  DIAGRAM_LABEL: "Diagram Labeling",
  MAP_LABEL: "Map Labeling",
  CLASSIFICATION: "Classification",
  SHORT_ANSWER: "Short Answer",
};

export function formatQuestionTypeLabel(type: string): string {
  const key = type.trim().toUpperCase();
  if (QUESTION_TYPE_LABELS[key]) return QUESTION_TYPE_LABELS[key];
  return type
    .trim()
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const SKILL_THEMES: Record<
  SkillId,
  {
    label: string;
    accentText: string;
    activeTabBorder: string;
    activeTabBg: string;
    activeCardBorder: string;
    activeCardShadow: string;
    headerBg: string;
    pillActiveBg: string;
    pillActiveBorder: string;
    pillActiveText: string;
    iconBg: string;
    iconText: string;
  }
> = {
  reading: {
    label: "Reading",
    accentText: "text-[#1D4ED8]",
    activeTabBorder: "border-[#2563EB]",
    activeTabBg: "bg-[#EFF6FF]",
    activeCardBorder: "border-[#93C5FD]",
    activeCardShadow: "shadow-[0_4px_0_#DBEAFE]",
    headerBg: "bg-[#DBEAFE]",
    pillActiveBg: "bg-[#EFF6FF]",
    pillActiveBorder: "border-[#2563EB]",
    pillActiveText: "text-[#1D4ED8]",
    iconBg: "bg-[#EFF6FF]",
    iconText: "text-[#2563EB]",
  },
  listening: {
    label: "Listening",
    accentText: "text-[#0F766E]",
    activeTabBorder: "border-[#0D9488]",
    activeTabBg: "bg-[#F0FDFA]",
    activeCardBorder: "border-[#5EEAD4]",
    activeCardShadow: "shadow-[0_4px_0_#CCFBF1]",
    headerBg: "bg-[#CCFBF1]",
    pillActiveBg: "bg-[#F0FDFA]",
    pillActiveBorder: "border-[#0D9488]",
    pillActiveText: "text-[#0F766E]",
    iconBg: "bg-[#F0FDFA]",
    iconText: "text-[#0F766E]",
  },
  writing: {
    label: "Writing",
    accentText: "text-[#B45309]",
    activeTabBorder: "border-[#D97706]",
    activeTabBg: "bg-[#FFFBEB]",
    activeCardBorder: "border-[#FCD34D]",
    activeCardShadow: "shadow-[0_4px_0_#FEF3C7]",
    headerBg: "bg-[#FEF3C7]",
    pillActiveBg: "bg-[#FFFBEB]",
    pillActiveBorder: "border-[#D97706]",
    pillActiveText: "text-[#B45309]",
    iconBg: "bg-[#FFFBEB]",
    iconText: "text-[#B45309]",
  },
  speaking: {
    label: "Speaking",
    accentText: "text-[#7C3AED]",
    activeTabBorder: "border-[#7C3AED]",
    activeTabBg: "bg-[#F5F3FF]",
    activeCardBorder: "border-[#C4B5FD]",
    activeCardShadow: "shadow-[0_4px_0_#EDE9FE]",
    headerBg: "bg-[#EDE9FE]",
    pillActiveBg: "bg-[#F5F3FF]",
    pillActiveBorder: "border-[#7C3AED]",
    pillActiveText: "text-[#7C3AED]",
    iconBg: "bg-[#F5F3FF]",
    iconText: "text-[#7C3AED]",
  },
};
