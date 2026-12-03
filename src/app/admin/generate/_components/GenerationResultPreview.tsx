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

  // Normalize student delivery exam structure
  const normalizedExam: InternalDeliveryExam = normalizeExamPaper(result.studentPreview);
  const firstSection = normalizedExam.sections?.[0];
  const passageMd = firstSection?.passageMd || "";

  const handleCandidateAnswerChange = (questionId: string, val: UserAnswerValue) => {
    setCandidateAnswers((prev) => ({ ...prev, [questionId]: val }));
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "PASS":
        return <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded text-[11px] font-bold">PASS</span>;
      case "FAIL":
        return <span className="bg-red-500/20 text-red-300 border border-red-500/40 px-2 py-0.5 rounded text-[11px] font-bold">FAIL</span>;
      case "UNVERIFIED":
      default:
        return <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded text-[11px] font-bold">UNVERIFIED</span>;
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl shadow-slate-950/40 space-y-6">
      {/* Header & Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-white tracking-tight">Generated IELTS {domain === "reading" ? "Reading" : "Grammar"} Content</h2>
            {statusBadge(result.overallStatus)}
            <span className="text-xs bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded border border-slate-700 font-mono">
              {result.questionCount} Questions • {result.answerSlotCount} Scoring Units
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Exam Artifact: <span className="font-mono text-slate-300">exam.json</span> • Run: <span className="font-mono text-slate-300">{result.runId}</span>
          </p>
        </div>

        {/* Tab switchers and artifact download */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="bg-slate-950 p-1 rounded-lg border border-slate-800 flex items-center">
            <button
              onClick={() => setActiveTab("student_preview")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "student_preview"
                  ? "bg-indigo-600 text-white shadow-sm font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Student Preview
            </button>
            <button
              onClick={() => setActiveTab("admin_answers")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "admin_answers"
                  ? "bg-indigo-600 text-white shadow-sm font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Admin Answer Key
            </button>
            <button
              onClick={() => setActiveTab("verification_gate")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "verification_gate"
                  ? "bg-indigo-600 text-white shadow-sm font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Completion Gate
            </button>
            <button
              onClick={() => setActiveTab("raw_json")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                activeTab === "raw_json"
                  ? "bg-indigo-600 text-white shadow-sm font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Raw Artifact
            </button>
          </div>

          <button
            type="button"
            onClick={() => void downloadArtifact()}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium border border-slate-700 flex items-center gap-1.5 transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            <span>Download Artifact</span>
          </button>
        </div>
      </div>

      {downloadError && <p role="alert" className="text-sm text-red-300">Could not download the authenticated artifact.</p>}
      {result.artifactSha256 && <p className="break-all text-xs text-slate-300">Artifact SHA-256: <code>{result.artifactSha256}</code></p>}
      {result.ruleGates && <p className="text-sm text-slate-300">{Object.entries(result.ruleGates).map(([gate, check]) => `${gate}: ${check.status}`).join(" · ")}</p>}
      <ExamBankActions
        source={{ kind: "jobs", jobId: result.runId, domain, artifactSha256: result.artifactSha256 }}
        rules={result.ruleGates?.rules?.status}
      />

      {/* ── TAB 1: Student-Safe Exam Preview ── */}
      {activeTab === "student_preview" && (
        <div className="space-y-6">
          <AdminPreviewFrame
            title="STUDENT-FACING DELIVERY VIEW — Verified Private Field Stripping"
            hint="Private keys, explanations, and evidence spans are completely excluded"
            variant="light"
          >
            <div className="space-y-8">
              {/* Passage text */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6">
                <h3 className="text-xl font-bold font-serif text-slate-900 mb-4 pb-2 border-b border-slate-200">
                  {firstSection?.title || normalizedExam.title}
                </h3>
                {firstSection?.instructionsMd && (
                  <div className="italic text-sm text-slate-600 mb-6 bg-slate-100 p-3 rounded-lg border border-slate-200/60">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{firstSection.instructionsMd}</ReactMarkdown>
                  </div>
                )}
                <div className="prose prose-slate max-w-none text-slate-800 leading-relaxed text-justify font-serif text-base space-y-4">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{passageMd}</ReactMarkdown>
                </div>
              </div>

              {/* Question groups and interactive questions */}
              <div className="space-y-8">
                {firstSection?.questionGroups?.map((group, grpIdx) => (
                  <div key={group.id || grpIdx} className="bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-6">
                    <div className="border-b border-slate-200 pb-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                          Questions {group.startIdx} – {group.endIdx}
                        </span>
                      </div>
                      {group.instructionMd && (
                        <div className="text-sm font-medium text-slate-800 mt-2">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{group.instructionMd}</ReactMarkdown>
                        </div>
                      )}
                    </div>

                    <div className="space-y-6">
                      {group.questions?.map((q: InternalDeliveryQuestion) => (
                        <div key={q.id} className="p-4 bg-white rounded-lg border border-slate-200 shadow-sm space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <span className="font-bold text-sm text-slate-900">
                              Question {q.displayIdx ?? q.idx}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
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

      {/* ── TAB 2: Admin Answer Key & Evidence ── */}
      {activeTab === "admin_answers" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-white">
                Admin-Only Answer Key & Derivation Inspection
              </h3>
              <p className="text-xs text-slate-400">
                Direct view of authoritative solutions, explanations, and evidence quotes.
              </p>
            </div>
            <span className="text-xs bg-indigo-950 text-indigo-300 border border-indigo-500/30 px-2.5 py-1 rounded font-mono">
              {result.questionCount} Questions
            </span>
          </div>

          <div className="space-y-4">
            {result.adminInspection.questions.map((q) => (
              <div key={q.id} className="bg-slate-950/80 border border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-400 bg-indigo-950 px-2 py-0.5 rounded border border-indigo-500/30">
                      Q{q.idx}
                    </span>
                    <span className="text-xs font-semibold text-slate-300">
                      {q.type.replace(/_/g, " ")}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-slate-200 leading-relaxed">
                  <span className="text-slate-400 font-medium">Prompt: </span>
                  {q.promptMd}
                </div>

                {/* Multiple/Single Choice options */}
                {q.options && q.options.length > 0 && (
                  <div className="space-y-1.5 pl-2 border-l-2 border-slate-800">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase">Options:</span>
                    {q.options.map((opt) => (
                      <div
                        key={opt.id}
                        className={`text-xs px-2.5 py-1.5 rounded flex items-center justify-between ${
                          opt.isCorrect
                            ? "bg-emerald-950/60 text-emerald-200 border border-emerald-500/40 font-semibold"
                            : "bg-slate-900 text-slate-400"
                        }`}
                      >
                        <span>{opt.contentMd}</span>
                        {opt.isCorrect && (
                          <span className="text-[10px] uppercase font-bold text-emerald-400 bg-emerald-900/40 px-1.5 py-0.5 rounded">
                            Correct Answer
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Blank Accept Texts */}
                {q.blankAcceptTexts && (
                  <div className="bg-slate-900/90 p-2.5 rounded border border-slate-800 text-xs space-y-1">
                    <span className="text-slate-400 font-semibold uppercase text-[10px] block">
                      Accepted Blank Answers:
                    </span>
                    {Object.entries(q.blankAcceptTexts).map(([slot, accepts]) => (
                      <div key={slot} className="font-mono text-emerald-300">
                        Blank [{slot}]: {Array.isArray(accepts) ? accepts.join(" | ") : String(accepts)}
                      </div>
                    ))}
                  </div>
                )}

                {/* Match Pairs */}
                {q.matchPairs && (
                  <div className="bg-slate-900/90 p-2.5 rounded border border-slate-800 text-xs space-y-1">
                    <span className="text-slate-400 font-semibold uppercase text-[10px] block">
                      Canonical Match Pairs:
                    </span>
                    {Object.entries(q.matchPairs).map(([target, sources]) => (
                      <div key={target} className="font-mono text-emerald-300">
                        Target {target} → {Array.isArray(sources) ? sources.join(" | ") : String(sources)}
                      </div>
                    ))}
                  </div>
                )}

                {/* Short Answer Texts */}
                {q.shortAnswerAcceptTexts && (
                  <div className="bg-slate-900/90 p-2.5 rounded border border-slate-800 text-xs">
                    <span className="text-slate-400 font-semibold uppercase text-[10px] mr-2">Accepted Text:</span>
                    <span className="font-mono text-emerald-300">{q.shortAnswerAcceptTexts.join(" | ")}</span>
                  </div>
                )}

                {/* Explanation */}
                {q.explanationMd && (
                  <div className="text-xs bg-indigo-950/30 border border-indigo-500/20 rounded p-2.5 text-indigo-200">
                    <span className="font-semibold text-indigo-300 block mb-0.5">Author's Explanation:</span>
                    <p className="italic">{q.explanationMd}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 3: Completion Gate & Verification ── */}
      {activeTab === "verification_gate" && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white mb-1">
              {domain === "reading" ? "6-Axis Completion Gate & Review Provenance" : "Grammar Verification"}
            </h3>
            <p className="text-xs text-slate-400">
              Evaluated strictly against the canonical contract specifications. Offline execution does not fabricate PASS.
            </p>
          </div>

          {/* 6 Axes Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {Object.entries(result.axes).map(([axis, status]) => (
              <div key={axis} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-2">
                  {axis.replace(/([A-Z])/g, " $1")}
                </span>
                <div className="flex items-center justify-between">
                  {statusBadge(status)}
                </div>
              </div>
            ))}
          </div>

          {/* Checks list */}
          {result.checks && result.checks.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Detailed Mechanical Checks ({result.checks.length})
              </h4>
              <div className="space-y-1.5">
                {result.checks.map((chk, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2.5 rounded bg-slate-950/60 border border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-400">{chk.id}</span>
                      <span className="text-slate-300 truncate max-w-md">{chk.message}</span>
                    </div>
                    {statusBadge(chk.status)}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Diagnostics list */}
          {result.diagnostics && result.diagnostics.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Gate Diagnostics ({result.diagnostics.length})
              </h4>
              <div className="space-y-1.5">
                {result.diagnostics.map((diag, i) => (
                  <div
                    key={i}
                    className="p-3 rounded bg-slate-950/80 border border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-red-400">{diag.code}</span>
                      {statusBadge(diag.status)}
                    </div>
                    <p className="text-slate-300">{diag.message}</p>
                    {diag.path && <span className="font-mono text-[10px] text-slate-500">Path: {diag.path}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: Raw Artifact JSON ── */}
      {activeTab === "raw_json" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Raw Exam JSON Artifact (Canonical Container Format)
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              Reference: {result.artifactRef}
            </span>
          </div>
          <pre className="p-4 bg-slate-950 rounded-lg border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto max-h-[500px]">
            {JSON.stringify(result.studentPreview, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
