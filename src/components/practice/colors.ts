export type SkillId = "reading" | "listening" | "writing" | "speaking";

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  TRUE_FALSE_NOT_GIVEN: "True/False/NG",
  YES_NO_NOT_GIVEN: "Yes/No/NG",
  MCQ_SINGLE: "Multiple Choice",
  MCQ_MULTIPLE: "Multiple Selection",
  MULTIPLE_CHOICE_SINGLE: "Multiple Choice",
  MULTIPLE_CHOICE_MULTIPLE: "Multiple Selection",
  MATCHING_HEADING: "Matching Headings",
  MATCHING_INFORMATION: "Matching Info",
  MATCHING_FEATURES: "Matching Features",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  SENTENCE_COMPLETION: "Sentence Completion",
  DIAGRAM_LABEL: "Diagram Label",
  SHORT_ANSWER: "Short Answer",
  MAP_LABEL: "Map Label",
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
