"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useState } from "react";
import { approveExamRevision, getExamReview, importDraft, publishExam } from "../generationApi";
import type { ArtifactSource, ExamReviewStatus, ImportedExam } from "../types";

const buttonStyle = "rounded-md border border-indigo-500/40 bg-indigo-950 px-3 py-1.5 text-sm font-medium text-indigo-100 hover:bg-indigo-900 disabled:opacity-60";
const badgeStyle = "rounded border px-2 py-0.5 text-xs font-semibold";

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
        ? failure.response?.data?.message : undefined;
      setError(message ?? (failure instanceof Error ? failure.message : "Exam bank request failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {rules && <span className={`${badgeStyle} ${rules === "PASS" ? "border-emerald-700 text-emerald-300" : "border-amber-700 text-amber-300"}`}>Rules {rules}</span>}
        {exam?.status === "DRAFT" && <span className={`${badgeStyle} border-indigo-700 text-indigo-300`}>Imported Draft</span>}
        {exam?.status === "ARCHIVED" && <span className={`${badgeStyle} border-slate-600 text-slate-300`}>Archived</span>}
        {review?.isApproved && <span className={`${badgeStyle} border-sky-700 text-sky-300`}>Approved Revision</span>}
        {exam?.status === "PUBLISHED" && <span className={`${badgeStyle} border-violet-700 text-violet-300`}>Published</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!exam ? (
          <button type="button" className={buttonStyle} disabled={busy} onClick={() => void run(async () => {
            const { exam: importedExam } = await importDraft(source);
            setImported(importedExam);
            setReview(await getExamReview(importedExam.id));
          })}>Import Draft to Exam Bank</button>
        ) : (
          <>
            <Link href={`/admin/exams/${exam.id}`} className="px-2 text-sm text-indigo-300 underline">Open in Exam Bank</Link>
            {!review?.isApproved && <button type="button" className={buttonStyle} disabled={busy}
              onClick={() => void run(async () => setReview(await approveExamRevision(exam.id)))}>Approve Revision</button>}
            {exam.status !== "PUBLISHED" && <button type="button" className={buttonStyle} disabled={busy || !review?.isApproved}
              onClick={() => void run(async () => {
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
              })}>Publish</button>}
            <button type="button" className="px-2 text-sm text-slate-300 underline disabled:opacity-60" disabled={busy}
              onClick={() => void run(async () => setReview(await getExamReview(exam.id)))}>Refresh status</button>
          </>
        )}
      </div>
      {busy && <p role="status" className="text-sm text-slate-300">Updating exam bank…</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
