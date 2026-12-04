"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ExamBankActions } from "./ExamBankActions";
import type { GenerationDomain, GenerationResult } from "../types";
import { getGenerationArtifact } from "../generationApi";
import { AdminPreviewFrame } from "@/components/admin/preview/AdminPreviewFrame";
import { QuestionRenderer } from "@/features/exam/components/QuestionRenderer";
import { normalizeExamPaper } from "@/features/exam/contract";
import type { InternalDeliveryExam, InternalDeliveryQuestion, UserAnswerValue } from "@/features/exam/types";

interface GenerationResultPreviewProps {
  result: GenerationResult;
  domain: GenerationDomain;
}

type PreviewTab = "student_preview" | "admin_answers" | "verification_gate" | "raw_json";

export function GenerationResultPreview({ result, domain }: GenerationResultPreviewProps) {
  const [activeTab, setActiveTab] = useState<PreviewTab>("student_preview");
  const [candidateAnswers, setCandidateAnswers] = useState<Record<string, UserAnswerValue>>({});
  const [downloadError, setDownloadError] = useState(false);

  async function downloadArtifact() {
    setDownloadError(false);
    try {
      const url = URL.createObjectURL(await getGenerationArtifact(result.runId));
      const link = document.createElement("a");
      link.href = url;
      link.download = `exam-${result.runId}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      setDownloadError(true);
    }
  }

  const normalizedExam: InternalDeliveryExam = normalizeExamPaper(result.studentPreview);
  const firstSection = normalizedExam.sections?.[0];
  const passageMd = firstSection?.passageMd || "";

  const handleCandidateAnswerChange = (questionId: string, val: UserAnswerValue) => {
    setCandidateAnswers((prev) => ({ ...prev, [questionId]: val }));
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "PASS":
        return (
          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
            PASS
          </span>
        );
      case "FAIL":
        return (
          <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
            FAIL
          </span>
        );
      case "UNVERIFIED":
      default:
        return (
          <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
            UNVERIFIED
          </span>
        );
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              Generated IELTS {domain === "reading" ? "Reading" : "Grammar"} Content
            </h2>
            {statusBadge(result.overallStatus)}
            <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full border border-slate-200 font-mono font-semibold">
              {result.questionCount} Questions • {result.answerSlotCount} Scoring Units
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Exam Artifact: <span className="font-mono text-slate-700">exam.json</span> • Run:{" "}
            <span className="font-mono text-slate-700">{result.runId}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 flex items-center flex-wrap gap-0.5">
            {(
              [
                ["student_preview", "Student Preview"],
                ["admin_answers", "Admin Answer Key"],
                ["verification_gate", "Completion Gate"],
                ["raw_json", "Raw Artifact"],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                  activeTab === tab
                    ? "bg-[#2563EB] text-white shadow-xs font-bold"
                    : "text-slate-600 hover:text-slate-900 font-medium"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void downloadArtifact()}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold border border-slate-300 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Download Artifact</span>
          </button>
        </div>
      </div>

      {downloadError && (
        <p role="alert" className="text-sm font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2">
          Could not download the authenticated artifact.
        </p>
      )}
      {result.artifactSha256 && (
        <p className="break-all text-xs text-slate-500">
          Artifact SHA-256: <code className="font-mono text-slate-700">{result.artifactSha256}</code>
        </p>
      )}
      {result.ruleGates && (
        <p className="text-xs font-semibold text-slate-600">
          {Object.entries(result.ruleGates)
            .map(([gate, check]) => `${gate}: ${check.status}`)
            .join(" · ")}
        </p>
      )}
      <ExamBankActions
        source={{ kind: "jobs", jobId: result.runId, domain, artifactSha256: result.artifactSha256 }}
        rules={result.ruleGates?.rules?.status}
      />

      {/* TAB 1: Student-Safe Preview */}
      {activeTab === "student_preview" && (
        <div className="space-y-6">
          <AdminPreviewFrame
            title="STUDENT-FACING DELIVERY VIEW — Verified Private Field Stripping"
            hint="Private keys, explanations, and evidence spans are completely excluded"
            variant="light"
          >
            <div className="space-y-8">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6">
                <h3 className="text-xl font-bold text-slate-900 mb-4 pb-2 border-b border-slate-200">
                  {firstSection?.title || normalizedExam.title}
                </h3>
                {firstSection?.instructionsMd && (
                  <div className="italic text-sm text-slate-600 mb-6 bg-white p-3.5 rounded-xl border border-slate-200">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{firstSection.instructionsMd}</ReactMarkdown>
                  </div>
                )}
                <div className="prose prose-slate max-w-none text-slate-800 leading-relaxed text-base space-y-4">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{passageMd}</ReactMarkdown>
                </div>
              </div>

              <div className="space-y-6">
                {firstSection?.questionGroups?.map((group, grpIdx) => (
                  <div key={group.id || grpIdx} className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-5">
                    <div className="border-b border-slate-200 pb-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] bg-blue-50 border border-blue-200 px-3 py-0.5 rounded-full">
                        Questions {group.startIdx} – {group.endIdx}
                      </span>
                      {group.instructionMd && (
                        <div className="text-sm font-medium text-slate-800 mt-2">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{group.instructionMd}</ReactMarkdown>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      {group.questions?.map((q: InternalDeliveryQuestion) => (
                        <div key={q.id} className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <span className="font-bold text-sm text-slate-900">
                              Question {q.displayIdx ?? q.idx}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                              {q.type.replace(/_/g, " ")}
                            </span>
                          </div>

                          {q.promptMd && (
                            <div className="text-sm text-slate-800 prose prose-sm max-w-none">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>{q.promptMd}</ReactMarkdown>
                            </div>
                          )}

                          <QuestionRenderer
                            question={q}
                            value={candidateAnswers[q.id || String(q.idx)] || ""}
                            onChange={(val) => handleCandidateAnswerChange(q.id || String(q.idx), val)}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </AdminPreviewFrame>
        </div>
      )}

      {/* TAB 2: Admin Answer Key */}
      {activeTab === "admin_answers" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900">
                Admin-Only Answer Key &amp; Derivation Inspection
              </h3>
              <p className="text-xs text-slate-500">
                Direct view of authoritative solutions, explanations, and evidence quotes.
              </p>
            </div>
            <span className="text-xs bg-blue-50 text-[#1D4ED8] border border-blue-200 px-3 py-1 rounded-full font-mono font-bold">
              {result.questionCount} Questions
            </span>
          </div>

          <div className="space-y-3">
            {result.adminInspection.questions.map((q) => (
              <div key={q.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
                  <span className="font-mono text-xs font-extrabold text-[#1D4ED8] bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                    Q{q.idx}
                  </span>
                  <span className="text-xs font-bold text-slate-600">{q.type.replace(/_/g, " ")}</span>
                </div>

                <div className="text-sm text-slate-800 leading-relaxed">
                  <span className="text-slate-500 font-semibold">Prompt: </span>
                  {q.promptMd}
                </div>

                {q.options && q.options.length > 0 && (
                  <div className="space-y-1.5 pl-3 border-l-2 border-slate-200">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">Options:</span>
                    {q.options.map((opt) => (
                      <div
                        key={opt.id}
                        className={`text-xs px-3 py-2 rounded-xl flex items-center justify-between border ${
                          opt.isCorrect
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200 font-bold"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        <span>{opt.contentMd}</span>
                        {opt.isCorrect && (
                          <span className="text-[10px] uppercase font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            Correct Answer
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {q.blankAcceptTexts && (
                  <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                    <span className="text-slate-500 font-bold uppercase text-[10px] block">
                      Accepted Blank Answers:
                    </span>
                    {Object.entries(q.blankAcceptTexts).map(([slot, accepts]) => (
                      <div key={slot} className="font-mono font-semibold text-emerald-700">
                        Blank [{slot}]: {Array.isArray(accepts) ? accepts.join(" | ") : String(accepts)}
                      </div>
                    ))}
                  </div>
                )}

                {q.matchPairs && (
                  <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                    <span className="text-slate-500 font-bold uppercase text-[10px] block">
                      Canonical Match Pairs:
                    </span>
                    {Object.entries(q.matchPairs).map(([target, sources]) => (
                      <div key={target} className="font-mono font-semibold text-emerald-700">
                        Target {target} → {Array.isArray(sources) ? sources.join(" | ") : String(sources)}
                      </div>
                    ))}
                  </div>
                )}

                {q.shortAnswerAcceptTexts && (
                  <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs">
                    <span className="text-slate-500 font-bold uppercase text-[10px] mr-2">Accepted Text:</span>
                    <span className="font-mono font-semibold text-emerald-700">{q.shortAnswerAcceptTexts.join(" | ")}</span>
                  </div>
                )}

                {q.explanationMd && (
                  <div className="text-xs bg-blue-50/70 border border-blue-200 rounded-xl p-3 text-slate-800">
                    <span className="font-bold text-[#1D4ED8] block mb-0.5">Author&apos;s Explanation:</span>
                    <p className="italic">{q.explanationMd}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Completion Gate */}
      {activeTab === "verification_gate" && (
        <div className="space-y-5">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 mb-1">
              {domain === "reading" ? "6-Axis Completion Gate & Review Provenance" : "Grammar Verification"}
            </h3>
            <p className="text-xs text-slate-500">
              Evaluated strictly against canonical contract specifications. Offline execution does not fabricate PASS.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {Object.entries(result.axes).map(([axis, status]) => (
              <div key={axis} className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  {axis.replace(/([A-Z])/g, " $1")}
                </span>
                <div>{statusBadge(status)}</div>
              </div>
            ))}
          </div>

          {result.checks && result.checks.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Detailed Mechanical Checks ({result.checks.length})
              </h4>
              <div className="space-y-1.5">
                {result.checks.map((chk, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">{chk.id}</span>
                      <span className="text-slate-700 truncate">{chk.message}</span>
                    </div>
                    {statusBadge(chk.status)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.diagnostics && result.diagnostics.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Gate Diagnostics ({result.diagnostics.length})
              </h4>
              <div className="space-y-1.5">
                {result.diagnostics.map((diag, i) => (
                  <div key={i} className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-rose-700">{diag.code}</span>
                      {statusBadge(diag.status)}
                    </div>
                    <p className="text-slate-700">{diag.message}</p>
                    {diag.path && <span className="font-mono text-[10px] text-slate-500">Path: {diag.path}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Raw Artifact JSON */}
      {activeTab === "raw_json" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Raw Exam JSON Artifact (Canonical Container Format)
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              Reference: {result.artifactRef}
            </span>
          </div>
          <pre className="p-4 bg-slate-950 rounded-xl border border-slate-800 font-mono text-xs text-slate-200 overflow-x-auto max-h-[500px]">
            {JSON.stringify(result.studentPreview, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
