export const ExamCategory = {
  IELTS: "IELTS",
  TOEIC: "TOEIC",
  VSTEP: "VSTEP",
  PLACEMENT: "PLACEMENT",
  EXERCISE: "EXERCISE",
  GRAMMAR: "GRAMMAR",
} as const;

export const ExamLevel = {
  A1: "A1",
  A2: "A2",
  B1: "B1",
  B2: "B2",
  C1: "C1",
  C2: "C2",
  Academic: "ACADEMIC",
  General: "GENERAL",
} as const;

export const ExamStatus = {
  Draft: "DRAFT",
  Published: "PUBLISHED",
  Archived: "ARCHIVED",
} as const;

export const VisibilityScope = {
  Public: "PUBLIC",
  PrivateLearner: "PRIVATE_LEARNER",
  PreApprovedMicroBank: "PRE_APPROVED_MICRO_BANK",
} as const;

export const QuestionSkill = {
  Speaking: "SPEAKING",
  Listening: "LISTENING",
  Writing: "WRITING",
  Reading: "READING",
  Grammar: "GRAMMAR",
} as const;

export const QuestionType = {
  MultipleChoiceSingle: "MULTIPLE_CHOICE_SINGLE",
  MultipleChoiceMultiple: "MULTIPLE_CHOICE_MULTIPLE",
  TrueFalseNotGiven: "TRUE_FALSE_NOT_GIVEN",
  YesNoNotGiven: "YES_NO_NOT_GIVEN",
  MultipleChoiceSingleImage: "MULTIPLE_CHOICE_SINGLE_IMAGE",
  SummaryCompletion: "SUMMARY_COMPLETION",
  TableCompletion: "TABLE_COMPLETION",
  NoteCompletion: "NOTE_COMPLETION",
  FormCompletion: "FORM_COMPLETION",
  SentenceCompletion: "SENTENCE_COMPLETION",
  ShortAnswer: "SHORT_ANSWER",
  DiagramLabel: "DIAGRAM_LABEL",
  MapLabel: "MAP_LABEL",
  MatchingHeading: "MATCHING_HEADING",
  MatchingInformation: "MATCHING_INFORMATION",
  MatchingFeatures: "MATCHING_FEATURES",
  MatchingEndings: "MATCHING_ENDINGS",
  Classification: "CLASSIFICATION",
  FlowChart: "FLOW_CHART",
} as const;

// Admin DTOs matching backend C# records
export interface AdminExamCreate {
  Title: string;
  Slug?: string;
  DescriptionMd?: string | null;
  Category: string;
  Level: string;
  DurationMin: number;
  ImageUrl?: string | null;
}

export interface AdminExamUpdate {
  Title: string;
  DescriptionMd?: string | null;
  Category: string;
  Level: string;
  DurationMin: number;
  ImageUrl?: string | null;
  Status: string;
}

export interface AdminExamListItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  level: string;
  status: string;
  durationMin: number;
  visibilityScope?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface AdminSectionUpsert {
  ExamId: string;
  Idx?: number;
  Title: string;
  InstructionsMd?: string | null;
  PassageMd?: string | null;
  AudioUrl?: string | null;
  TranscriptMd?: string | null;
}

export interface AdminSectionUpdate {
  ExamId: string;
  Idx?: number;
  Title: string;
  InstructionsMd?: string | null;
  PassageMd?: string | null;
  AudioUrl?: string | null;
  TranscriptMd?: string | null;
}

export interface AdminSectionItem {
  id: string;
  examId: string;
  idx: number;
  title: string;
  instructionsMd?: string | null;
  passageMd?: string | null;
  sourcePmcid?: string | null;
  sourceTitle?: string | null;
  sourceAuthors?: string | null;
  sourceDoi?: string | null;
  sourceUrl?: string | null;
  sourceLicense?: string | null;
  audioUrl?: string | null;
  transcriptMd?: string | null;
}

export interface AdminQuestionUpsert {
  SectionId: string;
  Idx?: number;
  Type: string;
  Skill: string;
  Difficulty: number;
  PromptMd?: string | null;
  ExplanationMd?: string | null;
  ImageUrl?: string | null;
  BlankAcceptTexts?: Record<string, string[] | null> | null;
  BlankAcceptRegex?: Record<string, string[] | null> | null;
  MatchPairs?: Record<string, string[] | null> | null;
  OrderCorrects?: string[] | null;
  ShortAnswerAcceptTexts?: string[] | null;
  ShortAnswerAcceptRegex?: string[] | null;
  GroupId?: string | null;
  WordList?: string[] | null;
  ModelAnswers?: string[] | null;
  KcTag?: string | null;
  EvidenceJson?: string | null;
}

