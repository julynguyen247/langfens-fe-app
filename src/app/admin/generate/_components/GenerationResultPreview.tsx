"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ExamBankActions } from "./ExamBankActions";
import type { GenerationDomain, GenerationResult } from "../types";
import { getGenerationArtifact } from "../generationApi";
import { AdminPreviewFrame } from "@/components/admin/preview/AdminPreviewFrame";
import { PsychometricWorkbenchPanel } from "@/components/admin/workbench/PsychometricWorkbenchPanel";
import type { EvaluatableQuestion } from "@/app/admin/_lib/psychometricEval";
import { QuestionRenderer } from "@/features/exam/components/QuestionRenderer";
import { normalizeExamPaper } from "@/features/exam/contract";
import { hasInlineCompletionPrompt } from "@/features/exam/questionFormatting";
import type { InternalDeliveryExam, InternalDeliveryQuestion, UserAnswerValue } from "@/features/exam/types";

interface GenerationResultPreviewProps {
  result: GenerationResult;
  domain: GenerationDomain;
}

type PreviewTab = "student_preview" | "admin_answers" | "verification_gate" | "psychometric_qa" | "raw_json";

export function GenerationResultPreview({ result, domain }: GenerationResultPreviewProps) {
  const [activeTab, setActiveTab] = useState<PreviewTab>("student_preview");
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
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
  const sections = normalizedExam.sections ?? [];
  const activeSection = sections[activeSectionIdx] ?? sections[0];
  const passageMd = activeSection?.passageMd || "";

  const handleCandidateAnswerChange = (questionId: string, val: UserAnswerValue) => {
    setCandidateAnswers((prev) => ({ ...prev, [questionId]: val }));
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "PASS":
        return (
          <span className="bg-[#F0FDF4] text-[#15803D] border-2 border-[#58CC02] px-2.5 py-0.5 rounded-full text-[11px] font-bold">
            PASS
          </span>
        );
      case "FAIL":
        return (
          <span className="bg-[#FFF1F2] text-[#B91C1C] border-2 border-[#FDA4AF] px-2.5 py-0.5 rounded-full text-[11px] font-bold">
            FAIL
          </span>
        );
      case "UNVERIFIED":
      default:
        return (
          <span className="bg-[#FFFBEB] text-[#B45309] border-2 border-[#FCD34D] px-2.5 py-0.5 rounded-full text-[11px] font-bold">
            UNVERIFIED
          </span>
        );
    }
  };

  return (
    <div className="duo-card p-5 sm:p-6 space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b-2 border-[#E2E8F0]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-bold text-[#0F172A]">
              Generated IELTS {domain === "reading" ? "Reading" : "Grammar"} Content
            </h2>
            {statusBadge(result.overallStatus)}
            <span className="text-xs bg-[#F1F5F9] text-[#334155] px-2.5 py-0.5 rounded-full border-2 border-[#E2E8F0] tabular-nums font-bold">
              {result.questionCount} Questions • {result.answerSlotCount} Scoring Units
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Exam Artifact: <span className="font-semibold text-[#334155]">exam.json</span> • Run:{" "}
            <span className="font-semibold text-[#334155]">{result.runId}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="duo-card-sm bg-[#F8FAFC] p-1 inline-flex items-center flex-wrap gap-1">
            {(
              [
                ["student_preview", "Student Preview"],
                ["admin_answers", "Admin Answer Key"],
                ["verification_gate", "Completion Gate"],
                ["psychometric_qa", "8-Gate & UTF-16 QA"],
                ["raw_json", "Raw Artifact"],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`h-8 px-3 inline-flex items-center justify-center rounded-[10px] text-xs border-2 transition-all cursor-pointer ${
                  activeTab === tab
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold shadow-[0_2px_0_#38BDF8]"
                    : "border-transparent text-[#334155] hover:text-[#0F172A] font-semibold"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void downloadArtifact()}
            className="duo-btn-secondary h-9 px-3.5 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Download Artifact</span>
          </button>
        </div>
      </div>

      {downloadError && (
        <p role="alert" className="text-sm font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-[10px] px-3.5 py-2">
          Could not download the authenticated artifact.
        </p>
      )}
      {result.artifactSha256 && (
        <p className="break-all text-xs text-[#64748B]">
          Artifact SHA-256: <code className="font-mono text-[#334155]">{result.artifactSha256}</code>
        </p>
      )}
      {result.ruleGates && (
        <p className="text-xs font-semibold text-[#334155]">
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
        <div className="space-y-4">
          {sections.length > 1 && (
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Exam sections">
              {sections.map((sec, idx) => {
                const isSelected = idx === activeSectionIdx;
                return (
                  <button
                    key={sec.id || idx}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveSectionIdx(idx)}
                    className={`h-9 px-3.5 rounded-[10px] text-xs font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {sec.title || `Section ${idx + 1}`}
                  </button>
                );
              })}
            </div>
          )}

          <AdminPreviewFrame
            title="STUDENT-FACING DELIVERY VIEW — Verified Private Field Stripping"
            hint="Private keys, explanations, and evidence spans are completely excluded"
            variant="light"
          >
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A] pb-3 border-b border-[#E2E8F0]">
                  {activeSection?.title || normalizedExam.title}
                </h3>
                {activeSection?.instructionsMd && (
                  <div className="mt-4 italic text-sm text-[#334155] bg-[#F8FAFC] border-l-2 border-[#2563EB] px-4 py-2.5 rounded-r-[8px]">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeSection.instructionsMd}</ReactMarkdown>
                  </div>
                )}
                {passageMd && (
                  <div className="mt-4 prose max-w-none text-[15px] leading-relaxed text-[#1E293B]">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{passageMd}</ReactMarkdown>
                  </div>
                )}
              </div>

              {activeSection?.questionGroups && activeSection.questionGroups.length > 0 && (
                <div className="space-y-6 pt-5 border-t border-[#E2E8F0]">
                  {activeSection.questionGroups.map((group, grpIdx) => (
                    <div key={group.id || grpIdx} className="space-y-4">
                      <div className="pb-2 border-b border-[#E2E8F0]">
                        <span className="inline-flex items-center text-xs font-bold uppercase tracking-wider text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] px-2.5 py-0.5 rounded-full tabular-nums">
                          Questions {group.startIdx} – {group.endIdx}
                        </span>
                        {group.instructionMd && (
                          <div className="text-sm font-medium text-[#1E293B] mt-2 leading-relaxed">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{group.instructionMd}</ReactMarkdown>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        {group.questions?.map((q: InternalDeliveryQuestion) => (
                          <div key={q.id} className="p-4 bg-[#F8FAFC] rounded-[10px] border border-[#E2E8F0] space-y-3">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E8F0]">
                              <span className="font-bold text-sm text-[#0F172A] tabular-nums">
                                Question {q.displayIdx ?? q.idx}
                              </span>
                              <span className="text-[11px] font-semibold text-[#64748B] bg-white border border-[#E2E8F0] px-2 py-0.5 rounded-[6px]">
                                {q.type.replace(/_/g, " ")}
                              </span>
                            </div>

                            {q.promptMd && !hasInlineCompletionPrompt(q) && (
                              <div className="prose max-w-none text-sm leading-relaxed text-[#1E293B]">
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
              )}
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
                        #{slot}: {Array.isArray(accepts) ? accepts.join(" | ") : String(accepts)}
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

      {/* TAB 3.5: 8-Gate Psychometric QA, UTF-16 Spans, 4-Arm & RFC 6902 Patch */}
      {activeTab === "psychometric_qa" && (
        <PsychometricWorkbenchPanel
          title={result.adminInspection.title || result.runId}
          passageMd={result.adminInspection.passageMd || ""}
          questions={result.adminInspection.questions as EvaluatableQuestion[]}
          ruleGates={result.ruleGates}
        />
      )}

      {/* TAB 4: Raw Artifact JSON */}
      {activeTab === "raw_json" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
              Raw Exam JSON Artifact (Canonical Container Format)
            </span>
            <span className="text-xs text-[#64748B]">
              Reference: {result.artifactRef}
            </span>
          </div>
          <pre className="p-4 bg-[#F8FAFC] rounded-[16px] border-2 border-[#CBD5E1] font-mono text-xs text-[#0F172A] overflow-x-auto max-h-[500px]">
            {JSON.stringify(result.studentPreview, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
