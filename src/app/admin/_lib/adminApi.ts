import { apisExam } from "@/utils/api.customize";
import {
  AdminExamCreate,
  AdminExamListItem,
  AdminExamUpdate,
  AdminOptionItem,
  AdminOptionUpdate,
  AdminOptionUpsert,
  AdminQuestionItem,
  AdminQuestionUpdate,
  AdminQuestionUpsert,
  AdminSectionItem,
  AdminSectionUpdate,
  AdminSectionUpsert,
  ApiResult,
  ExamReviewInfo,
  InternalDeliveryExam,
  InternalDeliveryOption,
  InternalDeliveryQuestion,
  InternalDeliverySection,
} from "./types";

// ── Exam CRUD ────────────────────────────────────────────────────────────────

export async function listExams(): Promise<AdminExamListItem[]> {
  const res = await apisExam.get<ApiResult<AdminExamListItem[]>>("/admin/exam/all");
  return res.data?.data ?? [];
}

export async function createExam(dto: AdminExamCreate): Promise<{ id: string; slug: string }> {
  const res = await apisExam.post<ApiResult<{ id: string; slug: string }>>(
    "/admin/exam/addexam",
    dto
  );
  return res.data?.data;
}

export async function updateExam(
  id: string,
  dto: AdminExamUpdate,
  options?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<void> {
  const key = options?.idempotencyKey || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined);
  const headers: Record<string, string> = {};
  if (key) headers["Idempotency-Key"] = key;
  if (options?.reasons && options.reasons.length > 0) headers["X-Feedback-Reasons"] = options.reasons.join(",");
  if (options?.comment) headers["X-Feedback-Comment"] = options.comment;
  await apisExam.put(`/admin/exam/update/${id}`, dto, Object.keys(headers).length ? { headers } : undefined);
}

export async function deleteExam(id: string): Promise<void> {
  await apisExam.delete(`/admin/exam/delete/${id}`);
}

export async function getExamReviewStatus(examId: string): Promise<ExamReviewInfo | null> {
  try {
    const res = await apisExam.get<ExamReviewInfo>(`/admin/exam/${examId}/review-status`);
    return res.data ?? null;
  } catch {
    return null;
  }
}

