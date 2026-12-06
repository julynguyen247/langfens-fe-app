"use client";

import { useMemo, useState } from "react";
import { InternalDeliveryOption, UserAnswerValue } from "../../types";
import { getBlankKeys } from "../../contract";
import { HEADING_DRAG_MIME } from "../PassageView";

interface MatchingCardProps {
  questionType?: string;
  matchPairs?: unknown;
  options: InternalDeliveryOption[];
  wordList?: string[] | null;
  promptMd?: string | null;
  questionNumber?: number;
  value?: UserAnswerValue;
  onChange: (val: UserAnswerValue) => void;
  /** Optional cross-pane Heading selection sync with PassageView */
  selectedHeadingChip?: string | null;
  onSelectHeadingChip?: (choiceKey: string | null) => void;
  hasPassageHeadingSlots?: boolean;
}

interface MatchingTarget {
  key: string;
  label: string;
}

const MATCH_DRAG_MIME = "application/x-langfens-match";

function normalizeMatchPairs(raw: unknown): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (!raw) return result;

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === "object") {
        const key =
          "promptKey" in item && typeof item.promptKey === "string"
            ? item.promptKey
            : "";
        const values =
          "acceptedValues" in item && Array.isArray(item.acceptedValues)
            ? item.acceptedValues
            : [];
        if (key) result[key] = values as string[];
      }
    }
    return result;
  }

  if (typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (Array.isArray(v)) result[k] = v as string[];
    }
  }

  return result;
}

function parseTargets(
  promptMd: string | null | undefined,
  matchPairs?: unknown
): MatchingTarget[] {
  const targets: MatchingTarget[] = [];
  const text = (promptMd || "").replace(/\\n/g, "\n");
  const normalizedPairs = normalizeMatchPairs(matchPairs);

  const promptTargetMap = new Map<string, string>();
  const numberedRe = /^(\d+)[\.\)]\s+(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = numberedRe.exec(text)) !== null) {
    promptTargetMap.set(m[1], m[2].trim());
  }

  if (promptTargetMap.size === 0) {
    const headingParaMatch = text.match(
      /(?:five|six|seven|eight|nine|ten|\d+)\s+paragraphs[,\s]+(?:1[–-](\d+)|([A-Z])[–-]([A-Z]))/i
    );
    if (headingParaMatch) {
      if (headingParaMatch[1]) {
        const total = parseInt(headingParaMatch[1], 10);
        for (let i = 1; i <= total; i++) {
          promptTargetMap.set(String(i), `Paragraph ${i}`);
        }
      } else if (headingParaMatch[2] && headingParaMatch[3]) {
        const start = headingParaMatch[2].charCodeAt(0);
        const end = headingParaMatch[3].charCodeAt(0);
        let idx = 1;
        for (let c = start; c <= end; c++, idx++) {
          promptTargetMap.set(String(idx), `Paragraph ${String.fromCharCode(c)}`);
        }
      }
    }
  }

  if (promptTargetMap.size === 0) {
    const rangeMatch = text.match(
      /(?:initiatives?|statements?|sentences?|beginnings?|groups?|items?|questions?|paragraphs?)?\s*\(?\b(\d+)[–-](\d+)\b\)?/i
    );
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (end > start && end - start < 20) {
        for (let i = start; i <= end; i++) {
          promptTargetMap.set(String(i), `Item ${i}`);
        }
      }
    }
  }

  if (Object.keys(normalizedPairs).length > 0) {
    const keys = Object.keys(normalizedPairs).sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      return a.localeCompare(b);
    });
    for (const k of keys) {
      const pair = normalizedPairs[k];
      // ponytail: prefer promptTargetMap over pair[1] so unsanitized MATCHING_HEADING answer labels in paperWithAnswers never overwrite paragraph targets
      const solePromptLabel =
        keys.length === 1 && promptTargetMap.size === 1
          ? Array.from(promptTargetMap.values())[0]
          : undefined;
      const label =
        promptTargetMap.get(k) ||
        solePromptLabel ||
        (pair && pair.length > 1 && pair[1]?.trim()) ||
        `Item ${k}`;
      targets.push({ key: k, label });
    }
    return targets;
  }

  if (promptTargetMap.size > 0) {
    const keys = Array.from(promptTargetMap.keys()).sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      return a.localeCompare(b);
    });
    for (const k of keys) {
      targets.push({ key: k, label: promptTargetMap.get(k)! });
    }
    return targets;
  }

  const blankKeys = getBlankKeys({ promptMd });
  if (blankKeys.length) return blankKeys.map((key) => ({ key, label: `Item ${key}` }));

  return [{ key: "1", label: "Item 1" }];
}

