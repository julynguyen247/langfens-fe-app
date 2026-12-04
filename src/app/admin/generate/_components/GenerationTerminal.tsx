"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import type { LogEntry } from "../types";

interface GenerationTerminalProps {
  logs: LogEntry[];
  status: string;
  runId?: string;
}

export function GenerationTerminal({ logs, status, runId }: GenerationTerminalProps) {
  const [autoScroll, setAutoScroll] = useState(true);
  const [filterLevel, setFilterLevel] = useState<string>("ALL");
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

  const terminalBodyRef = useRef<HTMLDivElement>(null);

  const isIdle = !runId || status === "idle";
  const errorCount = useMemo(
    () => logs.filter((l) => l.level === "error").length,
    [logs]
  );

  useEffect(() => {
    if (!autoScroll || isCollapsed) return;
    if (terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [logs, autoScroll, isCollapsed]);

  const handleScroll = () => {
    if (!terminalBodyRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = terminalBodyRef.current;
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 40);
  };

  const filteredLogs = useMemo(() => {
    if (filterLevel === "ALL") return logs;
    return logs.filter((l) => l.level.toUpperCase() === filterLevel.toUpperCase());
  }, [logs, filterLevel]);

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
        return "text-[#1D4ED8] bg-[#EFF6FF] border-[#93C5FD]";
      case "tool":
        return "text-[#0F766E] bg-[#F0FDFA] border-[#5EEAD4]";
      case "gate":
        return "text-[#B45309] bg-[#FFFBEB] border-[#FCD34D]";
      case "error":
        return "text-[#B91C1C] bg-[#FFF1F2] border-[#FDA4AF]";
      case "warn":
        return "text-[#C2410C] bg-[#FFF7ED] border-[#FDBA74]";
      case "info":
      default:
        return "text-[#475569] bg-[#F1F5F9] border-[#CBD5E1]";
    }
  };

  const statusLabel = () => {
    switch (status) {
      case "running":
        return "LIVE STREAM";
      case "completed":
        return `SETTLED • ${errorCount} ${errorCount === 1 ? "ERROR" : "ERRORS"}`;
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
        return "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD] animate-pulse";
      case "completed":
        return "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]";
      case "cancelled":
        return "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]";
      case "failed":
        return "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]";
      case "idle":
      default:
        return "bg-[#F0FDF4] text-[#15803D] border-[#86EFAC]";
    }
  };

  return (
    <div className="duo-card overflow-hidden text-xs">
      {/* Terminal Header Bar */}
      <div className="bg-[#F8FAFC] px-4 py-3 border-b-2 border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF4B4B] inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFC800] inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#58CC02] inline-block" />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[#0F172A] font-bold text-xs tracking-tight flex items-center gap-1.5">
              <svg className="w-4 h-4 text-[#2563EB]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Harness Agent Terminal Console
            </span>
            {runId ? (
              <span className="text-[11px] text-[#334155] font-semibold bg-white px-2 py-0.5 rounded-full border-2 border-[#E2E8F0]">
                Run: {runId}
              </span>
            ) : (
              <span className="text-[11px] text-[#64748B] font-medium">(Standby Profile)</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border-2 ${statusBadgeStyle()}`}>
            {statusLabel()}
          </span>

          <div className="relative">
            <select
              value={filterLevel}
              onChange={(e) => setFilterLevel(e.target.value)}
              className="duo-input h-8 appearance-none bg-white pl-2.5 pr-7 text-[11px] font-bold text-[#334155] cursor-pointer"
            >
              <option value="ALL">All ({logs.length})</option>
              <option value="AGENT">Agents</option>
              <option value="TOOL">Tools</option>
              <option value="GATE">Gates</option>
              <option value="ERROR">Errors</option>
            </select>
            <svg
              className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#64748B]"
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

          <button
            type="button"
            onClick={() => setAutoScroll((prev) => !prev)}
            title={autoScroll ? "Auto-scroll enabled" : "Auto-scroll paused"}
            className={`h-8 px-2.5 inline-flex items-center justify-center rounded-[10px] text-[11px] font-bold border-2 transition-all cursor-pointer ${
              autoScroll
                ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]"
                : "bg-white text-[#334155] border-[#CBD5E1] hover:border-[#7DD3FC]"
            }`}
          >
            {autoScroll ? "Auto-Scroll: ON" : "Auto-Scroll: OFF"}
          </button>

          <button
            type="button"
            onClick={handleCopyLogs}
            disabled={filteredLogs.length === 0}
            className="duo-btn-secondary h-8 px-2.5 inline-flex items-center justify-center text-[11px] cursor-pointer disabled:cursor-not-allowed"
          >
            {copied ? "Copied!" : "Copy Logs"}
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="duo-btn-secondary h-8 px-2.5 inline-flex items-center justify-center text-[11px] cursor-pointer"
          >
            {isCollapsed ? "Expand" : "Collapse"}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <div
          ref={terminalBodyRef}
          onScroll={handleScroll}
          className="p-4 overflow-y-auto max-h-80 min-h-[220px] space-y-2 bg-white text-[#1E293B] font-mono select-text"
        >
          {filteredLogs.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] font-sans">
              {logs.length === 0
                ? "Harness on standby. Enter an academic topic above and start a generation job to stream live execution logs."
                : "No log entries match the selected filter."}
            </div>
          ) : (
            filteredLogs.map((log, index) => {
              const timeStr = new Date(log.timestamp).toLocaleTimeString([], {
                hour12: false,
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              });

              return (
                <div
                  key={index}
                  className="flex items-start gap-2.5 leading-relaxed hover:bg-[#F8FAFC] px-2 py-1 rounded-[8px] transition-colors"
                >
                  <span className="text-[#64748B] select-none shrink-0 text-[11px] font-mono tabular-nums">{timeStr}</span>
                  <span className={`text-[9px] uppercase font-bold px-2 py-0.5 rounded-full border shrink-0 ${levelBadge(log.level)}`}>
                    {log.level}
                  </span>
                  {log.source && <span className="text-[#1D4ED8] font-bold shrink-0">@{log.source}</span>}
                  <span
                    className={`break-words ${
                      log.level === "error"
                        ? "text-[#B91C1C] font-bold"
                        : log.level === "gate"
                        ? "text-[#B45309] font-semibold"
                        : log.level === "agent"
                        ? "text-[#1D4ED8]"
                        : log.level === "tool"
                        ? "text-[#0F766E]"
                        : "text-[#334155]"
                    }`}
                  >
                    {log.message}
                  </span>
                </div>
              );
            })
          )}

          <div className="flex items-center gap-2 text-[#64748B] pt-2 border-t-2 border-[#F1F5F9]">
            <span className="text-[#15803D] font-bold select-none">admin@langfens-harness:~$</span>
            {status === "running" ? (
              <>
                <span className="text-[#1D4ED8] text-xs font-semibold">running native agent specialist loop...</span>
                <span className="w-2 h-4 bg-[#2563EB] animate-pulse inline-block rounded-xs" />
              </>
            ) : isIdle ? (
              <>
                <span className="text-[#64748B] text-xs">ready for generation job dispatch</span>
                <span className="w-2 h-4 bg-[#58CC02] animate-pulse inline-block rounded-xs" />
              </>
            ) : (
              <>
                <span className="text-[#64748B] text-xs">session settled</span>
                <span className="w-2 h-4 bg-[#94A3B8] inline-block rounded-xs" />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
