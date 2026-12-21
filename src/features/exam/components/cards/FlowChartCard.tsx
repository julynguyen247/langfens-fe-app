"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { UserAnswerValue } from "../../types";
import { parseBracketedBlanks } from "../../blankTokens";

interface FlowChartCardProps {
  orderCorrects?: string[] | null;
  blankAcceptTexts?: Record<string, string[] | null> | null;
  flowChartNodes?: Array<{ key: string; label: string }> | null;
  promptMd?: string | null;
  questionNumber?: number;
  value?: UserAnswerValue;
  onChange: (val: UserAnswerValue) => void;
  readOnly?: boolean;
}

type StructuredFlowChartAnswer = {
  steps: string[];
  labels: Record<string, string>;
};

function isStructuredAnswer(val: unknown): val is StructuredFlowChartAnswer {
  return (
    typeof val === "object" &&
    val !== null &&
    "steps" in val &&
    Array.isArray(val.steps)
  );
}

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((s) => typeof s === "string");
}

export function FlowChartCard({
  orderCorrects,
  blankAcceptTexts,
  flowChartNodes,
  promptMd,
  questionNumber,
  value,
  onChange,
  readOnly = false,
}: FlowChartCardProps) {
  const inputIdPrefix = useId();
  const blankKeys = useMemo(() => {
    if (blankAcceptTexts && Object.keys(blankAcceptTexts).length > 0) {
      return Object.keys(blankAcceptTexts).sort((a, b) => {
        const na = Number(a);
        const nb = Number(b);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
        return String(a).localeCompare(String(b));
      });
    }
    return parseBracketedBlanks(promptMd);
  }, [blankAcceptTexts, promptMd]);

  const hasBlanks = blankKeys.length > 0;

  const promptLabelMap = useMemo((): Map<string, string> => {
    const map = new Map<string, string>();
    if (!promptMd) return map;
    const text = promptMd.replace(/\\n/g, "\n");
    const re = /^[A-Z][.)]\s*(.+)$/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const label = m[1].trim();
      const slug = label.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
      map.set(slug, label);
    }
    return map;
  }, [promptMd]);

  const expected = useMemo(() => {
    if (flowChartNodes && flowChartNodes.length > 0) {
      return flowChartNodes.map((n) => n.key);
    }
    if (promptMd) {
      const text = promptMd.replace(/\\n/g, "\n");
      const stepMatches = text.match(/^[A-Z][.)]\s*(.+)$/gm);
      if (stepMatches && stepMatches.length > 0) {
        return stepMatches.map((s) => {
          const label = s.replace(/^[A-Z][.)]\s*/, "").trim();
          return label.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
        });
      }
    }
    if (orderCorrects && orderCorrects.length > 0) {
      const keys = orderCorrects.filter((k): k is string => Boolean(k));
      const shuffled = [...keys];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = (i * 31 + shuffled[i].length * 17) % (i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return shuffled;
    }
    return [];
  }, [flowChartNodes, orderCorrects, promptMd]);

  const userOrder: string[] = isStringArray(value)
    ? value
    : isStructuredAnswer(value)
    ? value.steps
    : readOnly
    ? []
    : expected;

  const initialLabels: Record<string, string> = useMemo(() => {
    return isStructuredAnswer(value) && value.labels ? value.labels : {};
  }, [value]);

  const [items, setItems] = useState<string[]>(userOrder);
  const [labels, setLabels] = useState<Record<string, string>>(initialLabels);

  useEffect(() => {
    if (isStringArray(value) && value.length > 0) {
      setItems(value);
    } else if (isStructuredAnswer(value) && value.steps.length > 0) {
      setItems(value.steps);
    } else {
      setItems(readOnly ? [] : expected);
    }
  }, [value, expected, readOnly]);

  useEffect(() => {
    if (isStructuredAnswer(value) && value.labels) {
      setLabels(value.labels);
    }
  }, [value]);

  const persist = (nextSteps: string[], nextLabels: Record<string, string>) => {
    if (hasBlanks) {
      onChange({ steps: nextSteps, labels: nextLabels });
    } else {
      onChange(nextSteps);
    }
  };

  const handleMove = (index: number, direction: "up" | "down") => {
    if (readOnly) return;
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setItems(copy);
    persist(copy, labels);
  };

  const handleLabelChange = (stepKey: string, text: string) => {
    if (readOnly) return;
    const next = { ...labels, [stepKey]: text };
    setLabels(next);
    persist(items, next);
  };

  const getBlankAnchorNum = (blankKey: string) => {
    const n = Number(blankKey);
    if (Number.isInteger(n) && n > 0) return n;
    const idx = blankKeys.indexOf(blankKey);
    return (questionNumber ?? 1) + Math.max(0, idx);
  };

  const renderBlankField = (
    blankKey: string,
    keyPrefix: string,
    tightRight = false,
    tightLeft = false
  ) => {
    const val = labels[blankKey] || "";
    const widthCh = Math.min(20, Math.max(10, val.length + 3));
    const anchorNum = getBlankAnchorNum(blankKey);
    return (
      <span
        key={`${keyPrefix}-${blankKey}`}
        id={`q-${anchorNum}`}
        className={`scroll-mt-24 ${tightLeft ? "ml-0" : "ml-1"} ${tightRight ? "mr-0" : "mr-1"} inline-flex max-w-full items-baseline align-baseline gap-1.5`}
      >
        <label
          htmlFor={`flowchart-blank-${inputIdPrefix}-${blankKey}`}
          className="relative -top-[1px] inline-flex h-[24px] w-[24px] shrink-0 select-none items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[11.5px] font-bold leading-none tabular-nums text-[#1D4ED8]"
        >
          <span className="sr-only">Blank [{blankKey}]</span>
          <span aria-hidden="true">{blankKey}</span>
        </label>
        <input
          id={`flowchart-blank-${inputIdPrefix}-${blankKey}`}
          type="text"
          aria-label={`Blank [${blankKey}]`}
          readOnly={readOnly}
          disabled={readOnly}
          value={val}
          onChange={(e) => handleLabelChange(blankKey, e.target.value)}
          style={{ width: `${widthCh}ch` }}
          className="min-w-[88px] max-w-full border-0 border-b-2 border-[#94A3B8] bg-transparent px-1.5 py-0 pb-0 text-[length:inherit] leading-[1.35] font-normal text-[#1E293B] focus:border-[#1CB0F6] focus:text-[#0F172A] focus:outline-none disabled:cursor-not-allowed disabled:text-[#475569] transition-colors"
        />
      </span>
    );
  };

  const renderedInlineKeys = useMemo(() => {
    const seen = new Set<string>();
    for (const key of items) {
      const node = (flowChartNodes || []).find((n) => n.key === key);
      const label = node?.label || promptLabelMap.get(key) || key.replace(/-/g, " ");
      for (const m of label.matchAll(/\[(\d+)\]/g)) {
        seen.add(m[1]);
      }
    }
    return seen;
  }, [items, flowChartNodes, promptLabelMap]);

  const unrenderedBlankKeys = blankKeys.filter((k) => !renderedInlineKeys.has(k));
  const showReorder =
    renderedInlineKeys.size === 0 || Boolean(orderCorrects && orderCorrects.length > 0);
  const hasCommittedOrder =
    (isStringArray(value) && value.length > 0) ||
    (isStructuredAnswer(value) && value.steps.length > 0);

  const renderStepContent = (label: string, stepKey: string) => {
    if (!/\[\d+\]/.test(label)) return label;
    const tokens = label.split(/(\[\d+\])/g);
    return tokens.map((tok, tIdx) => {
      const m = tok.match(/^\[(\d+)\]$/);
      if (!m) return <span key={`${stepKey}-t-${tIdx}`}>{tok}</span>;
      const prevTok = tokens[tIdx - 1] ?? "";
      const nextTok = tokens[tIdx + 1] ?? "";
      const tightLeft = tIdx === 0 || /\s$/.test(prevTok) || /[(\[{"']$/.test(prevTok);
      const tightRight = /^[.,;:!?)\]}]/.test(nextTok);
      return renderBlankField(m[1], `${stepKey}-b-${tIdx}`, tightRight, tightLeft);
    });
  };

  return (
    <div className="space-y-4">
      {items.length > 0 ? (
        <div className="space-y-3">
          <ol className="space-y-0" aria-label="Flowchart steps">
            {items.map((key, idx) => {
              const node = (flowChartNodes || []).find((n) => n.key === key);
              const humanLabel =
                node?.label || promptLabelMap.get(key) || key.replace(/-/g, " ");

              return (
                <li key={`${key}-${idx}`} className="flex flex-col">
                  <div className="duo-card-sm flex min-h-[56px] items-start gap-3 px-4 py-3">
                    <span className="mt-[2px] inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#CBD5E1] bg-[#F1F5F9] px-0 pt-[1px] text-[11.5px] font-bold leading-none tabular-nums text-[#475569]">
                      {idx + 1}
                    </span>

                    <span className="min-w-0 flex-1 break-words text-[14px] font-normal leading-[28px] text-[#1E293B]">
                      {renderStepContent(humanLabel, `${key}-${idx}`)}
                    </span>

                    {showReorder && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={readOnly || idx === 0}
                          onClick={() => handleMove(idx, "up")}
                          aria-label={`Move step ${idx + 1} up`}
                          title="Move up"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border-2 border-[#CBD5E1] bg-white text-[#334155] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#1CB0F6] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#7DD3FC] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
                        >
                          <svg aria-hidden="true" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          disabled={readOnly || idx === items.length - 1}
                          onClick={() => handleMove(idx, "down")}
                          aria-label={`Move step ${idx + 1} down`}
                          title="Move down"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border-2 border-[#CBD5E1] bg-white text-[#334155] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#1CB0F6] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#7DD3FC] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
                        >
                          <svg aria-hidden="true" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>

                  {idx < items.length - 1 && (
                    <div aria-hidden="true" className="flex justify-start pl-[22px] py-1.5 text-[#64748B]">
                      <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m0 0l-4-4m4 4l4-4" />
                      </svg>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {!readOnly && showReorder && !hasCommittedOrder && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => persist(items, labels)}
                className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-[#1CB0F6] bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#1D4ED8] shadow-[0_2px_0_#7DD3FC] transition-all hover:bg-[#DBEAFE] active:translate-y-[1px] active:shadow-none"
              >
                Confirm this order
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="rounded-[16px] border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm font-medium text-[#475569]">
          {readOnly
            ? "No flowchart steps were submitted for this question."
            : "Flowchart steps are not available for this question."}
        </p>
      )}

      {unrenderedBlankKeys.length > 0 && (
        <div className="duo-card-sm px-4 py-3.5 text-[14px]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            {unrenderedBlankKeys.map((blankKey) =>
              renderBlankField(blankKey, "fallback", false, true)
            )}
          </div>
        </div>
      )}
    </div>
  );
}
