"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getStoredAdminUser, isAdminRole } from "@/app/admin/_lib/adminAuth";
import { useSearchParams } from "next/navigation";
import {
  batchApproveMicroBank,
  getFullExamForEditor,
  listExams,
  updateQuestion,
} from "@/app/admin/_lib/adminApi";
import type { AdminExamListItem, InternalDeliveryExam } from "@/app/admin/_lib/types";
import {
  getGenerationConfig,
  getGenerationEvidence,
  getGenerationResult,
  listGenerationRuns,
} from "@/app/admin/generate/generationApi";
import type {
  GenerationConfig,
  GenerationEvidence,
  GenerationResult,
  GenerationRun,
} from "@/app/admin/generate/types";
import type { EvaluatableQuestion } from "@/app/admin/_lib/psychometricEval";
import { PsychometricWorkbenchPanel } from "@/components/admin/workbench/PsychometricWorkbenchPanel";
import {
  AdminDegradedAiBanner,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminToast,
  extractApiError,
} from "@/components/admin/AdminStateViews";

function AiWorkbenchContent() {
  const searchParams = useSearchParams();
  const initialExamId = searchParams.get("examId");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [degradedReasons, setDegradedReasons] = useState<string[]>([]);

  const [exams, setExams] = useState<AdminExamListItem[]>([]);
  const [runs, setRuns] = useState<GenerationRun[]>([]);
  const [evidence, setEvidence] = useState<GenerationEvidence | null>(null);
  const [genConfig, setGenConfig] = useState<GenerationConfig | null>(null);

  // Active inspected artifact
  const [sourceMode, setSourceMode] = useState<"exam" | "run" | "evidence">("exam");
  const [selectedExamId, setSelectedExamId] = useState<string>(initialExamId || "");
  const [selectedRunId, setSelectedRunId] = useState<string>("");
  const [loadedExam, setLoadedExam] = useState<InternalDeliveryExam | null>(null);
  const [loadedResult, setLoadedResult] = useState<GenerationResult | null>(null);
  const [patchedQuestions, setPatchedQuestions] = useState<EvaluatableQuestion[] | null>(null);
  const [artifactLoading, setArtifactLoading] = useState(false);

  // Micro-bank batch approve state
  const [selectedBatchIds, setSelectedBatchIds] = useState<Set<string>>(new Set());
  const [batchScope, setBatchScope] = useState<
    "PRE_APPROVED_MICRO_BANK" | "PUBLIC" | "PRIVATE_LEARNER"
  >("PRE_APPROVED_MICRO_BANK");
  const [remedialJson, setRemedialJson] = useState("");
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  useEffect(() => { setIsAdminUser(isAdminRole(getStoredAdminUser()?.roles)); }, []);
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(
    null
  );

  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3800);
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    const degraded: string[] = [];

    try {
      const [examRes, runRes, evRes, cfgRes] = await Promise.allSettled([
        listExams(),
        listGenerationRuns(),
        getGenerationEvidence(),
        getGenerationConfig(),
      ]);

      if (examRes.status === "fulfilled") {
        setExams(examRes.value);
        if (!selectedExamId && examRes.value.length > 0) {
          setSelectedExamId(initialExamId || examRes.value[0].id);
        }
      } else {
        throw examRes.reason;
      }

      if (runRes.status === "fulfilled") {
        const completed = runRes.value.filter((r) => r.status === "completed");
        setRuns(completed);
        if (completed.length > 0 && !selectedRunId) {
          setSelectedRunId(completed[0].id);
        }
      } else {
        degraded.push("Generation harness jobs unavailable");
      }

      if (evRes.status === "fulfilled") {
        setEvidence(evRes.value);
      } else {
        degraded.push("Historical 4-arm evidence receipts unavailable");
      }

      if (cfgRes.status === "fulfilled") {
        setGenConfig(cfgRes.value);
        if (cfgRes.value.mode !== "native") {
          degraded.push(`Generation harness running in ${cfgRes.value.mode} mode`);
        }
      }

      setDegradedReasons(degraded);
    } catch (err) {
      setError(extractApiError(err, "Failed to load AI Workbench"));
    } finally {
      setLoading(false);
    }
  }, [initialExamId, selectedExamId, selectedRunId]);

  useEffect(() => {
    void loadWorkspace();
  }, []);

  // Load selected Exam or Run
  useEffect(() => {
    if (sourceMode === "exam" && selectedExamId) {
      setArtifactLoading(true);
      setPatchedQuestions(null);
      void getFullExamForEditor(selectedExamId)
        .then((ex) => {
          setLoadedExam(ex);
          setLoadedResult(null);
        })
        .catch((err) => {
          showToast(extractApiError(err, "Failed to load exam for inspection"), "error");
        })
        .finally(() => setArtifactLoading(false));
    } else if (sourceMode === "run" && selectedRunId) {
      setArtifactLoading(true);
      setPatchedQuestions(null);
      void getGenerationResult(selectedRunId)
        .then((res) => {
          setLoadedResult(res);
          setLoadedExam(null);
        })
        .catch((err) => {
          showToast(extractApiError(err, "Failed to load generation result"), "error");
        })
        .finally(() => setArtifactLoading(false));
    }
  }, [sourceMode, selectedExamId, selectedRunId]);

  const activeInspection = useMemo<{
    title: string;
    passageMd: string;
    questions: EvaluatableQuestion[];
    ruleGates?: Record<string, { status: string; codes?: string[] }>;
  }>(() => {
    if (sourceMode === "run" && loadedResult) {
      const qs: EvaluatableQuestion[] = loadedResult.adminInspection.questions.map((q) => ({
        id: q.id,
        idx: q.idx,
        type: q.type,
        difficulty: 3,
        promptMd: q.promptMd,
        explanationMd: q.explanationMd,
        options: q.options,
        blankAcceptTexts: q.blankAcceptTexts,
        matchPairs: q.matchPairs,
        shortAnswerAcceptTexts: q.shortAnswerAcceptTexts,
        evidence: q.evidence,
      }));
      return {
        title: loadedResult.adminInspection.title || loadedResult.runId,
        passageMd: loadedResult.adminInspection.passageMd || "",
        questions: patchedQuestions ?? qs,
        ruleGates: loadedResult.ruleGates,
      };
    }

    if (sourceMode === "evidence" && evidence?.examples?.[0]) {
      const ex = evidence.examples[0];
      const qs: EvaluatableQuestion[] = (
        ex.preview.groups?.flatMap((g) => g.questions) ??
        ex.preview.questions ??
        []
      ).map((q, i) => ({
        idx: typeof q.number === "number" ? q.number : i + 1,
        type: q.type,
        difficulty: 3,
        promptMd: q.prompt,
        options: q.options.map((o, oi) => ({ idx: oi + 1, contentMd: o })),
      }));
      return {
        title: ex.title,
        passageMd: ex.preview.passage || "",
        questions: patchedQuestions ?? qs,
      };
    }

    if (loadedExam) {
      const firstSec = loadedExam.sections[0];
      const qs: EvaluatableQuestion[] = (loadedExam.sections || []).flatMap((s) =>
        (s.questions || []).map((q) => ({
          id: q.id,
          idx: q.idx,
          type: q.type,
          difficulty: q.difficulty,
          promptMd: q.promptMd,
          explanationMd: q.explanationMd,
          options: q.options,
          blankAcceptTexts: q.blankAcceptTexts,
          matchPairs: q.matchPairs,
          shortAnswerAcceptTexts: q.shortAnswerAcceptTexts,
          evidenceJson: q.evidenceJson,
        }))
      );
      return {
        title: loadedExam.title,
        passageMd: firstSec?.passageMd || firstSec?.transcriptMd || "",
        questions: patchedQuestions ?? qs,
      };
    }

    return { title: "No Artifact Selected", passageMd: "", questions: [] };
  }, [sourceMode, loadedResult, evidence, loadedExam, patchedQuestions]);

  const toggleBatchExam = (id: string) => {
    setSelectedBatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchApprove = async () => {
    if (!isAdminUser) {
      showToast("Only administrators can publish approved exam revisions.", "error");
      return;
    }
    if (selectedBatchIds.size === 0) {
      showToast("Select at least one exam to batch-approve.", "error");
      return;
    }
    setBatchSubmitting(true);
    try {
      const res = await batchApproveMicroBank({
        examIds: Array.from(selectedBatchIds),
        visibilityScope: batchScope,
        remedialBlueprintJson: remedialJson.trim() || null,
      });
      showToast(`Published ${res.length} approved micro-bank item(s) as ${batchScope}`, "success");
      setSelectedBatchIds(new Set());
      const refreshed = await listExams();
      setExams(refreshed);
    } catch (err) {
      showToast(extractApiError(err, "Micro-bank batch approve failed"), "error");
    } finally {
      setBatchSubmitting(false);
    }
  };

  const handlePersistPatchedQuestion = async (q: EvaluatableQuestion) => {
    if (sourceMode !== "exam" || !loadedExam || !q.id) {
      showToast("Save individual questions is available when inspecting a saved Exam Bank item.", "info");
      return;
    }
    const owningSec = loadedExam.sections.find((s) =>
      s.questions.some((sq) => sq.id === q.id || sq.idx === q.idx)
    );
    const origQ = owningSec?.questions.find((sq) => sq.id === q.id);
    if (!owningSec?.id || !origQ) return;
    try {
      await updateQuestion(q.id, {
        SectionId: owningSec.id,
        Idx: q.idx,
        Type: origQ.type,
        Skill: origQ.skill,
        Difficulty: q.difficulty ?? origQ.difficulty,
        PromptMd: q.promptMd ?? origQ.promptMd ?? null,
        ExplanationMd: q.explanationMd ?? origQ.explanationMd ?? null,
        ImageUrl: origQ.imageUrl ?? null,
        BlankAcceptTexts: origQ.blankAcceptTexts ?? null,
        BlankAcceptRegex: origQ.blankAcceptRegex ?? null,
        MatchPairs: origQ.matchPairs ?? null,
        OrderCorrects: origQ.orderCorrects ?? null,
        ShortAnswerAcceptTexts: origQ.shortAnswerAcceptTexts ?? null,
        ShortAnswerAcceptRegex: origQ.shortAnswerAcceptRegex ?? null,
        GroupId: origQ.groupId ?? null,
        WordList: origQ.wordList ?? null,
        ModelAnswers: origQ.modelAnswers ?? null,
        KcTag: origQ.kcTag ?? null,
        EvidenceJson: origQ.evidenceJson ?? null,
      });
      showToast(`Saved patched Q${q.idx} to exam bank`, "success");
    } catch (err) {
      showToast(extractApiError(err, "Failed to persist patched question"), "error");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20 min-w-0">
      {/* ponytail: inline header avoids AdminPageHeader's truncate on h1 so mobile wraps cleanly */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b-2 border-[#E2E8F0] min-w-0">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
            Editorial • AI Workbench
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] break-words">
            AI Quality Workbench &amp; Micro-Bank
          </h1>
          <p className="mt-1 text-sm font-normal text-[#64748B]">
            Inspect UTF-16 passage evidence spans, blind solver diff flags, 8 psychometric gates, 4-arm outputs, RFC 6902 patches, and PRE_APPROVED_MICRO_BANK batch approval.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link href="/admin/generate" className="duo-btn-primary h-10 px-4 text-xs inline-flex items-center">
            Launch Generation Harness
          </Link>
          <Link href="/admin/exams" className="duo-btn-secondary h-10 px-4 text-xs inline-flex items-center">
            Exam Bank
          </Link>
        </div>
      </div>

      {degradedReasons.length > 0 && (
        <AdminDegradedAiBanner
          message={degradedReasons.join(" · ")}
          detail={
            genConfig
              ? `Harness mode: ${genConfig.mode.toUpperCase()}. Offline psychometric gates and Exam Bank batch-approval remain fully functional.`
              : "Offline psychometric gates and Exam Bank batch-approval remain fully functional."
          }
          onRetry={() => void loadWorkspace()}
        />
      )}

      {loading ? (
        <AdminLoadingState label="Loading AI Workbench..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadWorkspace()} />
      ) : (
        <>
          {/* Source Switcher */}
          <div className="duo-card p-4 sm:p-5 space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 min-w-0">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {(
                  [
                    ["exam", `Exam Bank (${exams.length})`],
                    ["run", `Harness Runs (${runs.length})`],
                    ["evidence", "4-Arm Historical Evidence"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSourceMode(mode)}
                    className={`h-9 px-3.5 rounded-[12px] text-xs font-bold border-2 cursor-pointer transition-all ${
                      sourceMode === mode
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] shadow-[0_2px_0_#38BDF8]"
                        : "bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {sourceMode === "exam" && exams.length > 0 && (
                <select
                  aria-label="Select exam to inspect"
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="duo-input h-9 px-3 text-xs font-semibold text-[#0F172A] w-full max-w-full min-w-0 sm:w-auto sm:max-w-sm"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.status})
                    </option>
                  ))}
                </select>
              )}

              {sourceMode === "run" && runs.length > 0 && (
                <select
                  aria-label="Select generation run to inspect"
                  value={selectedRunId}
                  onChange={(e) => setSelectedRunId(e.target.value)}
                  className="duo-input h-9 px-3 text-xs font-semibold text-[#0F172A] w-full max-w-full min-w-0 sm:w-auto sm:max-w-sm"
                >
                  {runs.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.configuration?.topic || r.id} ({r.domain})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {artifactLoading ? (
            <AdminLoadingState label="Loading artifact for psychometric inspection..." />
          ) : activeInspection.questions.length === 0 ? (
            <AdminEmptyState
              title="No questions available in selected source"
              description="Select an exam with questions, run the AI Generation Harness, or switch to Historical Evidence."
              action={
                <Link href="/admin/generate" className="duo-btn-primary h-10 px-5 text-xs inline-flex items-center">
                  Open AI Generation Harness
                </Link>
              }
            />
          ) : (
            <PsychometricWorkbenchPanel
              title={activeInspection.title}
              passageMd={activeInspection.passageMd}
              questions={activeInspection.questions}
              ruleGates={activeInspection.ruleGates}
              historicalArmStats={evidence?.historical_rules_pass}
              onQuestionsPatched={(patched) => setPatchedQuestions(patched)}
              onPersistPatchedQuestion={
                sourceMode === "exam" ? handlePersistPatchedQuestion : undefined
              }
            />
          )}

          {/* PRE_APPROVED_MICRO_BANK Batch-Approve Panel */}
          <section className="duo-card p-5 sm:p-6 space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b-2 border-[#E2E8F0] min-w-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#0F172A] break-words">
                  PRE_APPROVED_MICRO_BANK Batch Approval
                </h2>
                <p className="text-xs text-[#64748B]">
                  Administrators can publish individually approved current revisions together via{" "}
                  <code className="font-mono break-all">POST /api-exams/admin/exam/micro-bank/batch-approve</code>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <select
                  aria-label="Visibility Scope"
                  value={batchScope}
                  onChange={(e) =>
                    setBatchScope(
                      e.target.value as "PRE_APPROVED_MICRO_BANK" | "PUBLIC" | "PRIVATE_LEARNER"
                    )
                  }
                  className="duo-input h-9 px-3 text-xs font-bold text-[#0F172A] w-full sm:w-auto max-w-full min-w-0"
                >
                  <option value="PRE_APPROVED_MICRO_BANK">PRE_APPROVED_MICRO_BANK</option>
                  <option value="PUBLIC">PUBLIC</option>
                  <option value="PRIVATE_LEARNER">PRIVATE_LEARNER</option>
                </select>
                <button
                  type="button"
                  disabled={!isAdminUser || batchSubmitting || selectedBatchIds.size === 0}
                  onClick={() => void handleBatchApprove()}
                  className="duo-btn-success h-9 px-4 text-xs cursor-pointer disabled:opacity-50"
                >
                  {batchSubmitting
                    ? "Publishing..."
                    : `Publish Approved (${selectedBatchIds.size})`}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B] mb-1">
                Remedial Blueprint JSON (Optional)
              </label>
              <input
                type="text"
                value={remedialJson}
                onChange={(e) => setRemedialJson(e.target.value)}
                placeholder='e.g. {"targetKcTags":["reading.inference"],"maxDurationMin":10}'
                className="duo-input h-9 w-full px-3 text-xs font-mono"
              />
            </div>

            {exams.length === 0 ? (
              <p className="text-xs text-[#64748B] py-4 text-center">No exams found in Exam Bank.</p>
            ) : (
              <div className="overflow-x-auto border-2 border-[#E2E8F0] rounded-[14px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-4 py-2.5 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all exams"
                          checked={exams.length > 0 && exams.slice(0, 30).every((item) => selectedBatchIds.has(item.id))}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBatchIds(new Set(exams.slice(0, 30).map((x) => x.id)));
                            } else {
                              setSelectedBatchIds(new Set());
                            }
                          }}
                        />
                      </th>
                      <th className="px-4 py-2.5">Exam Title</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Visibility Scope</th>
                      <th className="px-4 py-2.5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {exams.slice(0, 30).map((ex) => (
                      <tr key={ex.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select ${ex.title}`}
                            checked={selectedBatchIds.has(ex.id)}
                            onChange={() => toggleBatchExam(ex.id)}
                          />
                        </td>
                        <td className="px-4 py-2.5 font-bold text-[#0F172A]">{ex.title}</td>
                        <td className="px-4 py-2.5">{ex.category}</td>
                        <td className="px-4 py-2.5 font-semibold">{ex.status}</td>
                        <td className="px-4 py-2.5">
                          <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#93C5FD] text-[#1D4ED8] font-bold text-[10px]">
                            {ex.visibilityScope || "PUBLIC"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Link
                            href={`/admin/exams/${ex.id}`}
                            className="text-[#2563EB] font-bold hover:underline"
                          >
                            Edit →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <AdminToast toast={toast} />
    </div>
  );
}

export default function AdminAiWorkbenchPage() {
  return (
    <Suspense fallback={<AdminLoadingState label="Loading AI Workbench..." />}>
      <AiWorkbenchContent />
    </Suspense>
  );
}
