import type { InternalDeliveryExam } from "@/app/admin/_lib/types";

export type GenerationDomain = "reading" | "grammar";

export type RunStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "interrupted";

export type ProgressPhase =
  | "queued"
  | "initializing"
  | "authoring_passage"
  | "authoring_questions"
  | "validating"
  | "reviewing_semantic"
  | "reviewing_examiner"
  | "settling"
  | "completed"
  | "failed";

export interface GenerationConfig {
  mode: "evidence" | "native" | "mock";
  supportedDomains: GenerationDomain[];
  defaultDomain: GenerationDomain;
  defaultQuestionCount: number;
  domainProfiles: Record<GenerationDomain, { questionCount: number; label: string }>;
  allowedProviders: Array<{
    id: string;
    label: string;
    models?: string[];
  }>;
}

export interface GenerationRequest {
  domain: GenerationDomain;
  topic: string;
  questionCount?: number;
  provider?: string;
  model?: string;
}

export interface LogEntry {
  timestamp: string;
  level: "info" | "agent" | "tool" | "gate" | "warn" | "error";
  source?: string;
  message: string;
}

export interface GenerationRun {
  id: string;
  domain: GenerationDomain;
  status: RunStatus;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  logs?: LogEntry[];
  configuration: {
    domain: GenerationDomain;
    topic: string;
    questionCount: number;
    provider: string;
    model: string;
  };
  error?: string;
  stats?: {
    durationMs?: number;
    tokens?: {
      input?: number;
      output?: number;
      total?: number;
    };
    costUsd?: number;
  };
}

export interface Milestone {
  id: string;
  name: string;
  status: "pending" | "running" | "completed" | "failed";
  timestamp?: string;
  message?: string;
}

export interface GenerationProgress {
  runId: string;
  status: RunStatus;
  phase: ProgressPhase;
  message: string;
  elapsedMs: number;
  milestones: Milestone[];
  currentStep?: string;
  tokens?: {
    input?: number;
    output?: number;
    total?: number;
  };
  logs?: LogEntry[];
  timestamp: string;
}

export interface InspectionQuestion {
  id: string;
  idx: number;
  type: string;
  promptMd: string;
  explanationMd?: string;
  options?: Array<{
    id: string;
    idx: number;
    contentMd: string;
    isCorrect: boolean;
  }>;
  blankAcceptTexts?: Record<string, string[]>;
  matchPairs?: Record<string, string[]>;
  orderCorrects?: string[];
  shortAnswerAcceptTexts?: string[];
  evidence?: unknown;
}

type EvidenceQuestion = { number: string | number; type: string; prompt: string; options: string[] };

export interface GenerationEvidence {
  mode: "OFFLINE_REPLAY_OF_HISTORICAL_LIVE_RUN";
  run_id: string;
  model: string;
  publication_ready: false;
  historical_rules_pass: { all_n_per_arm: number; all: Record<"A" | "B" | "C", number> };
  examples: Array<{
    jobId: string;
    domain: GenerationDomain;
    topic: string;
    title: string;
    created: string;
    wall_ms: number;
    model_calls: number;
    subagent_calls: number;
    gates: Record<string, string>;
    artifact_sha256: string;
    receipt_sha256: string;
    revisions: Array<{ index: number; verdict: string; score: number; codes: string[] }>;
    preview: { instructions?: string; passage?: string; questions?: EvidenceQuestion[]; groups?: Array<{ instructions?: string; questions: EvidenceQuestion[] }> };
  }>;
}

export interface GenerationResult {
  runId: string;
  artifactRef: string;
  artifactSha256?: string;
  ruleGates?: Record<string, { status: string; codes?: string[] }>;
  overallStatus: "PASS" | "FAIL" | "UNVERIFIED";
  publicationReady: boolean;
  publicationIntegration: "NOT_IMPLEMENTED";
  publicationNotes?: string;
  questionCount: number;
  answerSlotCount: number;
  axes: {
    structure: string;
    semantic: string;
    ieltsExamination: string;
    backendFixtureParity: string;
    backendRuntimeEvidence: string;
    reviewProvenance: string;
  };
  checks: Array<{ id: string; status: string; message: string }>;
  diagnostics: Array<{ code: string; status: string; message: string; path?: string }>;
  studentPreview: InternalDeliveryExam;
  adminInspection: {
    title: string;
    passageMd: string;
    questions: InspectionQuestion[];
  };
}

export interface ArtifactSource {
  kind: "evidence" | "jobs";
  jobId: string;
  domain: GenerationDomain;
  artifactSha256?: string;
}

export interface ImportedExam {
  id: string;
  title: string;
  descriptionMd: string | null;
  category: string;
  level: string;
  durationMin: number;
  imageUrl: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
}

export interface ExamReviewStatus {
  examId: string;
  exam: ImportedExam;
  status: ImportedExam["status"];
  sourceRunId: string | null;
  artifactSha256: string;
  approvedRevisionSha256: string | null;
  currentRevisionSha256: string;
  isApproved: boolean;
}
