import type { RagFeedbackEnvelope } from "@/types/rag";

export type PageSource = "writing" | "speaking";

export type AttemptResult = {
  attemptId: string;
  status: string;
  finishedAt?: string;
  timeUsedSec: number;
  correctCount: number;
  totalPoints: number;
  awardedTotal: number;
  needsManualReview: number;
  bandScore?: number;
  writingBand?: number;
  speakingBand?: number;
  writingGrade?: WritingDetail;
  speakingGrade?: SpeakingDetail;
  questions?: unknown[];
  totalTime: string;
};

export type WritingCriterion = {
  band: number;
  comment: string;
};

// User-essay-specific grammar issue identified by the LLM grader. The
// `quote` is a contiguous substring of the student's essay.
export type GrammarError = {
  quote: string;
  fix: string;
  reason: string;
  category?: string;
};

export type WritingRevisionDiff = {
  parentSubmissionId: string;
  previousRevisionNumber: number;
  currentRevisionNumber: number;
  wordCountDelta: number;
  overallBandDelta?: number | null;
  taskResponseDelta?: number | null;
  coherenceDelta?: number | null;
  lexicalDelta?: number | null;
  grammarDelta?: number | null;
  addedWordsCount: number;
  removedWordsCount: number;
  summaryNotes: string[];
};

export type Task1ArithmeticCheck = {
  checked: boolean;
  claimedNumbersCount: number;
  matchedNumbersCount: number;
  passed: boolean;
  mismatches: Array<{
    claimedValue: number;
    context: string;
    reason: string;
  }>;
  summary: string;
};

export type WritingDetail = {
  submissionId: string;
  parentSubmissionId?: string | null;
  revisionNumber?: number;
  taskText: string;
  imageUrl?: string;
  examType?: string | number;
  essayRaw: string;
  essayNormalized: string;
  wordCount: number;
  overallBand?: number;
  taskResponse?: WritingCriterion;
  coherenceAndCohesion?: WritingCriterion;
  lexicalResource?: WritingCriterion;
  grammaticalRangeAndAccuracy?: WritingCriterion;
  suggestions: string[];
  improvedParagraph?: string;
  gradedAt?: string;
  grammarErrors?: GrammarError[];
  grammarRules?: Array<{ id?: string; text: string; category?: string }>;
  envelope?: RagFeedbackEnvelope | null;
  revisionDiff?: WritingRevisionDiff | null;
  task1ArithmeticCheck?: Task1ArithmeticCheck | null;
};

export type SpeakingCriterion = {
  band: number;
  comment: string;
};

export type SpeakingDetail = {
  submissionId?: string;
  pronunciationAnalysisId?: string;
  pronunciationStatus?: string;
  overallBand?: number;
  taskText?: string;
  wordCount?: number;
  fluencyAndCoherence?: SpeakingCriterion;
  lexicalResource?: SpeakingCriterion;
  grammaticalRangeAndAccuracy?: SpeakingCriterion;
  pronunciation?: SpeakingCriterion;
  suggestions?: string[];
  transcript?: string;
  transcriptRaw?: string;
  transcriptNormalized?: string;
  improvedAnswer?: string;
  gradedAt?: string;
};
