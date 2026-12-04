"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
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
        if (mounted) setPageError("Cannot reach the Generation backend through the Gateway.");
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
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 p-6 lg:p-10 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
            <span>Admin</span>
            <span>•</span>
            <span>Content Authoring</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
            AI Exam Generation
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate IELTS Reading and Grammar exercises, inspect verification gates, and approve drafts for the exam bank.
          </p>
        </div>

        {recentRuns.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="previous-runs-select" className="text-xs font-semibold text-slate-500 shrink-0">
              Previous Runs:
            </label>
            <select
              id="previous-runs-select"
              value={currentRun?.id || ""}
              onChange={(e) => handleSelectRun(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#2563EB] max-w-xs truncate shadow-2xs"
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
          </div>
        )}
      </div>

      {pageError && (
        <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-sm text-rose-800 flex items-center justify-between gap-3">
          <span className="font-medium">{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="text-rose-600 hover:text-rose-800 text-xs font-bold px-2.5 py-1 rounded-lg hover:bg-rose-100 transition cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="space-y-6">
        {config?.mode === "evidence" && (
          <p className="rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm font-medium text-[#1E40AF]">
            Evidence-only mode. The operator has not enabled new provider calls.
          </p>
        )}
        {config?.mode === "mock" && (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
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
          <p className="text-sm text-slate-500">
            Historical artifacts are unavailable or did not pass receipt verification.
          </p>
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
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Live Agent Execution Console
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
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
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-slate-500">
          <div className="w-8 h-8 border-3 border-blue-200 border-t-[#2563EB] rounded-full animate-spin mr-3" />
          <span className="text-sm font-medium">Loading AI Exam Generation...</span>
        </div>
      }
    >
      <AdminGenerateContent />
    </Suspense>
  );
}
