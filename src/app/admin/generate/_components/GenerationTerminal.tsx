"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import type { LogEntry } from "../types";

interface GenerationTerminalProps {
  logs: LogEntry[];
  status: string;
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

  const activeLogs = logs.length > 0 ? logs : STANDBY_SYSTEM_LOGS;
  const isIdle = !runId || status === "idle";

  useEffect(() => {
    if (!autoScroll || isCollapsed) return;
    if (terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [activeLogs, autoScroll, isCollapsed]);

  const handleScroll = () => {
    if (!terminalBodyRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = terminalBodyRef.current;
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 40);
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
        return "text-sky-300 bg-sky-950 border-sky-800";
      case "tool":
        return "text-cyan-300 bg-cyan-950 border-cyan-800";
      case "gate":
        return "text-amber-300 bg-amber-950 border-amber-800";
      case "error":
        return "text-rose-300 bg-rose-950 border-rose-800";
      case "warn":
        return "text-orange-300 bg-orange-950 border-orange-800";
      case "info":
      default:
        return "text-slate-300 bg-slate-900 border-slate-700";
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
        return "bg-blue-500/20 text-blue-300 border-blue-500/40 animate-pulse";
      case "completed":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
      case "cancelled":
        return "bg-amber-500/20 text-amber-300 border-amber-500/40";
      case "failed":
        return "bg-rose-500/20 text-rose-300 border-rose-500/40";
      case "idle":
      default:
        return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-200 rounded-2xl overflow-hidden shadow-md font-mono text-xs">
      {/* Terminal Header Bar */}
      <div className="bg-slate-900 px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80 inline-block" />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-white font-bold text-xs tracking-tight flex items-center gap-1.5">
              <svg className="w-4 h-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Harness Agent Terminal Console
            </span>
            {runId ? (
              <span className="text-[11px] text-slate-300 font-normal bg-slate-800 px-2 py-0.5 rounded-md border border-slate-700">
                Run: {runId}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400 font-normal">(Standby Profile)</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${statusBadgeStyle()}`}>
            {statusLabel()}
          </span>

          <select
            value={filterLevel}
            onChange={(e) => setFilterLevel(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">All ({activeLogs.length})</option>
            <option value="AGENT">Agents</option>
            <option value="TOOL">Tools</option>
            <option value="GATE">Gates</option>
            <option value="ERROR">Errors</option>
          </select>

          <button
            type="button"
            onClick={() => setAutoScroll((prev) => !prev)}
            title={autoScroll ? "Auto-scroll enabled" : "Auto-scroll paused"}
            className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors cursor-pointer ${
              autoScroll
                ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                : "bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200"
            }`}
          >
            {autoScroll ? "Auto-Scroll: ON" : "Auto-Scroll: OFF"}
          </button>

          <button
            type="button"
            onClick={handleCopyLogs}
            disabled={filteredLogs.length === 0}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg text-[11px] border border-slate-700 transition-colors cursor-pointer"
          >
            {copied ? "Copied!" : "Copy Logs"}
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] border border-slate-700 cursor-pointer"
          >
            {isCollapsed ? "Expand" : "Collapse"}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div
          ref={terminalBodyRef}
          onScroll={handleScroll}
          className="p-4 overflow-y-auto max-h-80 min-h-[220px] space-y-2 bg-slate-950 text-slate-200 select-text"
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
                className="flex items-start gap-2.5 leading-relaxed hover:bg-slate-900/70 px-1.5 py-0.5 rounded transition-colors"
              >
                <span className="text-slate-500 select-none shrink-0 text-[11px] font-mono">{timeStr}</span>
                <span className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border shrink-0 ${levelBadge(log.level)}`}>
                  {log.level}
                </span>
                {log.source && <span className="text-blue-400 font-semibold shrink-0">@{log.source}</span>}
                <span
                  className={`break-words ${
                    log.level === "error"
                      ? "text-rose-300 font-semibold"
                      : log.level === "gate"
                      ? "text-amber-200 font-semibold"
                      : log.level === "agent"
                      ? "text-sky-200"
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

          <div className="flex items-center gap-2 text-slate-500 pt-2 border-t border-slate-900">
            <span className="text-emerald-400 font-bold select-none">admin@langfens-harness:~$</span>
            {status === "running" ? (
              <>
                <span className="text-blue-300 text-xs">running native agent specialist loop...</span>
                <span className="w-2 h-4 bg-blue-400 animate-pulse inline-block" />
              </>
            ) : isIdle ? (
              <>
                <span className="text-slate-400 text-xs">ready for generation job dispatch</span>
                <span className="w-2 h-4 bg-emerald-400 animate-pulse inline-block" />
              </>
            ) : (
              <>
                <span className="text-slate-400 text-xs">session settled</span>
                <span className="w-2 h-4 bg-slate-600 inline-block" />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
