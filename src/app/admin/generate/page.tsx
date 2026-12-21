"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  cancelGenerationRun,
  getGenerationConfig,
  getGenerationEvidence,
  getGenerationResult,
  getGenerationRun,
  listGenerationRuns,
  startGenerationRun,
  subscribeGenerationProgress,
} from "./generationApi";
import type {
  GenerationConfig,
  GenerationEvidence,
  GenerationProgress,
  GenerationRequest,
  GenerationResult,
  GenerationRun,
} from "./types";
import { GenerationForm } from "./_components/GenerationForm";
import { GenerationMonitor } from "./_components/GenerationMonitor";
import { GenerationTerminal } from "./_components/GenerationTerminal";
import { GenerationResultPreview } from "./_components/GenerationResultPreview";
import { GenerationEvidencePanel } from "./_components/GenerationEvidencePanel";

function AdminGenerateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const runIdParam = searchParams.get("runId");

  const [config, setConfig] = useState<GenerationConfig | null>(null);
  const [evidence, setEvidence] = useState<GenerationEvidence | null>(null);
  const [evidenceUnavailable, setEvidenceUnavailable] = useState(false);
  const canStart = config?.mode === "native" || config?.mode === "mock";

  const [recentRuns, setRecentRuns] = useState<GenerationRun[]>([]);
  const [currentRun, setCurrentRun] = useState<GenerationRun | null>(null);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);

  const [isStarting, setIsStarting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void getGenerationConfig()
      .then((cfg) => {
        if (mounted) setConfig(cfg);
      })
      .catch(() => {
        if (mounted) setPageError("Unable to reach the exam generation service. Please try again.");
      });
    void getGenerationEvidence()
      .then((value) => {
        if (mounted) setEvidence(value);
      })
      .catch(() => {
        if (mounted) setEvidenceUnavailable(true);
      });
    void listGenerationRuns()
      .then((runs) => {
        if (mounted) setRecentRuns(runs);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const loadRun = useCallback(async (id: string) => {
    setPageError(null);
    try {
      const run = await getGenerationRun(id);
      setCurrentRun(run);

      if (run.status === "completed") {
        try {
          const res = await getGenerationResult(id);
          setResult(res);
        } catch {
          setResult(null);
        }
      } else {
        setResult(null);
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setPageError(`Unable to load run: ${err.message}`);
      }
    }
  }, []);

  useEffect(() => {
    if (runIdParam && runIdParam !== currentRun?.id) {
      void loadRun(runIdParam);
    }
  }, [runIdParam, currentRun?.id, loadRun]);

  useEffect(() => {
    if (!currentRun || (currentRun.status !== "running" && currentRun.status !== "queued")) {
      return;
    }

    const runId = currentRun.id;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const run = await getGenerationRun(runId);
        if (stopped) return;
        if (run.status !== "running" && run.status !== "queued") {
          setCurrentRun(run);
          if (run.status === "completed") {
            void getGenerationResult(runId).then(setResult).catch(() => setPageError("The result is unavailable."));
          }
          return;
        }
      } catch {
        if (!stopped) setPageError("The progress stream is unavailable. Retrying the job status.");
      }
      if (!stopped) timer = setTimeout(() => void poll(), 2500);
    };
    const unsubscribe = subscribeGenerationProgress(
      runId,
      (prog) => {
        setProgress(prog);

        if (prog.status !== currentRun.status) {
          setCurrentRun((prev) => (prev ? { ...prev, status: prog.status } : null));

          if (prog.status === "completed") {
            void getGenerationResult(runId)
              .then(setResult)
              .catch(() => setPageError("The job finished but its artifact is unavailable."));
            void listGenerationRuns().then(setRecentRuns).catch(() => {});
          }
        }
      },
      () => {
        if (!stopped) void poll();
      }
    );

    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [currentRun?.id, currentRun?.status]);

  const handleStartRun = async (req: GenerationRequest) => {
    setIsStarting(true);
    setPageError(null);
    setResult(null);
    setProgress(null);

    try {
      const newRun = await startGenerationRun(req);
      setCurrentRun(newRun);
      setRecentRuns((prev) => [newRun, ...prev.filter((r) => r.id !== newRun.id)]);
      router.push(`/admin/generate?runId=${encodeURIComponent(newRun.id)}`);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setPageError(err.message);
      } else {
        setPageError("Failed to initiate generation run");
      }
      throw err;
    } finally {
      setIsStarting(false);
    }
  };

  const handleCancelRun = async () => {
    if (!currentRun) return;
    setIsCancelling(true);
    try {
      await cancelGenerationRun(currentRun.id);
      const updated = await getGenerationRun(currentRun.id);
      setCurrentRun(updated);
      void listGenerationRuns().then(setRecentRuns).catch(() => {});
    } catch (err: unknown) {
      if (err instanceof Error) {
        setPageError(`Cancel failed: ${err.message}`);
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const handleSelectRun = (id: string) => {
    router.push(`/admin/generate?runId=${encodeURIComponent(id)}`);
  };

  return (
    <div className="text-[#0F172A] p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b-2 border-[#E2E8F0]">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
            <span>Admin</span>
            <span>•</span>
            <span>Content Authoring</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-tight">
            AI Exam Generation
          </h1>
          <p className="text-sm font-normal text-[#64748B] mt-1">
            Generate IELTS Reading and Grammar exercises, inspect verification gates, and approve drafts for the exam bank.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/ai-workbench"
            className="duo-btn-secondary h-10 px-4 inline-flex items-center justify-center text-xs"
          >
            Open AI Workbench (8 Gates &amp; Patch)
          </Link>
          {recentRuns.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="previous-runs-select" className="text-xs font-bold text-[#64748B] shrink-0">
                Previous Runs:
              </label>
              <div className="relative">
                <select
                  id="previous-runs-select"
                  value={currentRun?.id || ""}
                  onChange={(e) => handleSelectRun(e.target.value)}
                  className="duo-input h-10 appearance-none pl-3.5 pr-9 text-sm font-medium text-[#0F172A] max-w-xs truncate cursor-pointer"
                >
                  <option value="" disabled>
                    Select a run to inspect...
                  </option>
                  {recentRuns.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.configuration?.topic || r.id} ({r.status})
                    </option>
                  ))}
                </select>
                <svg
                  className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>
          )}
        </div>
      </div>

      {pageError && (
        <div role="alert" className="p-4 bg-[#FFF1F2] border-2 border-[#FDA4AF] rounded-[16px] shadow-[0_3px_0_#FECDD3] text-sm text-[#B91C1C] flex items-center justify-between gap-3">
          <span className="font-bold">{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="space-y-6">
        {config?.mode === "evidence" && (
          <p className="rounded-[16px] border-2 border-[#93C5FD] bg-[#EFF6FF] shadow-[0_3px_0_#BFDBFE] px-4 py-3 text-sm font-bold text-[#1D4ED8]">
            Evidence-only mode. The operator has not enabled new provider calls.
          </p>
        )}
        {config?.mode === "mock" && (
          <p className="rounded-[16px] border-2 border-[#FCD34D] bg-[#FFFBEB] shadow-[0_3px_0_#FDE68A] px-4 py-3 text-sm font-bold text-[#B45309]">
            Offline test fixtures: starting a job here does not generate new content.
          </p>
        )}

        {config && canStart && (
          <GenerationForm
            config={config}
            onSubmit={handleStartRun}
            isLoading={isStarting}
            disabled={currentRun?.status === "running"}
          />
        )}

        {evidence && <GenerationEvidencePanel evidence={evidence} />}
        {evidenceUnavailable && (
          <div className="duo-card-sm px-4 py-3 text-sm font-medium text-[#64748B]">
            Historical artifacts are unavailable or did not pass receipt verification.
          </div>
        )}

        {currentRun && (
          <GenerationMonitor
            run={currentRun}
            progress={progress}
            onCancel={handleCancelRun}
            isCancelling={isCancelling}
            onViewResult={() => {
              const el = document.getElementById("result-preview-section");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        )}

        {(canStart || currentRun) && (
          <div id="harness-terminal-section" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Live Agent Execution Console
              </span>
              <span className="text-xs text-[#64748B]">
                Streams native agent transitions, tool invocations &amp; verification checks
              </span>
            </div>
            <GenerationTerminal
              logs={progress?.logs || currentRun?.logs || []}
              status={currentRun?.status || "idle"}
              runId={currentRun?.id}
            />
          </div>
        )}

        {result && currentRun?.id === result.runId && (
          <div id="result-preview-section">
            <GenerationResultPreview key={result.runId} result={result} domain={currentRun.domain} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminGeneratePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-24 text-[#64748B]">
          <div className="w-8 h-8 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin mr-3" />
          <span className="text-sm font-medium">Loading AI Exam Generation...</span>
        </div>
      }
    >
      <AdminGenerateContent />
    </Suspense>
  );
}