export function MatchingCard({
  questionType,
  matchPairs,
  options,
  wordList,
  promptMd,
  questionNumber,
  value,
  onChange,
  selectedHeadingChip,
  onSelectHeadingChip,
  hasPassageHeadingSlots = false,
}: MatchingCardProps) {
  const targets = useMemo(
    () => parseTargets(promptMd, matchPairs),
    [promptMd, matchPairs]
  );

  const targetNums = useMemo(() => {
    const allPos = targets.every((t) => {
      const n = Number(t.key);
      return Number.isInteger(n) && n > 0;
    });
    const base = questionNumber ?? 1;
    const useRawKeyNum = allPos && targets.length > 0 && Number(targets[0].key) >= base;
    return targets.map((t, idx) => (useRawKeyNum ? Number(t.key) : base + idx));
  }, [targets, questionNumber]);

  const [localPickedKey, setLocalPickedKey] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  const isHeading = questionType === "MATCHING_HEADING";
  const isEndings = questionType === "MATCHING_ENDINGS";
  const isInfo = questionType === "MATCHING_INFORMATION";
  const isClassification = questionType === "CLASSIFICATION";

  const pickedKey =
    isHeading && onSelectHeadingChip ? (selectedHeadingChip ?? null) : localPickedKey;
  const setPickedKey = (next: string | null) => {
    if (isHeading && onSelectHeadingChip) onSelectHeadingChip(next);
    else setLocalPickedKey(next);
  };

  const userDict: Record<string, string> = useMemo(() => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, string>;
    }
    if (typeof value === "string" && targets.length === 1) {
      return { [targets[0].key]: value };
    }
    return {};
  }, [value, targets]);

  const handleSelect = (promptKey: string, selectedChoiceKey: string) => {
    const next = { ...userDict, [promptKey]: selectedChoiceKey };
    onChange(next);
  };

  const choices = useMemo(() => {
    const list: { key: string; label: string; cleanLabel: string }[] = [];
    const promptChoices = Array.from(
      (promptMd ?? "").replace(/\\n/g, "\n").matchAll(/^([A-Z])(?:[.)]|\s*[—–-])\s+(.+)$/gm),
      (m) => `${m[1]}. ${m[2]}`
    );
    const words = wordList?.length ? wordList : promptChoices;
    const pool = options?.length
      ? options
      : words.map((word, i) => ({ id: word, idx: i + 1, contentMd: word }));

    for (const opt of pool) {
      const trimmed = opt.contentMd.trim();
      // ponytail: support "A — label" / "A – label" / "A. label" / "[A] label" without splitting hyphenated words like "Self-contained"
      const match = trimmed.match(
        /^\[([a-z0-9]+)\](?=$|\s)|^([a-z0-9]+)(?:[.):]\s*|\s+[-—–]\s+|$)/i
      );
      const k =
        match?.[1] ??
        match?.[2] ??
        (wordList?.length ? opt.contentMd : String(opt.idx));
      const cleanLabel =
        trimmed
          .replace(new RegExp(`^(\\[${k}\\]|${k}(?:[.):]|\\s+[-—–]))\\s*`, "i"), "")
          .trim() || opt.contentMd;
      list.push({ key: k, label: opt.contentMd, cleanLabel });
    }
    return list;
  }, [options, wordList, promptMd]);

  const usedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const t of targets) {
      const v = (userDict[t.key] ?? "").trim().toLowerCase();
      if (v) set.add(v);
    }
    return set;
  }, [targets, userDict]);

  const renderHiddenSelect = (target: MatchingTarget, selectedVal: string) => (
    <select
      aria-label={`Item ${target.key}`}
      value={selectedVal}
      onChange={(e) => handleSelect(target.key, e.target.value)}
      className="sr-only"
    >
      <option value="">Select an option</option>
      {choices.map((c) => (
        <option key={c.key} value={c.key}>
          [{c.key}] {c.cleanLabel}
        </option>
      ))}
    </select>
  );

  const renderDropSlot = (
    target: MatchingTarget,
    displayNum: number | string,
    selectedVal: string,
    matchedLabel: string | undefined,
    widthClass: string
  ) => {
    const filled = Boolean(selectedVal);
    const isOver = dragOverTarget === target.key;

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (pickedKey) {
            handleSelect(target.key, pickedKey);
            setPickedKey(null);
          }
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && pickedKey) {
            e.preventDefault();
            handleSelect(target.key, pickedKey);
            setPickedKey(null);
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverTarget(target.key);
        }}
        onDragLeave={() =>
          setDragOverTarget((cur) => (cur === target.key ? null : cur))
        }
        onDrop={(e) => {
          e.preventDefault();
          setDragOverTarget(null);
          const dropped =
            e.dataTransfer.getData(isHeading ? HEADING_DRAG_MIME : MATCH_DRAG_MIME) ||
            e.dataTransfer.getData("text/plain");
          if (dropped) handleSelect(target.key, dropped);
        }}
        className={`flex min-h-[40px] cursor-pointer items-center rounded-[12px] px-3 py-1.5 text-[13.5px] transition-all ${widthClass} ${
          isOver
            ? "justify-center border-2 border-[#1CB0F6] bg-[#EFF6FF] shadow-[0_2px_0_#BAE6FD] ring-2 ring-[#1CB0F6]/20"
            : filled
              ? "justify-between border-2 border-[#1CB0F6] bg-[#EFF6FF] font-semibold text-[#0F172A] shadow-[0_2px_0_#BAE6FD]"
              : "justify-center border-2 border-dashed border-[#93C5FD] bg-[#F8FAFC] font-bold tabular-nums text-[#1D4ED8] hover:border-[#38BDF8] hover:bg-[#F0F9FF]"
        }`}
      >
        {filled ? (
          <>
            <span className="flex min-w-0 items-start gap-2 text-left leading-[20px]">
              <span className="inline-flex h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#2563EB] px-0.5 pt-[1px] text-[11px] font-bold leading-none tabular-nums text-white">
                {displayNum}
              </span>
              <span className="break-words">{matchedLabel || selectedVal}</span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSelect(target.key, "");
              }}
              aria-label={`Clear item ${displayNum}`}
              className="ml-2 inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-[#BFDBFE] bg-white leading-none text-[#475569] transition-colors hover:border-[#93C5FD] hover:text-[#0F172A]"
            >
              <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </>
        ) : (
          <span className="inline-flex items-center justify-center leading-none pt-[1px] tabular-nums">{displayNum}</span>
        )}
      </div>
    );
  };

  // MODE 1: MATCHING_INFORMATION -> A–H Radio Matrix Table
  if (isInfo && choices.length >= 2 && choices.length <= 10) {
    return (
      <div className="duo-card-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b-2 border-[#E2E8F0] bg-[#F8FAFC]">
                <th className="min-w-[240px] border-r border-[#E2E8F0] px-3.5 py-2.5" />
                {choices.map((c) => (
                  <th
                    key={c.key}
                    className="w-[44px] min-w-[44px] border-r border-[#E2E8F0] last:border-r-0 px-1.5 py-2.5 text-center text-[13px] font-bold text-[#334155]"
                    title={c.cleanLabel}
                  >
                    {c.key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {targets.map((target, tIdx) => {
                const userChoice = userDict[target.key] || "";
                const matched = choices.find(
                  (c) => c.key.toLowerCase() === userChoice.toLowerCase()
                );
                const selectedVal = matched?.key || userChoice;

                return (
                  <tr
                    key={target.key}
                    id={`q-${targetNums[tIdx]}`}
                    className="scroll-mt-24 hover:bg-[#F8FAFC]"
                  >
                    <td className="min-w-[240px] border-r border-[#E2E8F0] px-3.5 py-3 align-top">
                      {renderHiddenSelect(target, selectedVal)}
                      <div className="flex items-start gap-2.5">
                        <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[12px] font-bold leading-none tabular-nums text-[#1D4ED8]">
                          {targetNums[tIdx]}
                        </span>
                        <span className="pt-[1px] text-[14px] leading-[22px] text-[#1E293B]">
                          {target.label}
                        </span>
                      </div>
                    </td>
                    {choices.map((c) => {
                      const active = selectedVal.toLowerCase() === c.key.toLowerCase();
                      return (
                        <td
                          key={c.key}
                          className="w-[44px] min-w-[44px] border-r border-[#E2E8F0] last:border-r-0 px-1.5 py-3 text-center align-middle"
                        >
                          <button
                            type="button"
                            role="radio"
                            aria-checked={active}
                            aria-label={`Item ${target.key} option ${c.key}`}
                            onClick={() => handleSelect(target.key, c.key)}
                            className="group mx-auto flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#EFF6FF]"
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${
                                active
                                  ? "border-[#1CB0F6] bg-white"
                                  : "border-[#CBD5E1] bg-white group-hover:border-[#38BDF8]"
                              }`}
                            >
                              {active && (
                                <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                              )}
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // MODE 2: MATCHING_HEADING -> List of Headings vertical chips + cross-pane passage slots
  if (isHeading) {
    return (
      <div className="space-y-4">
        {/* Heading chip bank (vertical fit-content chips) */}
        {choices.length > 0 && (
          <div className="duo-card-sm bg-[#F8FAFC] p-4">
            <div className="space-y-1">
              <h4 className="text-[14px] font-extrabold text-[#0F172A]">List of Headings</h4>
              <p className="text-[12.5px] font-medium text-[#475569]">
                {hasPassageHeadingSlots
                  ? "Drag a heading into a blank above each paragraph on the left, or click a heading then click a paragraph slot."
                  : "Drag an answer into a blank, or click an answer then click a blank to place it."}
              </p>
            </div>
            <div className="mt-3 flex flex-col items-start gap-2.5">
              {choices.map((c) => {
                const isUsed = usedKeys.has(c.key.toLowerCase());
                const isPicked = pickedKey?.toLowerCase() === c.key.toLowerCase();
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-pressed={isPicked}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(HEADING_DRAG_MIME, c.key);
                      e.dataTransfer.setData(MATCH_DRAG_MIME, c.key);
                      e.dataTransfer.setData("text/plain", c.key);
                      e.dataTransfer.effectAllowed = "copyMove";
                    }}
                    onClick={() => setPickedKey(isPicked ? null : c.key)}
                    className={`min-h-[38px] w-fit max-w-full cursor-grab active:cursor-grabbing px-3.5 py-2 text-left text-[13.5px] font-semibold leading-[20px] ${
                      isPicked
                        ? "duo-chip-active"
                        : isUsed
                          ? "rounded-[12px] border-2 border-dashed border-[#CBD5E1] bg-white/80 text-[#64748B] transition-colors hover:border-[#94A3B8] hover:text-[#334155]"
                          : "duo-chip text-[#1E293B]"
                    }`}
                  >
                    {c.cleanLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Target drop slots (visible fallback when passage slots are absent/mobile; sr-only selects kept when passage slots are active) */}
        <div className={hasPassageHeadingSlots ? "sr-only" : "space-y-2.5 pt-1"}>
          {targets.map((target, tIdx) => {
            const userChoice = userDict[target.key] || "";
            const matched = choices.find(
              (c) => c.key.toLowerCase() === userChoice.toLowerCase()
            );
            const selectedVal = matched?.key || userChoice;
            return (
              <div
                key={target.key}
                id={hasPassageHeadingSlots ? undefined : `q-${targetNums[tIdx]}`}
                className="scroll-mt-24 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3.5"
              >
                {renderHiddenSelect(target, selectedVal)}
                <span className="min-w-[100px] shrink-0 text-[14px] font-semibold text-[#0F172A]">
                  {target.label}
                </span>
                {renderDropSlot(
                  target,
                  targetNums[tIdx],
                  selectedVal,
                  matched?.cleanLabel,
                  "flex-1 min-w-[180px]"
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // MODE 3 & 4: MATCHING_ENDINGS (reversed: stem left + slot right) & MATCHING_FEATURES / CLASSIFICATION (slot left + stem right)
  return (
    <div className="space-y-4">
      <div className={isEndings ? "space-y-4" : "space-y-3"}>
        {targets.map((target, tIdx) => {
          const userChoice = userDict[target.key] || "";
          const matched = choices.find(
            (c) => c.key.toLowerCase() === userChoice.toLowerCase()
          );
          const selectedVal = matched?.key || userChoice;

          return (
            <div
              key={target.key}
              id={`q-${targetNums[tIdx]}`}
              className={
                isEndings
                  ? "scroll-mt-24 flex flex-col gap-2"
                  : "scroll-mt-24 flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4"
              }
            >
              {renderHiddenSelect(target, selectedVal)}

              {isEndings ? (
                <>
                  <span className="text-[14px] leading-[1.55] text-[#1E293B]">
                    {target.label}
                  </span>
                  {renderDropSlot(
                    target,
                    targetNums[tIdx],
                    selectedVal,
                    matched?.cleanLabel,
                    "w-full"
                  )}
                </>
              ) : (
                <>
                  {renderDropSlot(
                    target,
                    targetNums[tIdx],
                    selectedVal,
                    matched?.cleanLabel,
                    "w-full sm:w-[224px] shrink-0"
                  )}
                  <span className="min-w-0 flex-1 text-[14px] leading-[1.55] text-[#1E293B] sm:pt-[8px]">
                    {target.label}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>

      {choices.length > 0 && (
        <div className="duo-card-sm bg-[#F8FAFC] p-4 space-y-2.5">
          <div className="space-y-0.5">
            <h4 className="text-[13.5px] font-extrabold text-[#0F172A]">
              {isClassification
                ? "Categories"
                : isEndings
                  ? "Sentence Endings"
                  : "Answer Bank"}
            </h4>
            <p className="text-[12.5px] font-medium text-[#475569]">
              {isClassification
                ? "Drag a category into a blank, or click a category then click a blank (categories may be used more than once)."
                : "Drag an answer into a blank, or click an answer then click a blank to place it."}
            </p>
          </div>
          <div className={isEndings ? "flex flex-col items-start gap-2.5" : "flex flex-wrap gap-2.5"}>
            {choices.map((c) => {
              const isUsed = !isClassification && usedKeys.has(c.key.toLowerCase());
              const isPicked = pickedKey?.toLowerCase() === c.key.toLowerCase();
              const showLetterTag = isClassification && /^[A-Z]$/i.test(c.key);
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={isPicked}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(MATCH_DRAG_MIME, c.key);
                    e.dataTransfer.setData("text/plain", c.key);
                    e.dataTransfer.effectAllowed = "copyMove";
                  }}
                  onClick={() => setPickedKey(isPicked ? null : c.key)}
                  className={`inline-flex min-h-[38px] w-fit max-w-full cursor-grab active:cursor-grabbing items-center gap-2 px-3 py-2 text-left text-[13.5px] font-semibold leading-[20px] ${
                    isPicked
                      ? "duo-chip-active"
                      : isUsed
                        ? "rounded-[12px] border-2 border-dashed border-[#CBD5E1] bg-white/80 text-[#64748B] transition-colors hover:border-[#94A3B8] hover:text-[#334155]"
                        : "duo-chip text-[#1E293B]"
                  }`}
                >
                  {showLetterTag && (
                    <span className="inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[6px] border-2 border-[#BFDBFE] bg-[#EFF6FF] px-0 pt-[1px] text-[11px] font-extrabold leading-none text-[#1D4ED8]">
                      {c.key}
                    </span>
                  )}
                  <span>{c.cleanLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
