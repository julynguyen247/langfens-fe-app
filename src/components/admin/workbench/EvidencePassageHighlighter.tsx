"use client";

import React, { useMemo, useState } from "react";
import { verifyUtf16Spans, VerifiedEvidenceSpan } from "@/app/admin/_lib/psychometricEval";

export interface EvidencePassageHighlighterProps {
  passageMd: string;
  items: Array<{
    idx: number;
    promptMd?: string | null;
    evidence?: unknown;
    evidenceJson?: string | null;
  }>;
  selectedQuestionIdx?: number | null;
  onSelectQuestion?: (idx: number) => void;
}

interface TextSegment {
  text: string;
  spans: VerifiedEvidenceSpan[];
  start: number;
  end: number;
}

export function EvidencePassageHighlighter({
  passageMd,
  items,
  selectedQuestionIdx,
  onSelectQuestion,
}: EvidencePassageHighlighterProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(selectedQuestionIdx ?? null);

  const effectiveIdx = selectedQuestionIdx !== undefined ? selectedQuestionIdx : activeIdx;

  const verifiedSpans = useMemo(
    () => verifyUtf16Spans(passageMd || "", items),
    [passageMd, items]
  );

  const validSpans = useMemo(
    () => verifiedSpans.filter((s) => s.valid),
    [verifiedSpans]
  );
  const invalidSpans = useMemo(
    () => verifiedSpans.filter((s) => !s.valid),
    [verifiedSpans]
  );

  // Build non-overlapping UTF-16 code-unit segments
  const segments = useMemo<TextSegment[]>(() => {
    if (!passageMd) return [];
    if (validSpans.length === 0) {
      return [{ text: passageMd, spans: [], start: 0, end: passageMd.length }];
    }

    const boundaries = new Set<number>([0, passageMd.length]);
    for (const sp of validSpans) {
      boundaries.add(sp.start);
      boundaries.add(sp.end);
    }
    const sorted = Array.from(boundaries).sort((a, b) => a - b);
    const out: TextSegment[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const start = sorted[i];
      const end = sorted[i + 1];
      if (start >= end) continue;
      const covering = validSpans.filter((s) => s.start <= start && s.end >= end);
      out.push({
        text: passageMd.slice(start, end),
        spans: covering,
        start,
        end,
      });
    }
    return out;
  }, [passageMd, validSpans]);

  const handleSelect = (idx: number) => {
    setActiveIdx(idx);
    onSelectQuestion?.(idx);
  };

  if (!passageMd) {
    return (
      <div className="duo-card-sm bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
        No passage text available for UTF-16 evidence span highlighting.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Span Index Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mr-1">
            UTF-16 Evidence Spans ({verifiedSpans.length}):
          </span>
          {verifiedSpans.length === 0 ? (
            <span className="text-xs text-[#64748B] italic">No spans attached</span>
          ) : (
            verifiedSpans.map((sp, i) => {
              const isSelected = effectiveIdx === sp.questionIdx;
              return (
                <button
                  key={`${sp.questionIdx}-${sp.start}-${i}`}
                  type="button"
                  onClick={() => handleSelect(sp.questionIdx)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer tabular-nums ${
                    !sp.valid
                      ? "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
                      : isSelected
                      ? "bg-[#2563EB] text-white border-[#1D4ED8]"
                      : "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD] hover:bg-[#DBEAFE]"
                  }`}
                  title={
                    sp.valid
                      ? `Q${sp.questionIdx} [${sp.start}..${sp.end}]`
                      : sp.reason
                  }
                >
                  Q{sp.questionIdx} [{sp.start}–{sp.end}] {!sp.valid ? "!" : ""}
                </button>
              );
            })
          )}
        </div>
        {effectiveIdx != null && (
          <button
            type="button"
            onClick={() => setActiveIdx(null)}
            className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          >
            Clear focus
          </button>
        )}
      </div>

      {/* Invalid / Mismatched Spans Warning */}
      {invalidSpans.length > 0 && (
        <div className="p-3 rounded-[12px] bg-[#FFF1F2] border-2 border-[#FDA4AF] text-xs text-[#B91C1C] space-y-1">
          <div className="font-bold">
            {invalidSpans.length} UTF-16 Evidence Span Mismatch(es) Detected
          </div>
          {invalidSpans.map((sp, idx) => (
            <div key={idx} className="font-mono text-[11px]">
              Q{sp.questionIdx} [{sp.start}..{sp.end}]: {sp.reason}
            </div>
          ))}
        </div>
      )}

      {/* Highlighted Passage */}
      <div className="p-4 sm:p-5 rounded-[16px] bg-white border-2 border-[#E2E8F0] text-sm leading-relaxed text-[#1E293B] whitespace-pre-wrap max-h-[420px] overflow-y-auto font-sans">
        {segments.map((seg, i) => {
          if (seg.spans.length === 0) {
            return <React.Fragment key={i}>{seg.text}</React.Fragment>;
          }
          const isFocused = effectiveIdx != null && seg.spans.some((s) => s.questionIdx === effectiveIdx);
          const qLabels = Array.from(new Set(seg.spans.map((s) => `Q${s.questionIdx}`))).join(",");
          return (
            <mark
              key={i}
              onClick={() => handleSelect(seg.spans[0].questionIdx)}
              title={`${qLabels} [${seg.start}..${seg.end}]`}
              className={`rounded px-1 py-0.5 cursor-pointer transition-colors ${
                isFocused
                  ? "bg-[#FEF08A] text-[#0F172A] ring-2 ring-[#EAB308] font-semibold"
                  : "bg-[#DBEAFE] text-[#1E3A8A] hover:bg-[#BFDBFE]"
              }`}
            >
              {seg.text}
              <sup className="ml-0.5 text-[10px] font-bold text-[#1D4ED8] select-none">
                [{qLabels}]
              </sup>
            </mark>
          );
        })}
      </div>
    </div>
  );
}
