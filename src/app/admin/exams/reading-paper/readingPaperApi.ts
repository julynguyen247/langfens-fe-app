import { apisExam } from "@/utils/api.customize";

export async function acceptPaper(
  examId: string,
  payload?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<{
  examId: string;
  status: string;
  reasons?: string[];
  comment?: string;
  feedbackId?: string;
  message: string;
}> {
  const key = payload?.idempotencyKey || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined);
  const headers = key ? { "Idempotency-Key": key } : undefined;
  const response = await apisExam.post<{
    examId: string;
    status: string;
    reasons?: string[];
    comment?: string;
    feedbackId?: string;
    message: string;
  }>(`/v2/reading/papers/${examId}/accept`, payload ?? {}, { headers });
  return response.data;
}

export async function rejectPaper(
  examId: string,
  payload?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<{
  examId: string;
  status: string;
  reasons?: string[];
  comment?: string;
  feedbackId?: string;
  message: string;
}> {
  const key = payload?.idempotencyKey || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined);
  const headers = key ? { "Idempotency-Key": key } : undefined;
  const response = await apisExam.post<{
    examId: string;
    status: string;
    reasons?: string[];
    comment?: string;
    feedbackId?: string;
    message: string;
  }>(`/v2/reading/papers/${examId}/reject`, payload ?? {}, { headers });
  return response.data;
}

export async function publishPaper(
  examId: string,
  payload?: { comment?: string; idempotencyKey?: string }
): Promise<{
  examId: string;
  slug?: string;
  title?: string;
  status: string;
  message: string;
}> {
  const key = payload?.idempotencyKey || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined);
  const headers = key ? { "Idempotency-Key": key } : undefined;
  const response = await apisExam.post<{
    examId: string;
    slug?: string;
    title?: string;
    status: string;
    message: string;
  }>(`/v2/reading/papers/${examId}/publish`, payload ?? {}, { headers });
  return response.data;
}
