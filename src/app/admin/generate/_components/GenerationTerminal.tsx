"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import type { LogEntry } from "../types";

interface GenerationTerminalProps {
  logs: LogEntry[];
  status: string; // 'idle' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  runId?: string;
}

const STANDBY_SYSTEM_LOGS: LogEntry[] = [
  {
    timestamp: new Date().toISOString(),
    level: "info",
    source: "runtime",
    message: "Langfens Generation Harness v1.0.0 (Native Subagents & Core Loop)",
  },
  {
    timestamp: new Date().toISOString(),
    level: "info",
    source: "runtime",
    message: "Engine: Headless JSON-Lines RPC (:5050) • Isolation: Dedicated Per-Run Workspaces",
  },
  {
    timestamp: new Date().toISOString(),
    level: "agent",
    source: "exam-designer",
    message: "Waiting for the selected domain’s specialists.",
  },
  {
    timestamp: new Date().toISOString(),
    level: "tool",
    source: "validation",
    message: "The domain toolset will initialize with the job.",
  },
  {
    timestamp: new Date().toISOString(),
    level: "gate",
    source: "completion-gate",
    message: "Verification results will appear when the job completes.",
  },
  {
    timestamp: new Date().toISOString(),
    level: "info",
    source: "system",
    message: "Harness standby: enter an academic topic in the form above and click 'Start Generation Job'.",
  },
];