export interface AdminQuestionUpdate {
  SectionId: string;
  Idx?: number;
  Type: string;
  Skill: string;
  Difficulty: number;
  PromptMd?: string | null;
  ExplanationMd?: string | null;
  ImageUrl?: string | null;
  BlankAcceptTexts?: Record<string, string[] | null> | null;
  BlankAcceptRegex?: Record<string, string[] | null> | null;
  MatchPairs?: Record<string, string[] | null> | null;
  OrderCorrects?: string[] | null;
  ShortAnswerAcceptTexts?: string[] | null;
  ShortAnswerAcceptRegex?: string[] | null;
  GroupId?: string | null;
  WordList?: string[] | null;
  ModelAnswers?: string[] | null;
  KcTag?: string | null;
  EvidenceJson?: string | null;
  Reasons?: string[];
  Comment?: string;
  IdempotencyKey?: string;
}

export interface AdminQuestionItem {
  id: string;
  sectionId: string;
  idx: number;
  type: string;
  skill: string;
  difficulty: number;
  promptMd?: string | null;
  explanationMd?: string | null;
  imageUrl?: string | null;
  groupId?: string | null;
  modelAnswers?: string[] | null;
  wordList?: string[] | null;
  kcTag?: string | null;
  evidenceJson?: string | null;
  orderCorrects?: string[] | null;
  shortAnswerAcceptTexts?: string[] | null;
  shortAnswerAcceptRegex?: string[] | null;
  blankAcceptTexts?: Record<string, string[] | null> | null;
  blankAcceptRegex?: Record<string, string[] | null> | null;
  matchPairs?: Record<string, string[] | null> | null;
  options?: AdminOptionItem[];
}

export interface AdminOptionUpsert {
  QuestionId: string;
  Idx?: number;
  ContentMd: string;
  IsCorrect: boolean;
  ImageUrl?: string | null;
  AltText?: string | null;
}

export interface AdminOptionUpdate {
  QuestionId: string;
  Idx?: number;
  ContentMd: string;
  IsCorrect: boolean;
  ImageUrl?: string | null;
  AltText?: string | null;
}

export interface AdminOptionItem {
  id: string;
  questionId: string;
  idx: number;
  contentMd: string;
  isCorrect: boolean;
  imageUrl?: string | null;
  altText?: string | null;
}

// Internal Delivery Types (full paper structure)
export interface InternalDeliveryOption {
  id: string;
  idx: number;
  contentMd: string;
  isCorrect?: boolean | null;
  imageUrl?: string | null;
  altText?: string | null;
}

export interface InternalFlowChartNode {
  key: string;
  label: string;
}

export interface InternalDeliveryQuestion {
  id?: string; // Resolved client-side from AdminQuestion
  idx: number;
  displayIdx?: number; // Continuous 1..N sequential index across whole exam
  sectionId?: string; // Resolved client-side when needed (e.g. duplicate)
  type: string;
  skill: string;
  difficulty: number;
  promptMd?: string | null;
  explanationMd?: string | null;
  imageUrl?: string | null;
  groupId?: string | null;
  modelAnswers?: string[] | null;
  wordList?: string[] | null;
  kcTag?: string | null;
  evidenceJson?: string | null;
  options: InternalDeliveryOption[];
  flowChartNodes?: InternalFlowChartNode[] | null;
  blankAcceptTexts?: Record<string, string[] | null> | null;
  blankAcceptRegex?: Record<string, string[] | null> | null;
  matchPairs?: Record<string, string[] | null> | null;
  orderCorrects?: string[] | null;
  shortAnswerAcceptTexts?: string[] | null;
  shortAnswerAcceptRegex?: string[] | null;
}

export interface InternalDeliveryQuestionGroup {
  id: string;
  idx: number;
  startIdx: number;
  endIdx: number;
  instructionMd: string;
  questions: InternalDeliveryQuestion[];
}

export interface InternalDeliverySection {
  id?: string; // Resolved client-side from AdminSection
  idx: number;
  title: string;
  instructionsMd?: string | null;
  passageMd?: string | null;
  sourcePmcid?: string | null;
  sourceTitle?: string | null;
  sourceAuthors?: string | null;
  sourceDoi?: string | null;
  sourceUrl?: string | null;
  sourceLicense?: string | null;
  audioUrl?: string | null;
  transcriptMd?: string | null;
  questions: InternalDeliveryQuestion[];
  questionGroups?: InternalDeliveryQuestionGroup[] | null;
}

export interface InternalDeliveryExam {
  id: string;
  slug: string;
  title: string;
  descriptionMd?: string | null;
  category: string;
  level: string;
  status?: string | null;
  visibilityScope?: string | null;
  durationMin: number;
  imageUrl?: string | null;
  sections: InternalDeliverySection[];
}

export interface ExamReviewInfo {
  examId: string;
  status: string;
  sourceRunId?: string | null;
  artifactSha256?: string | null;
  approvedRevisionSha256?: string | null;
  currentRevisionSha256?: string | null;
  isApproved: boolean;
  exam?: {
    id: string;
    slug: string;
    title: string;
    descriptionMd?: string | null;
    category: string;
    level: string;
    status: string;
    durationMin: number;
    imageUrl?: string | null;
    visibilityScope?: string | null;
  };
}

// Standard API response wrapper
export interface ApiResult<T> {
  success: boolean;
  message?: string;
  data: T;
}