export async function approveExamRevision(
  examId: string,
  expectedRevisionSha256: string,
  options?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<ExamReviewInfo> {
  const headers: Record<string, string> = {};
  if (options?.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  if (options?.reasons && options.reasons.length > 0) headers["X-Feedback-Reasons"] = options.reasons.join(",");
  if (options?.comment) headers["X-Feedback-Comment"] = options.comment;
  const res = await apisExam.post<ExamReviewInfo>(
    `/admin/exam/${examId}/approve`,
    { expectedRevisionSha256 },
    Object.keys(headers).length ? { headers } : undefined
  );
  return res.data;
}

export async function batchApproveMicroBank(payload: {
  examIds: string[];
  visibilityScope?: "PUBLIC" | "PRIVATE_LEARNER" | "PRE_APPROVED_MICRO_BANK";
  remedialBlueprintJson?: string | null;
}): Promise<ExamReviewInfo[]> {
  const res = await apisExam.post<ApiResult<ExamReviewInfo[]>>(
    "/admin/exam/micro-bank/batch-approve",
    {
      examIds: payload.examIds,
      visibilityScope: payload.visibilityScope ?? "PRE_APPROVED_MICRO_BANK",
      remedialBlueprintJson: payload.remedialBlueprintJson ?? null,
    }
  );
  return res.data?.data ?? [];
}

export interface EditorialAuditLogItem {
  id: string;
  examId?: string | null;
  actorUserId?: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  revisionSha256?: string | null;
  detailsJson?: string | null;
  createdAtUtc: string;
}

export async function getEditorialAuditLogs(params?: {
  examId?: string;
  action?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: EditorialAuditLogItem[]; totalCount: number; page: number; pageSize: number }> {
  const res = await apisExam.get<
    ApiResult<{ items: EditorialAuditLogItem[]; totalCount: number; page: number; pageSize: number }>
  >("/admin/exam/audit-logs", { params });
  return res.data?.data ?? { items: [], totalCount: 0, page: 1, pageSize: 50 };
}

// ── Section CRUD ─────────────────────────────────────────────────────────────

export async function getSectionsByExam(examId: string): Promise<AdminSectionItem[]> {
  const res = await apisExam.get<ApiResult<AdminSectionItem[]>>(
    `/admin/section/by-exam/${examId}`
  );
  return res.data?.data ?? [];
}

export async function createSection(dto: AdminSectionUpsert): Promise<AdminSectionItem> {
  const res = await apisExam.post<ApiResult<AdminSectionItem>>("/admin/section/add", dto);
  return res.data?.data;
}

export async function updateSection(
  id: string,
  dto: AdminSectionUpdate,
  options?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<void> {
  const key = options?.idempotencyKey || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined);
  const headers: Record<string, string> = {};
  if (key) headers["Idempotency-Key"] = key;
  if (options?.reasons && options.reasons.length > 0) headers["X-Feedback-Reasons"] = options.reasons.join(",");
  if (options?.comment) headers["X-Feedback-Comment"] = options.comment;
  await apisExam.put(`/admin/section/update/${id}`, dto, Object.keys(headers).length ? { headers } : undefined);
}

export async function deleteSection(id: string): Promise<void> {
  await apisExam.delete(`/admin/section/delete/${id}`);
}

// ── Question CRUD ────────────────────────────────────────────────────────────

export async function getQuestionsBySection(sectionId: string): Promise<AdminQuestionItem[]> {
  const res = await apisExam.get<ApiResult<AdminQuestionItem[]>>(
    `/admin/question/by-section/${sectionId}`
  );
  return res.data?.data ?? [];
}

export async function createQuestion(dto: AdminQuestionUpsert): Promise<AdminQuestionItem> {
  const res = await apisExam.post<ApiResult<AdminQuestionItem>>("/admin/question/add", dto);
  return res.data?.data;
}

export async function updateQuestion(
  id: string,
  dto: AdminQuestionUpdate,
  options?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<void> {
  const reasons = options?.reasons ?? dto.Reasons;
  const comment = options?.comment ?? dto.Comment;
  const key = options?.idempotencyKey ?? dto.IdempotencyKey ?? (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined);
  const headers: Record<string, string> = {};
  if (key) headers["Idempotency-Key"] = key;
  if (reasons && reasons.length > 0) headers["X-Feedback-Reasons"] = reasons.join(",");
  if (comment) headers["X-Feedback-Comment"] = comment;
  await apisExam.put(`/admin/question/update/${id}`, dto, Object.keys(headers).length ? { headers } : undefined);
}

export async function deleteQuestion(id: string): Promise<void> {
  await apisExam.delete(`/admin/question/delete/${id}`);
}

// ── Option CRUD ──────────────────────────────────────────────────────────────

export async function getOptionsByQuestion(questionId: string): Promise<AdminOptionItem[]> {
  const res = await apisExam.get<ApiResult<AdminOptionItem[]>>(
    `/admin/option/by-question/${questionId}`
  );
  return res.data?.data ?? [];
}

export async function createOption(dto: AdminOptionUpsert): Promise<AdminOptionItem> {
  const res = await apisExam.post<ApiResult<AdminOptionItem>>("/admin/option/add", dto);
  return res.data?.data;
}

export async function updateOption(
  id: string,
  dto: AdminOptionUpdate,
  options?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<void> {
  const key = options?.idempotencyKey || (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined);
  const headers: Record<string, string> = {};
  if (key) headers["Idempotency-Key"] = key;
  if (options?.reasons && options.reasons.length > 0) headers["X-Feedback-Reasons"] = options.reasons.join(",");
  if (options?.comment) headers["X-Feedback-Comment"] = options.comment;
  await apisExam.put(`/admin/option/update/${id}`, dto, Object.keys(headers).length ? { headers } : undefined);
}

export async function deleteOption(id: string): Promise<void> {
  await apisExam.delete(`/admin/option/delete/${id}`);
}

// ── Media Uploads ────────────────────────────────────────────────────────────

function normalizeExamAudioUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const gatewayBase = (process.env.NEXT_PUBLIC_GATEWAY_URL || "").replace(/\/+$/, "");
  if (trimmed.startsWith("/api-exams/")) return `${gatewayBase}${trimmed}`;
  if (trimmed.startsWith("/api/exams/media/audio/")) {
    return `${gatewayBase}${trimmed.replace(/^\/api\//, "/api-exams/")}`;
  }
  if (trimmed.startsWith("/exams/media/audio/")) {
    return `${gatewayBase}/api-exams${trimmed}`;
  }
  if (trimmed.startsWith("/")) {
    return `${gatewayBase}/api-exams${trimmed}`;
  }
  return `${gatewayBase}/api-exams/exams/media/audio/${trimmed}`;
}

export async function uploadSectionAudio(file: File): Promise<{ audioUrl: string; storageObjectKey: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await apisExam.post<
    | ApiResult<{ url?: string; audioUrl?: string; storageObjectKey?: string; fileName?: string }>
    | { url?: string; audioUrl?: string; storageObjectKey?: string; fileName?: string }
  >("/admin/upload/audio", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  const body = res.data as
    | {
        data?: { url?: string; audioUrl?: string; storageObjectKey?: string; fileName?: string };
        url?: string;
        audioUrl?: string;
        storageObjectKey?: string;
        fileName?: string;
      }
    | undefined;
  const payload = body?.data ?? body;
  const rawUrl =
    payload?.audioUrl ||
    payload?.url ||
    payload?.storageObjectKey ||
    (payload?.fileName ? `/api-exams/exams/media/audio/${payload.fileName}` : "");
  const audioUrl = normalizeExamAudioUrl(rawUrl);
  if (!audioUrl) throw new Error("Audio upload succeeded but no audioUrl was returned.");
  return {
    audioUrl,
    storageObjectKey: payload?.storageObjectKey || audioUrl,
  };
}

export async function uploadExamImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await apisExam.post<ApiResult<{ url: string }>>("/admin/upload/image", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  const url = res.data?.data?.url || "";
  if (!url) throw new Error("Image upload failed to return URL.");
  return url;
}

// ── Question Bank & Full Exam Loader ─────────────────────────────────────────

export async function getQuestionBankTypes(skill?: string) {
  const res = await apisExam.get("/question-bank/types", {
    params: skill ? { skill } : undefined,
  });
  return res.data?.data ?? res.data ?? [];
}

export async function getQuestionBankQuestions(params: {
  type: string;
  skill?: string;
  page?: number;
  pageSize?: number;
}) {
  const res = await apisExam.get("/question-bank/questions", { params });
  return res.data?.data ?? res.data;
}

/**
 * Assembles the full exam payload directly from gateway-accessible `/admin/*` endpoints
 * (`review-status`, `exam/all`, `section/by-exam`, `question/by-section`, `option/by-question`)
 * without touching `/internal/*` (which YARP blocks with 403).
 */
export async function getFullExamForEditor(examId: string, strictForReview = false): Promise<InternalDeliveryExam> {
  const [adminSections, reviewInfo] = await Promise.all([
    getSectionsByExam(examId).catch((error) => { if (strictForReview) throw error; return [] as AdminSectionItem[]; }),
    getExamReviewStatus(examId),
  ]);

  if (strictForReview && (!reviewInfo?.exam || !reviewInfo.currentRevisionSha256))
    throw new Error("Unable to verify full exam revision for review.");

  let resolvedStatus = reviewInfo?.status ?? reviewInfo?.exam?.status ?? null;
  let listMeta: AdminExamListItem | undefined;
  if (!reviewInfo?.exam || !resolvedStatus) {
    try {
      const allExams = await listExams();
      listMeta = allExams.find((item) => item.id === examId);
      if (!resolvedStatus) resolvedStatus = listMeta?.status ?? null;
    } catch {
      // Safe fallback handled by editor
    }
  }

  const examMeta = reviewInfo?.exam;
  if (!examMeta && !listMeta && adminSections.length === 0) {
    throw new Error("Exam not found or inaccessible");
  }

  const questionsBySectionId = new Map<string, AdminQuestionItem[]>();
  await Promise.all(
    adminSections.map(async (sec) => {
      try {
        const qs = await getQuestionsBySection(sec.id);
        questionsBySectionId.set(sec.id, qs);
      } catch (error) {
        if (strictForReview) throw error;
        // tolerate empty or error in non-approval workflows
      }
    })
  );

  const assembledSections: InternalDeliverySection[] = await Promise.all(
    adminSections
      .slice()
      .sort((a, b) => a.idx - b.idx)
      .map(async (sec) => {
        const qs = (questionsBySectionId.get(sec.id) || []).slice().sort((a, b) => a.idx - b.idx);
        const enrichedQs: InternalDeliveryQuestion[] = await Promise.all(
          qs.map(async (q) => {
            let opts: InternalDeliveryOption[] = (q.options || []).map((o) => ({
              id: o.id,
              idx: o.idx,
              contentMd: o.contentMd,
              isCorrect: o.isCorrect,
              imageUrl: o.imageUrl ?? null,
              altText: o.altText ?? null,
            }));
            if (opts.length === 0) {
              try {
                const fetchedOpts = await getOptionsByQuestion(q.id);
                opts = fetchedOpts.map((o) => ({
                  id: o.id,
                  idx: o.idx,
                  contentMd: o.contentMd,
                  isCorrect: o.isCorrect,
                  imageUrl: o.imageUrl ?? null,
                  altText: o.altText ?? null,
                }));
              } catch (error) {
                if (strictForReview) throw error;
                // non-option question types can have 0 options
              }
            }
            return {
              id: q.id,
              sectionId: sec.id,
              idx: q.idx,
              type: q.type,
              skill: q.skill,
              difficulty: q.difficulty,
              promptMd: q.promptMd ?? null,
              explanationMd: q.explanationMd ?? null,
              imageUrl: q.imageUrl ?? null,
              groupId: q.groupId ?? null,
              modelAnswers: q.modelAnswers ?? null,
              wordList: q.wordList ?? null,
              kcTag: q.kcTag ?? null,
              evidenceJson: q.evidenceJson ?? null,
              orderCorrects: q.orderCorrects ?? null,
              shortAnswerAcceptTexts: q.shortAnswerAcceptTexts ?? null,
              shortAnswerAcceptRegex: q.shortAnswerAcceptRegex ?? null,
              blankAcceptTexts: q.blankAcceptTexts ?? null,
              blankAcceptRegex: q.blankAcceptRegex ?? null,
              matchPairs: q.matchPairs ?? null,
              options: opts,
            };
          })
        );

        return {
          id: sec.id,
          idx: sec.idx,
          title: sec.title || `Section ${sec.idx}`,
          instructionsMd: sec.instructionsMd ?? null,
          passageMd: sec.passageMd ?? null,
          sourcePmcid: sec.sourcePmcid ?? null,
          sourceTitle: sec.sourceTitle ?? null,
          sourceAuthors: sec.sourceAuthors ?? null,
          sourceDoi: sec.sourceDoi ?? null,
          sourceUrl: sec.sourceUrl ?? null,
          sourceLicense: sec.sourceLicense ?? null,
          audioUrl: sec.audioUrl ?? null,
          transcriptMd: sec.transcriptMd ?? null,
          questions: enrichedQs,
          questionGroups: [],
        };
      })
  );

  return {
    id: examMeta?.id || listMeta?.id || examId,
    slug: examMeta?.slug || listMeta?.slug || "",
    title: examMeta?.title || listMeta?.title || "Untitled Exam",
    descriptionMd: examMeta?.descriptionMd ?? null,
    category: examMeta?.category || listMeta?.category || "IELTS",
    level: examMeta?.level || listMeta?.level || "B2",
    status: resolvedStatus,
    visibilityScope: examMeta?.visibilityScope ?? listMeta?.visibilityScope ?? null,
    durationMin: examMeta?.durationMin || listMeta?.durationMin || 60,
    imageUrl: examMeta?.imageUrl ?? null,
    sections: assembledSections,
  };
}
