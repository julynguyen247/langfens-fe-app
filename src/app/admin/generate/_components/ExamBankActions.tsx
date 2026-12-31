"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useState } from "react";
import { approveExamRevision, getExamReview, importDraft, publishExam } from "../generationApi";
import type { ArtifactSource, ExamReviewStatus, ImportedExam } from "../types";

const primaryButton =
  "duo-btn-primary h-9 px-4 inline-flex items-center justify-center text-xs cursor-pointer disabled:cursor-not-allowed";
const secondaryButton =
  "duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs !border-[#93C5FD] !bg-[#EFF6FF] !text-[#1D4ED8] !shadow-[0_3px_0_#BFDBFE] cursor-pointer disabled:cursor-not-allowed";
const neutralButton =
  "duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs cursor-pointer disabled:cursor-not-allowed";
const badgeStyle = "rounded-full border-2 px-2.5 py-0.5 text-[11px] font-bold";

export function ExamBankActions({ source, rules }: { source: ArtifactSource; rules?: string }) {
  const [imported, setImported] = useState<ImportedExam | null>(null);
  const [review, setReview] = useState<ExamReviewStatus | null>(null);
  const [importedRevision, setImportedRevision] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const exam = review?.exam ?? imported;
  const canApproveImportedRevision = Boolean(importedRevision && importedRevision === review?.currentRevisionSha256);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (failure) {
      const message = isAxiosError<{ message?: string }>(failure)
        ? failure.response?.data?.message
        : undefined;
      setError(message ?? (failure instanceof Error ? failure.message : "Exam bank request failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="duo-card-sm bg-[#F8FAFC] p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {rules && (
          <span
            className={`${badgeStyle} ${
              rules === "PASS"
                ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D]"
                : "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]"
            }`}
          >
            Rules {rules}
          </span>
        )}
        {exam?.status === "DRAFT" && (
          <span className={`${badgeStyle} border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]`}>
            Imported Draft
          </span>
        )}
        {exam?.status === "ARCHIVED" && (
          <span className={`${badgeStyle} border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]`}>
            Archived
          </span>
        )}
        {review?.isApproved && (
          <span className={`${badgeStyle} border-[#7DD3FC] bg-[#F0F9FF] text-[#0369A1]`}>
            Approved Revision
          </span>
        )}
        {exam?.status === "PUBLISHED" && (
          <span className={`${badgeStyle} border-[#58CC02] bg-[#F0FDF4] text-[#15803D]`}>
            Published
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!exam ? (
          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const receipt = await importDraft(source);
                setImported(receipt.exam);
                setImportedRevision(receipt.alreadyImported ? null : receipt.importedRevisionSha256 ?? null);
                setReview(await getExamReview(receipt.exam.id));
              })
            }
          >
            Import Draft to Exam Bank
          </button>
        ) : (
          <>
            <Link
              href={`/admin/exams/${exam.id}`}
              className={neutralButton}
            >
              Open in Exam Bank
            </Link>
            {!review?.isApproved && (
              <button
                type="button"
                className={secondaryButton}
                disabled={busy || !canApproveImportedRevision}
                onClick={() => void run(async () => {
                  if (!review?.currentRevisionSha256 || !canApproveImportedRevision) return;
                  // Never silently fetch and approve a newer revision after a conflict.
                  setReview(await approveExamRevision(exam.id, review.currentRevisionSha256));
                })}
              >
                Approve Revision
              </button>
            )}
            {exam.status !== "PUBLISHED" && (
              <button
                type="button"
                className={primaryButton}
                disabled={busy || !review?.isApproved}
                onClick={() =>
                  void run(async () => {
                    try {
                      await publishExam(exam);
                    } catch (failure) {
                      setReview(null);
                      await getExamReview(exam.id).then(setReview).catch(() => {});
                      throw failure;
                    }
                    setImported({ ...exam, status: "PUBLISHED" });
                    setReview(null);
                    setReview(await getExamReview(exam.id));
                  })
                }
              >
                Publish
              </button>
            )}
            <button
              type="button"
              className={neutralButton}
              disabled={busy}
              onClick={() => void run(async () => setReview(await getExamReview(exam.id)))}
            >
              Refresh status
            </button>
          </>
        )}
      </div>

      {exam && !review?.isApproved && !canApproveImportedRevision && (
        <p role="status" className="text-xs font-semibold text-amber-800">
          This draft must be reviewed in Exam Bank before approval (its revision differs from the imported artifact or cannot be verified).
        </p>
      )}

      {busy && (
        <p role="status" className="text-xs font-medium text-slate-500">
          Updating exam bank…
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
}
