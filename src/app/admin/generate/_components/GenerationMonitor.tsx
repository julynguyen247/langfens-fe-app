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
        return "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]";
      case "completed":
        return "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]";
      case "cancelled":
        return "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]";
      case "failed":
      default:
        return "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]";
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
    <div className="duo-card p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-[#E2E8F0]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#64748B]">Run ID:</span>
            <span className="text-xs font-bold text-[#0F172A] bg-[#F1F5F9] px-2.5 py-0.5 rounded-full border-2 border-[#E2E8F0]">
              {run.id}
            </span>
            <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border-2 ${statusColor()}`}>
              {run.status}
            </span>
          </div>
          <p className="text-sm text-[#334155] font-medium">
            Topic: <span className="text-[#0F172A] font-bold">&ldquo;{run.configuration.topic}&rdquo;</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="h-9 flex items-center gap-2 bg-[#F8FAFC] border-2 border-[#E2E8F0] px-3.5 rounded-[12px]">
            <svg className="w-4 h-4 text-[#64748B]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-xs text-[#64748B]">Elapsed:</span>
            <span className="text-xs font-bold text-[#0F172A] tabular-nums">{formatDuration(elapsedSeconds)}</span>
          </div>

          {run.status === "running" && (
            <button
              type="button"
              onClick={onCancel}
              disabled={isCancelling}
              className="h-9 px-3.5 bg-[#FFF1F2] hover:bg-[#FFE4E6] text-[#B91C1C] border-2 border-[#FDA4AF] shadow-[0_3px_0_#FECDD3] active:translate-y-[2px] active:shadow-[0_1px_0_#FECDD3] rounded-[14px] text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 disabled:translate-y-0 disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:shadow-none disabled:opacity-100 cursor-pointer disabled:cursor-not-allowed"
            >
              {isCancelling ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  <span>Cancelling...</span>
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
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
              className="duo-btn-primary h-9 px-4 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>Inspect Generated Exam</span>
            </button>
          )}
        </div>
      </div>

      {/* Active status banner */}
      <div className="duo-card-sm bg-[#F8FAFC] p-4">
        <div className="flex items-center gap-3">
          {run.status === "running" ? (
            <div className="relative flex items-center justify-center">
              <span className="w-3 h-3 rounded-full bg-[#2563EB] animate-ping absolute" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] relative" />
            </div>
          ) : run.status === "completed" ? (
            <span className="w-2.5 h-2.5 rounded-full bg-[#58CC02]" />
          ) : (
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF4B4B]" />
          )}

          <div className="flex-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] block mb-0.5">
              Live Harness Status
            </span>
            <p className="text-sm text-[#0F172A] font-bold">{currentMessage}</p>
          </div>
        </div>
      </div>

      {run.error && (
        <div role="alert" className="p-3.5 bg-[#FFF1F2] border-2 border-[#FDA4AF] rounded-[14px] text-xs font-semibold text-[#B91C1C]">
          <span className="font-bold block mb-0.5">Execution Error:</span>
          {run.error}
        </div>
      )}

      {/* Milestones */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-3">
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
                className={`flex items-center justify-between p-3 rounded-[14px] border-2 transition-colors ${
                  isRunning
                    ? "bg-[#EFF6FF] border-[#93C5FD]"
                    : isCompleted
                    ? "bg-[#F0FDF4] border-[#86EFAC] text-[#0F172A]"
                    : isFailed
                    ? "bg-[#FFF1F2] border-[#FDA4AF] text-[#B91C1C]"
                    : "bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="shrink-0">
                    {isCompleted ? (
                      <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    ) : isRunning ? (
                      <div className="w-5 h-5 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
                    ) : isFailed ? (
                      <div className="w-5 h-5 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full bg-slate-200 text-[#64748B] flex items-center justify-center text-[10px] font-bold">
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
                      ? "text-[#1D4ED8] bg-[#DBEAFE] animate-pulse"
                      : isFailed
                      ? "text-rose-700 bg-rose-100"
                      : "text-[#64748B] bg-slate-200/70"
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
      <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4 text-xs text-[#64748B]">
        <div className="flex flex-wrap items-center gap-4 tabular-nums">
          <div>
            <span className="mr-1.5">Prompt Tokens:</span>
            <span className="font-semibold text-[#0F172A]">{tokens.input?.toLocaleString("en-US") ?? 0}</span>
          </div>
          <div>
            <span className="mr-1.5">Output Tokens:</span>
            <span className="font-semibold text-[#0F172A]">{tokens.output?.toLocaleString("en-US") ?? 0}</span>
          </div>
          <div>
            <span className="mr-1.5">Total Tokens:</span>
            <span className="font-bold text-[#1D4ED8]">{tokens.total?.toLocaleString("en-US") ?? 0}</span>
          </div>
        </div>

        <div className="text-xs font-medium text-[#64748B] tabular-nums">
          Domain: {run.domain === "grammar" ? "Grammar" : "Reading"} ({run.configuration.questionCount}Q) • Native Core Loop
        </div>
      </div>
    </div>
  );
}
