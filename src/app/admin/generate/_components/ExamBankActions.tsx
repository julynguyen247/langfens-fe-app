"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useState } from "react";
import { approveExamRevision, getExamReview, importDraft, publishExam } from "../generationApi";
import type { ArtifactSource, ExamReviewStatus, ImportedExam } from "../types";

const primaryButton =
  "rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-bold text-white shadow-sm shadow-blue-600/20 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";
const secondaryButton =
  "rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3.5 py-2 text-xs font-bold text-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer";
const badgeStyle = "rounded-full border px-2.5 py-0.5 text-[11px] font-bold";

export function ExamBankActions({ source, rules }: { source: ArtifactSource; rules?: string }) {
  const [imported, setImported] = useState<ImportedExam | null>(null);
  const [review, setReview] = useState<ExamReviewStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const exam = review?.exam ?? imported;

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
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {rules && (
          <span
            className={`${badgeStyle} ${
              rules === "PASS"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-700"
            }`}
          >
            Rules {rules}
          </span>
        )}
        {exam?.status === "DRAFT" && (
          <span className={`${badgeStyle} border-blue-200 bg-blue-50 text-[#1D4ED8]`}>
            Imported Draft
          </span>
        )}
        {exam?.status === "ARCHIVED" && (
          <span className={`${badgeStyle} border-slate-300 bg-slate-100 text-slate-600`}>
            Archived
          </span>
        )}
        {review?.isApproved && (
          <span className={`${badgeStyle} border-sky-200 bg-sky-50 text-sky-700`}>
            Approved Revision
          </span>
        )}
        {exam?.status === "PUBLISHED" && (
          <span className={`${badgeStyle} border-emerald-200 bg-emerald-50 text-emerald-700`}>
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
                const { exam: importedExam } = await importDraft(source);
                setImported(importedExam);
                setReview(await getExamReview(importedExam.id));
              })
            }
          >
            Import Draft to Exam Bank
          </button>
        ) : (
          <>
            <Link
              href={`/admin/exams/${exam.id}`}
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 text-xs font-bold text-[#1D4ED8] transition"
            >
              Open in Exam Bank
            </Link>
            {!review?.isApproved && (
              <button
                type="button"
                className={secondaryButton}
                disabled={busy}
                onClick={() => void run(async () => setReview(await approveExamRevision(exam.id)))}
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
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 underline disabled:opacity-50 cursor-pointer"
              disabled={busy}
              onClick={() => void run(async () => setReview(await getExamReview(exam.id)))}
            >
              Refresh status
            </button>
          </>
        )}
      </div>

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
