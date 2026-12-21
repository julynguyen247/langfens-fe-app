import { apisAttempt } from "../utils/api.customize";
import { enqueueAttemptSave } from "@/lib/attemptSaveQueue";

export async function getAttemptDetail(attemptId: string) {
  return apisAttempt.get(`/attempt/${attemptId}`);
}

export async function startAttempt(examId: string) {
  const res = await apisAttempt.post("/attempt/attempts:start", { examId });
  return res;
}

export async function autoSaveAttempt(
  attemptId: string,
  payload: {
    answers: Array<{
      questionId: string;
      sectionId: string;
      selectedOptionIds: string[];
      textAnswer?: string;
    }>;
    clientRevision: number;
  }
) {
  // Snapshot before queueing: later edits must not change a pending request.
  const snapshot = { ...payload, answers: payload.answers.map(a => ({ ...a, selectedOptionIds: [...a.selectedOptionIds] })) };
  return enqueueAttemptSave(attemptId, () => apisAttempt.post(
    `/attempt/autosave/${attemptId}`,
    snapshot,
    { headers: { "Content-Type": "application/json" } }
  ));
}

export async function submitAttempt(
  attemptId: string,
  answers?: Array<{
    questionId: string;
    sectionId: string;
    selectedOptionIds: string[];
    textAnswer?: string;
  }>
) {
  // The backend submit endpoint ignores an answers body. Persist explicitly,
  // and NEVER submit when that save fails.
  if (answers) await autoSaveAttempt(attemptId, { answers, clientRevision: Date.now() });
  return enqueueAttemptSave(attemptId, () => apisAttempt.post(`/attempt/submit/${attemptId}`, {}));
}

export interface NavigatorEntry {
  questionId: string;
  idx: number;
  isAnswered: boolean;
  isFlagged: boolean;
}

export interface NavigatorResponse {
  totalQuestions: number;
  answeredCount: number;
  questions: NavigatorEntry[];
}

export async function getQuestionNavigator(attemptId: string): Promise<NavigatorResponse> {
  const res = await apisAttempt.get(`/attempt/${attemptId}/navigator`);
  return res.data?.data;
}

export async function getAttempt(
  page: number,
  pageSize: number,
  opts?: { category?: string; level?: string }
) {
  const res = await apisAttempt.get("/attempt/getlistattempt", {
    params: {
      page,
      pageSize,
      category: opts?.category,
      level: opts?.level,
    },
  });
  return res;
}

export async function getPlacementStatus() {
  const res = await apisAttempt.get("/attempt/placement/status");
  return res;
}

export async function getPlacementLatest() {
  const res = await apisAttempt.get("/attempt/placement");
  return res;
}

export async function getAttemptResultRaw(attemptId: string) {
  const res = await apisAttempt.get(`/attempt/getresult/${attemptId}`);
  return res;
}

export type PublicExamAttemptStat = {
  examId: string;
  attemptCount: number;
  completedCount: number;
};

export async function getPublicExamStats() {
  const res = await apisAttempt.get("/attempt/public/exam-stats");
  return res;
}
