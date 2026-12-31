import {
  approveExamRevision,
  getExamReviewStatus,
  updateExam,
} from "@/app/admin/_lib/adminApi";
import type { AdminExamUpdate } from "@/app/admin/_lib/types";

export interface ExamSnapshotForReview {
  title: string;
  descriptionMd?: string | null;
  category: string;
  level: string;
  durationMin: number;
  imageUrl?: string | null;
}

export interface PaperCurationResult {
  examId: string;
  status: string;
  isApproved?: boolean;
  reasons?: string[];
  comment?: string;
  message: string;
}

async function resolveExamMeta(
  examId: string,
  snapshot?: ExamSnapshotForReview
): Promise<ExamSnapshotForReview> {
  if (snapshot && snapshot.title) return snapshot;
  const review = await getExamReviewStatus(examId);
  if (review?.exam) {
    return {
      title: review.exam.title,
      descriptionMd: review.exam.descriptionMd ?? null,
      category: review.exam.category,
      level: review.exam.level,
      durationMin: review.exam.durationMin || 60,
      imageUrl: review.exam.imageUrl ?? null,
    };
  }
  throw new Error("Unable to load exam metadata for status update.");
}

export async function acceptPaper(
  examId: string,
  expectedRevisionSha256: string,
  payload?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
): Promise<PaperCurationResult> {
  const review = await approveExamRevision(examId, expectedRevisionSha256, payload);
  return {
    examId: review?.examId || examId,
    status: review?.status || "DRAFT",
    isApproved: Boolean(review?.isApproved),
    reasons: payload?.reasons,
    comment: payload?.comment,
    message: "Exam revision approved for publication.",
  };
}

export async function rejectPaper(
  examId: string,
  payload?: { reasons?: string[]; comment?: string; idempotencyKey?: string },
  snapshot?: ExamSnapshotForReview
): Promise<PaperCurationResult> {
  const meta = await resolveExamMeta(examId, snapshot);
  const dto: AdminExamUpdate = {
    Title: meta.title,
    DescriptionMd: meta.descriptionMd ?? null,
    Category: meta.category,
    Level: meta.level,
    DurationMin: meta.durationMin || 60,
    ImageUrl: meta.imageUrl ?? null,
    Status: "ARCHIVED",
  };
  await updateExam(examId, dto, payload);
  return {
    examId,
    status: "ARCHIVED",
    reasons: payload?.reasons,
    comment: payload?.comment,
    message: "Exam archived with editorial rejection rationale.",
  };
}

export async function publishPaper(
  examId: string,
  payload?: { reasons?: string[]; comment?: string; idempotencyKey?: string },
  snapshot?: ExamSnapshotForReview
): Promise<PaperCurationResult> {
  const meta = await resolveExamMeta(examId, snapshot);
  const dto: AdminExamUpdate = {
    Title: meta.title,
    DescriptionMd: meta.descriptionMd ?? null,
    Category: meta.category,
    Level: meta.level,
    DurationMin: meta.durationMin || 60,
    ImageUrl: meta.imageUrl ?? null,
    Status: "PUBLISHED",
  };
  await updateExam(examId, dto, payload);
  return {
    examId,
    status: "PUBLISHED",
    isApproved: true,
    message: "Exam published successfully.",
  };
}
