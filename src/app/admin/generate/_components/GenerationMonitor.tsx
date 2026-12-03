"use client";

import React, { useEffect, useState } from "react";
import type { GenerationProgress, GenerationRun } from "../types";

interface GenerationMonitorProps {
  run: GenerationRun;
  progress: GenerationProgress | null;
  onCancel: () => Promise<void>;
  onViewResult?: () => void;
  isCancelling?: boolean;
}

export function GenerationMonitor({
  run,
  progress,
  onCancel,
  onViewResult,
  isCancelling = false,
}: GenerationMonitorProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  // Live timer ticker while running
  useEffect(() => {
    if (run.status !== "running" && run.status !== "queued") {
      if (run.stats?.durationMs) {
        setElapsedSeconds(Math.round(run.stats.durationMs / 1000));
      }
      return;
    }

    const start = run.startedAt ? new Date(run.startedAt).getTime() : Date.now();
    const interval = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    }, 1000);

    return () => clearInterval(interval);
  }, [run.status, run.startedAt, run.stats?.durationMs]);

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const statusColor = () => {
    switch (run.status) {
      case "running":
      case "queued":
        return "bg-indigo-500/20 text-indigo-300 border-indigo-500/40";
      case "completed":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
      case "cancelled":
        return "bg-amber-500/20 text-amber-300 border-amber-500/40";
      case "failed":
      default:
        return "bg-red-500/20 text-red-300 border-red-500/40";
    }
  };

  const milestones = progress?.milestones || [];
  const tokens = progress?.tokens || run.stats?.tokens || { input: 0, output: 0, total: 0 };
  const currentMessage = run.error || progress?.message || (
    run.status === "completed" ? "Draft ready for inspection." :
      run.status === "interrupted" ? "This job was interrupted by a backend restart." : "Waiting for harness execution..."
  );

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl shadow-slate-950/40 space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-slate-400">Run ID:</span>
              <span className="font-mono text-xs font-semibold text-slate-200 bg-slate-800 px-2 py-0.5 rounded border border-slate-700/60">
                {run.id}
              </span>
              <span className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${statusColor()}`}>
                {run.status}
              </span>
            </div>
            <span className="text-sm text-slate-300 font-medium mt-1">
              Topic: <span className="text-white">"{run.configuration.topic}"</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-slate-950/80 border border-slate-800 px-3 py-1.5 rounded-lg">
            <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-xs text-slate-400">Elapsed:</span>
            <span className="font-mono text-xs font-bold text-slate-200">{formatDuration(elapsedSeconds)}</span>
          </div>

          {/* Action buttons */}
          {run.status === "running" && (
            <button
              onClick={onCancel}
              disabled={isCancelling}
              className="px-3.5 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/40 hover:border-red-500 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isCancelling ? (
                <>
                  <div className="w-3 h-3 border-2 border-red-300/30 border-t-red-300 rounded-full animate-spin" />
                  <span>Cancelling...</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <span>Cancel Run</span>
                </>
              )}
            </button>
          )}

          {run.status === "completed" && onViewResult && (
            <button
              onClick={onViewResult}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Inspect Generated Exam</span>
            </button>
          )}
        </div>
      </div>

      {/* Active status pulse & message */}
      <div className="bg-slate-950/70 border border-slate-800/80 rounded-lg p-4">
        <div className="flex items-center gap-3">
          {run.status === "running" ? (
            <div className="relative flex items-center justify-center">
              <span className="w-3 h-3 rounded-full bg-indigo-500 animate-ping absolute" />
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 relative" />
            </div>
          ) : run.status === "completed" ? (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          ) : (
            <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
          )}

          <div className="flex-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-0.5">
              Live Harness Status
            </span>
            <p className="text-sm text-slate-100 font-medium">{currentMessage}</p>
          </div>
        </div>
      </div>

      {/* Error alert if failed */}
      {run.error && (
        <div className="p-3 bg-red-950/50 border border-red-500/50 rounded-lg text-xs text-red-300">
          <span className="font-semibold block mb-0.5">Execution Error:</span>
          {run.error}
        </div>
      )}

      {/* Milestone Progress Checklist */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
          Specialist Workflow Milestones
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {milestones.map((m) => {
            const isCompleted = m.status === "completed";
            const isRunning = m.status === "running";
            const isFailed = m.status === "failed";

            return (
              <div
                key={m.id}
                className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                  isRunning
                    ? "bg-indigo-950/40 border-indigo-500/50 shadow-sm shadow-indigo-500/10"
                    : isCompleted
                    ? "bg-slate-950/50 border-emerald-500/30 text-slate-300"
                    : isFailed
                    ? "bg-red-950/30 border-red-500/40 text-red-300"
                    : "bg-slate-950/30 border-slate-800 text-slate-500"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="shrink-0">
                    {isCompleted ? (
                      <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    ) : isRunning ? (
                      <div className="w-5 h-5 rounded-full border-2 border-indigo-400/30 border-t-indigo-400 animate-spin" />
                    ) : isFailed ? (
                      <div className="w-5 h-5 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-slate-800 text-slate-600 flex items-center justify-center text-[10px] font-bold">
                        •
                      </div>
                    )}
                  </div>
                  <span className={`text-xs font-medium truncate ${isRunning ? "text-indigo-200 font-semibold" : ""}`}>
                    {m.name}
                  </span>
                </div>

                <span
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded ${
                    isCompleted
                      ? "text-emerald-400 bg-emerald-950/50"
                      : isRunning
                      ? "text-indigo-300 bg-indigo-900/60 animate-pulse"
                      : isFailed
                      ? "text-red-400 bg-red-950/50"
                      : "text-slate-600 bg-slate-900"
                  }`}
                >
                  {m.status}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Telemetry & token counters */}
      <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-slate-500 mr-1.5">Prompt Tokens:</span>
            <span className="font-mono text-slate-200">{tokens.input?.toLocaleString() ?? 0}</span>
          </div>
          <div>
            <span className="text-slate-500 mr-1.5">Output Tokens:</span>
            <span className="font-mono text-slate-200">{tokens.output?.toLocaleString() ?? 0}</span>
          </div>
          <div>
            <span className="text-slate-500 mr-1.5">Total Tokens:</span>
            <span className="font-mono font-semibold text-indigo-300">{tokens.total?.toLocaleString() ?? 0}</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-500">
          Domain: {run.domain === "grammar" ? "Grammar" : "Reading"} ({run.configuration.questionCount}Q) • Native Core Loop
        </div>
      </div>
    </div>
  );
}
