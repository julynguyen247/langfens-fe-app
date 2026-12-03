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

  // Load config & recent runs on mount
  useEffect(() => {
    let mounted = true;
    void getGenerationConfig().then((cfg) => {
      if (mounted) setConfig(cfg);
    }).catch(() => {
      if (mounted) setPageError("Cannot reach the Generation backend through the Gateway.");
    });
    void getGenerationEvidence().then(value => {
      if (mounted) setEvidence(value);
    }).catch(() => {
      if (mounted) setEvidenceUnavailable(true);
    });
    void listGenerationRuns().then((runs) => {
      if (mounted) setRecentRuns(runs);
    }).catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Load specific run (e.g. from URL query ?runId=...)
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

  // Handle URL param changes (reconnection & reload support)
  useEffect(() => {
    if (runIdParam && runIdParam !== currentRun?.id) {
      void loadRun(runIdParam);
    }
  }, [runIdParam, currentRun?.id, loadRun]);

  // Handle SSE streaming when current run is active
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

        // Update run status if progressed to terminal
        if (prog.status !== currentRun.status) {
          setCurrentRun((prev) => (prev ? { ...prev, status: prog.status } : null));

          if (prog.status === "completed") {
            void getGenerationResult(runId).then(setResult).catch(() => setPageError("The job finished but its artifact is unavailable."));
            void listGenerationRuns().then(setRecentRuns).catch(() => {});
          }
        }
      },
      () => { if (!stopped) void poll(); }
    );

    return () => {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [currentRun?.id, currentRun?.status]);

  // Start new generation run
  const handleStartRun = async (req: GenerationRequest) => {
    setIsStarting(true);
    setPageError(null);
    setResult(null);
    setProgress(null);

    try {
      const newRun = await startGenerationRun(req);
      setCurrentRun(newRun);
      setRecentRuns((prev) => [newRun, ...prev.filter((r) => r.id !== newRun.id)]);

      // Update URL without full page reload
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

  // Cancel running job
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
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 lg:p-10 space-y-8 max-w-7xl mx-auto">
      {/* Page Title & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-1">
            <span>Admin</span>
            <span>•</span>
            <span>Content Authoring</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight">
            AI Exam Generation
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Generate IELTS Reading and Grammar exercises and review drafts for the exam bank.
          </p>
        </div>

        {/* Recent runs dropdown switcher */}
        {recentRuns.length > 0 && (
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400 shrink-0">Previous Runs:</label>
            <select
              value={currentRun?.id || ""}
              onChange={(e) => handleSelectRun(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 max-w-xs truncate"
            >
              <option value="" disabled>Select a run to inspect...</option>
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
        <div className="p-4 bg-red-950/60 border border-red-500/50 rounded-xl text-sm text-red-200 flex items-center justify-between">
          <span>{pageError}</span>
          <button
            onClick={() => setPageError(null)}
            className="text-red-400 hover:text-red-200 text-xs font-bold px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Grid: Form and Live Monitor */}
      <div className="space-y-8">
        {config?.mode === "evidence" && (
          <p className="rounded-lg border border-indigo-900 bg-indigo-950/60 p-3 text-sm">Evidence-only mode. The operator has not enabled new provider calls.</p>
        )}
        {config?.mode === "mock" && (
          <p className="rounded-lg border border-amber-900 bg-amber-950/60 p-3 text-sm">Offline test fixtures: starting a job here does not generate new content.</p>
        )}
        {config && canStart && <GenerationForm config={config} onSubmit={handleStartRun}
          isLoading={isStarting} disabled={currentRun?.status === "running"} />}
        {evidence && <GenerationEvidencePanel evidence={evidence} />}
        {evidenceUnavailable && <p className="text-sm text-slate-400">Historical artifacts are unavailable or did not pass receipt verification.</p>}

        {/* Area B: Live Monitor (Visible once a run exists) */}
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

        {/* Dedicated Live Harness Terminal (ALWAYS VISIBLE) */}
        {(canStart || currentRun) && <div id="harness-terminal-section" className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Live Agent Execution Console
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              Streams native agent transitions, tool invocations & verification checks
            </span>
          </div>
          <GenerationTerminal
            logs={progress?.logs || currentRun?.logs || []}
            status={currentRun?.status || "idle"}
            runId={currentRun?.id}
          />
        </div>}

        {/* Area C: Result Preview (Rendered when completed and result is loaded) */}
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
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
          <div className="w-8 h-8 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin mr-3" />
          <span>Loading AI Exam Generation...</span>
        </div>
      }
    >
      <AdminGenerateContent />
    </Suspense>
  );
}
