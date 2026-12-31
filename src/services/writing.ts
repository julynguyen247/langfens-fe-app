import { apisWriting } from "../utils/api.customize";

export async function createExam(
  title: string,
  taskText: string,
  examType: number,
  level: string,
  tag: string
) {
  const res = await apisWriting.post(`/admin/writing/create`, {
    title,
    taskText,
    examType,
    level,
    tag,
  });
  return res;
}

export async function gradeWriting(
  examId: string,
  answer: string,
  timeSpentSeconds: number,
  opts?: { taskType?: string; parentSubmissionId?: string }
) {
  const res = await apisWriting.post(`/writing/grade`, {
    examId,
    answer,
    timeSpentSeconds,
    taskType: opts?.taskType,
    parentSubmissionId: opts?.parentSubmissionId,
  });

  return res;
}

export interface WritingGradingJobAccepted {
  jobId: string;
  status: string;
  pollUrl: string;
  createdAt: string;
}

export interface WritingGradingJobStatus {
  jobId: string;
  status: "PENDING" | "PROCESSING" | "SUCCEEDED" | "COMPLETED" | "FAILED" | "CANCELLED" | string;
  examId?: string;
  parentSubmissionId?: string | null;
  submissionId?: string | null;
  taskType?: string;
  error?: string | null;
  attemptCount?: number;
  maxAttempts?: number;
  createdAt: string;
  startedAt?: string | null;
  completedAt?: string | null;
  result?: {
    submissionId?: string;
    parentSubmissionId?: string | null;
    revisionNumber?: number;
    overallBand?: number;
  } | null;
}

export interface WritingRevisionDiff {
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
}

export interface WritingRevisionChainItem {
  submissionId: string;
  parentSubmissionId?: string | null;
  revisionNumber: number;
  wordCount: number;
  overallBand?: number | null;
  submittedAt: string;
  diffFromPrevious?: WritingRevisionDiff | null;
}

export async function gradeWritingAsync(
  examId: string,
  answer: string,
  timeSpentSeconds: number,
  opts?: { taskType?: string; parentSubmissionId?: string; requestId?: string }
) {
  const res = await apisWriting.post(`/writing/grade/async`, {
    examId,
    answer,
    timeSpentSeconds,
    taskType: opts?.taskType,
    parentSubmissionId: opts?.parentSubmissionId,
    requestId: opts?.requestId,
  });
  return res;
}

export async function getWritingJob(jobId: string) {
  const res = await apisWriting.get(`/writing/jobs/${jobId}`);
  return res;
}

export async function cancelWritingJob(jobId: string) {
  const res = await apisWriting.post(`/writing/jobs/${jobId}/cancel`, {});
  return res;
}

export async function getWritingRevisions(submissionId: string) {
  const res = await apisWriting.get(`/writing/submissions/${submissionId}/revisions`);
  return res;
}

export async function getWritingExams() {
  const res = await apisWriting.get("/writing/exams");
  return res;
}

export async function getWritingExamById(examId: string) {
  const res = await apisWriting.get(`/writing/exams/${examId}`);
  return res;
}

export async function startWritingExam(examId: string) {
  const res = await apisWriting.post(`/writing/start/${examId}`, {});

  return res;
}

export async function getWritingHistory() {
  const res = await apisWriting.get("/writing/history");
  return res;
}

export async function getWritingHistoryById(submissionId: string) {
  const res = await apisWriting.get(`/writing/history/${submissionId}`);
  return res;
}
