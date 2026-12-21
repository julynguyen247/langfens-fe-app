export const SKILLS = ["READING", "LISTENING"];

export const SKILL_LABELS: Record<string, string> = {
  READING: "Reading",
  LISTENING: "Listening",
  WRITING: "Writing",
  SPEAKING: "Speaking",
};

export const DATE_RANGES = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "3 months", days: 90 },
  { label: "All time", days: 365 },
];

export const SKILL_BADGE_STYLES: Record<string, string> = {
  READING: "bg-[var(--skill-reading-light)] text-[var(--skill-reading)] border-[var(--skill-reading-border)]",
  LISTENING: "bg-[var(--skill-listening-light)] text-[var(--skill-listening)] border-[var(--skill-listening-border)]",
  WRITING: "bg-[var(--skill-writing-light)] text-[var(--skill-writing)] border-[var(--skill-writing-border)]",
  SPEAKING: "bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] border-[var(--skill-speaking-border)]",
};

export const CANONICAL_QUESTION_TYPES: readonly string[] = [
  "MULTIPLE_CHOICE_SINGLE",
  "MULTIPLE_CHOICE_MULTIPLE",
  "MULTIPLE_CHOICE_SINGLE_IMAGE",
  "TRUE_FALSE_NOT_GIVEN",
  "YES_NO_NOT_GIVEN",
  "SUMMARY_COMPLETION",
  "TABLE_COMPLETION",
  "NOTE_COMPLETION",
  "FORM_COMPLETION",
  "SENTENCE_COMPLETION",
  "SHORT_ANSWER",
  "DIAGRAM_LABEL",
  "MAP_LABEL",
  "MATCHING_HEADING",
  "MATCHING_INFORMATION",
  "MATCHING_FEATURES",
  "MATCHING_ENDINGS",
  "CLASSIFICATION",
  "FLOW_CHART",
];

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  MULTIPLE_CHOICE_SINGLE: "Multiple Choice",
  MULTIPLE_CHOICE_MULTIPLE: "Multiple Selection",
  MULTIPLE_CHOICE_SINGLE_IMAGE: "Image Multiple Choice",
  MCQ_SINGLE: "Multiple Choice",
  MCQ_MULTIPLE: "Multiple Selection",
  TRUE_FALSE_NOT_GIVEN: "True/False/Not Given",
  YES_NO_NOT_GIVEN: "Yes/No/Not Given",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  NOTE_COMPLETION: "Note Completion",
  FORM_COMPLETION: "Form Completion",
  SENTENCE_COMPLETION: "Sentence Completion",
  SHORT_ANSWER: "Short Answer",
  DIAGRAM_LABEL: "Diagram Labelling",
  MAP_LABEL: "Map Labelling",
  MATCHING_HEADING: "Matching Headings",
  MATCHING_HEADINGS: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  MATCHING_ENDINGS: "Matching Endings",
  MATCHING_SENTENCE_ENDINGS: "Matching Endings",
  CLASSIFICATION: "Classification",
  FLOW_CHART: "Flow Chart",
};
