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
        return "bg-blue-50 text-[#1D4ED8] border-blue-200";
      case "completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "cancelled":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "failed":
      default:
        return "bg-rose-50 text-rose-700 border-rose-200";
    }
  };

  const milestones = progress?.milestones || [];
  const tokens = progress?.tokens || run.stats?.tokens || { input: 0, output: 0, total: 0 };
  const currentMessage =
    run.error ||
    progress?.message ||
    (run.status === "completed"
      ? "Draft ready for inspection."
      : run.status === "interrupted"
      ? "This job was interrupted by a backend restart."
      : "Waiting for harness execution...");

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-500">Run ID:</span>
            <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-lg border border-slate-200">
              {run.id}
            </span>
            <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${statusColor()}`}>
              {run.status}
            </span>
          </div>
          <p className="text-sm text-slate-600 font-medium">
            Topic: <span className="text-slate-900 font-bold">&ldquo;{run.configuration.topic}&rdquo;</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-xs text-slate-500">Elapsed:</span>
            <span className="font-mono text-xs font-bold text-slate-900">{formatDuration(elapsedSeconds)}</span>
          </div>

          {run.status === "running" && (
            <button
              type="button"
              onClick={onCancel}
              disabled={isCancelling}
              className="px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isCancelling ? (
                <>
                  <div className="w-3 h-3 border-2 border-rose-300 border-t-rose-600 rounded-full animate-spin" />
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
              type="button"
              onClick={onViewResult}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Inspect Generated Exam</span>
            </button>
          )}
        </div>
      </div>

      {/* Active status banner */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
        <div className="flex items-center gap-3">
          {run.status === "running" ? (
            <div className="relative flex items-center justify-center">
              <span className="w-3 h-3 rounded-full bg-[#2563EB] animate-ping absolute" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] relative" />
            </div>
          ) : run.status === "completed" ? (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          ) : (
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          )}

          <div className="flex-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
              Live Harness Status
            </span>
            <p className="text-sm text-slate-900 font-semibold">{currentMessage}</p>
          </div>
        </div>
      </div>

      {run.error && (
        <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          <span className="font-bold block mb-0.5">Execution Error:</span>
          {run.error}
        </div>
      )}

      {/* Milestones */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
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
                className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                  isRunning
                    ? "bg-blue-50/70 border-blue-200 shadow-2xs"
                    : isCompleted
                    ? "bg-emerald-50/40 border-emerald-200 text-slate-800"
                    : isFailed
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="shrink-0">
                    {isCompleted ? (
                      <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    ) : isRunning ? (
                      <div className="w-5 h-5 rounded-full border-2 border-blue-200 border-t-[#2563EB] animate-spin" />
                    ) : isFailed ? (
                      <div className="w-5 h-5 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center text-[10px] font-bold">
                        •
                      </div>
                    )}
                  </div>
                  <span className={`text-xs font-medium truncate ${isRunning ? "text-[#1D4ED8] font-bold" : ""}`}>
                    {m.name}
                  </span>
                </div>

                <span
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${
                    isCompleted
                      ? "text-emerald-700 bg-emerald-100"
                      : isRunning
                      ? "text-[#1D4ED8] bg-blue-100 animate-pulse"
                      : isFailed
                      ? "text-rose-700 bg-rose-100"
                      : "text-slate-500 bg-slate-200/70"
                  }`}
                >
                  {m.status}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Telemetry footer */}
      <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="mr-1.5">Prompt Tokens:</span>
            <span className="font-mono font-semibold text-slate-800">{tokens.input?.toLocaleString() ?? 0}</span>
          </div>
          <div>
            <span className="mr-1.5">Output Tokens:</span>
            <span className="font-mono font-semibold text-slate-800">{tokens.output?.toLocaleString() ?? 0}</span>
          </div>
          <div>
            <span className="mr-1.5">Total Tokens:</span>
            <span className="font-mono font-bold text-[#1D4ED8]">{tokens.total?.toLocaleString() ?? 0}</span>
          </div>
        </div>

        <div className="text-[11px] font-medium text-slate-400">
          Domain: {run.domain === "grammar" ? "Grammar" : "Reading"} ({run.configuration.questionCount}Q) • Native Core Loop
        </div>
      </div>
    </div>
  );
}