export function GenerationTerminal({ logs, status, runId }: GenerationTerminalProps) {
  const [autoScroll, setAutoScroll] = useState(true);
  const [filterLevel, setFilterLevel] = useState<string>("ALL");
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

  const terminalBodyRef = useRef<HTMLDivElement>(null);

  // If no run logs yet, display standby system logs so terminal is immediately informative
  const activeLogs = logs.length > 0 ? logs : STANDBY_SYSTEM_LOGS;
  const isIdle = !runId || status === "idle";

  // Auto-scroll to bottom on new logs if enabled
  useEffect(() => {
    if (!autoScroll || isCollapsed) return;
    if (terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [activeLogs, autoScroll, isCollapsed]);

  // Handle user scrolling manually
  const handleScroll = () => {
    if (!terminalBodyRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = terminalBodyRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 40;
    setAutoScroll(isAtBottom);
  };

  const filteredLogs = useMemo(() => {
    if (filterLevel === "ALL") return activeLogs;
    return activeLogs.filter((l) => l.level.toUpperCase() === filterLevel.toUpperCase());
  }, [activeLogs, filterLevel]);

  const handleCopyLogs = async () => {
    const text = filteredLogs
      .map(
        (l) =>
          `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.level.toUpperCase()}]${
            l.source ? ` @${l.source}` : ""
          }: ${l.message}`
      )
      .join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const levelBadge = (level: LogEntry["level"]) => {
    switch (level) {
      case "agent":
        return "text-purple-300 bg-purple-950/80 border-purple-800/80";
      case "tool":
        return "text-cyan-300 bg-cyan-950/80 border-cyan-800/80";
      case "gate":
        return "text-amber-300 bg-amber-950/80 border-amber-800/80";
      case "error":
        return "text-red-300 bg-red-950/80 border-red-800/80";
      case "warn":
        return "text-orange-300 bg-orange-950/80 border-orange-800/80";
      case "info":
      default:
        return "text-slate-400 bg-slate-900 border-slate-800";
    }
  };

  const statusLabel = () => {
    switch (status) {
      case "running":
        return "LIVE STREAM";
      case "completed":
        return "SETTLED • 0 ERRORS";
      case "cancelled":
        return "CANCELLED";
      case "failed":
        return "FAILED";
      case "queued":
        return "QUEUED";
      case "idle":
      default:
        return "READY • STANDBY";
    }
  };

  const statusBadgeStyle = () => {
    switch (status) {
      case "running":
        return "bg-indigo-950 text-indigo-400 border-indigo-700/60 animate-pulse";
      case "completed":
        return "bg-emerald-950 text-emerald-400 border-emerald-700/60";
      case "cancelled":
        return "bg-amber-950 text-amber-400 border-amber-700/60";
      case "failed":
        return "bg-red-950 text-red-400 border-red-700/60";
      case "idle":
      default:
        return "bg-emerald-950/50 text-emerald-400 border-emerald-800/40";
    }
  };

  return (
    <div className="bg-[#0b0f17] border border-slate-800 rounded-xl overflow-hidden shadow-2xl font-mono text-xs">
      {/* Terminal Header Bar */}
      <div className="bg-[#121824] px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-3">
          {/* Traffic light buttons */}
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-red-500/80 inline-block shadow-sm shadow-red-500/30" />
            <span className="w-3 h-3 rounded-full bg-yellow-500/80 inline-block shadow-sm shadow-yellow-500/30" />
            <span className="w-3 h-3 rounded-full bg-green-500/80 inline-block shadow-sm shadow-green-500/30" />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-white font-bold text-xs tracking-tight flex items-center gap-1.5">
              <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Harness Agent Terminal Console
            </span>
            {runId ? (
              <span className="text-[11px] text-slate-400 font-normal bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                Run: {runId}
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 font-normal">
                (Standby Profile)
              </span>
            )}
          </div>
        </div>

        {/* Terminal Controls */}
        <div className="flex items-center gap-2">
          {/* Status pill */}
          <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded border ${statusBadgeStyle()}`}>
            {statusLabel()}
          </span>

          {/* Filter dropdown */}
          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="bg-[#0b0f17] border border-slate-700/80 rounded px-2.5 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="ALL">All ({activeLogs.length})</option>
            <option value="AGENT">Agents</option>
            <option value="TOOL">Tools</option>
            <option value="GATE">Gates</option>
            <option value="ERROR">Errors</option>
          </select>

          {/* Autoscroll toggle */}
          <button
            type="button"
            onClick={() => setAutoScroll((prev) => !prev)}
            title={autoScroll ? "Auto-scroll enabled" : "Auto-scroll paused"}
            className={`px-2.5 py-1 rounded text-[11px] border transition-colors cursor-pointer ${
              autoScroll
                ? "bg-indigo-950/60 text-indigo-300 border-indigo-700/50"
                : "bg-slate-900 text-slate-500 border-slate-800 hover:text-slate-300"
            }`}
          >
            {autoScroll ? "Auto-Scroll: ON" : "Auto-Scroll: OFF"}
          </button>

          {/* Copy logs */}
          <button
            type="button"
            onClick={handleCopyLogs}
            disabled={filteredLogs.length === 0}
            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-300 rounded text-[11px] border border-slate-800 transition-colors cursor-pointer"
          >
            {copied ? "Copied!" : "Copy Logs"}
          </button>

          {/* Collapse/Expand button */}
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded text-[11px] border border-slate-800 cursor-pointer"
          >
            {isCollapsed ? "Expand" : "Collapse"}
          </button>
        </div>
      </div>

      {/* Terminal Output Window */}
      {!isCollapsed && (
        <div
          ref={terminalBodyRef}
          onScroll={handleScroll}
          className="p-4 overflow-y-auto max-h-80 min-h-[220px] space-y-2 bg-[#090d14] text-slate-300 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent select-text"
        >
          {filteredLogs.map((log, index) => {
            const timeStr = new Date(log.timestamp).toLocaleTimeString([], {
              hour12: false,
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            });

            return (
              <div
                key={index}
                className="flex items-start gap-2.5 leading-relaxed hover:bg-slate-900/60 px-1.5 py-0.5 rounded transition-colors"
              >
                {/* Timestamp */}
                <span className="text-slate-600 select-none shrink-0 text-[11px] font-mono">
                  {timeStr}
                </span>

                {/* Level Pill */}
                <span
                  className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border shrink-0 ${levelBadge(
                    log.level
                  )}`}
                >
                  {log.level}
                </span>

                {/* Source tag if present */}
                {log.source && (
                  <span className="text-indigo-400 font-semibold shrink-0">
                    @{log.source}
                  </span>
                )}

                {/* Log Message */}
                <span
                  className={`break-words ${
                    log.level === "error"
                      ? "text-red-300 font-semibold"
                      : log.level === "gate"
                      ? "text-amber-200 font-semibold"
                      : log.level === "agent"
                      ? "text-purple-200"
                      : log.level === "tool"
                      ? "text-cyan-200"
                      : "text-slate-300"
                  }`}
                >
                  {log.message}
                </span>
              </div>
            );
          })}

          {/* Interactive prompt line */}
          <div className="flex items-center gap-2 text-slate-500 pt-2 border-t border-slate-900/80">
            <span className="text-emerald-400 font-bold select-none">admin@langfens-harness:~$</span>
            {status === "running" ? (
              <>
                <span className="text-indigo-300 text-xs">running native agent specialist loop...</span>
                <span className="w-2 h-4 bg-indigo-400 animate-pulse inline-block" />
              </>
            ) : isIdle ? (
              <>
                <span className="text-slate-500 text-xs">ready for generation job dispatch</span>
                <span className="w-2 h-4 bg-emerald-400 animate-pulse inline-block" />
              </>
            ) : (
              <>
                <span className="text-slate-500 text-xs">session settled</span>
                <span className="w-2 h-4 bg-slate-600 inline-block" />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
