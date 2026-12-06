"use client";

import React, { useMemo, useState } from "react";
import { UserAnswerValue } from "../../types";
import { parseBracketedBlanks } from "../../blankTokens";
import { getBlankKeys } from "../../contract";
import {
  countAnswerWords,
  extractWordLimit,
  normalizePromptNewlines,
  splitCompletionDirective,
  type WordLimitSpec,
} from "../../questionFormatting";

interface CompletionCardProps {
  questionType?: string;
  blankAcceptTexts?: Record<string, string[] | null> | null;
  blankAcceptRegex?: Record<string, string[] | null> | null;
  promptMd?: string | null;
  instructionMd?: string | null;
  wordList?: string[] | null;
  questionNumber?: number;
  imageUrl?: string | null;
  bareFrame?: boolean;
  inlineProse?: boolean;
  hideWordLimitBadge?: boolean;
  value?: UserAnswerValue;
  onChange: (val: UserAnswerValue) => void;
}

export type PromptBlock =
  | { kind: "heading"; level: number; text: string }
  | { kind: "table"; headers: string[]; rows: string[][] }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "paragraph"; text: string };

interface BlankLine {
  displayNumber: number;
  key: string;
  label: string;
}

const WORD_BANK_MIME = "application/x-langfens-wordbank";

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(trimmed) && trimmed.includes("-");
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

export function parsePromptBlocks(body: string): PromptBlock[] {
  const cleaned = body.replace(/\[(Diagram|Map):\s*[^\]]+\]/gi, "").trim();
  if (!cleaned) return [];

  const lines = cleaned.split("\n");
  const blocks: PromptBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ kind: "table", headers, rows });
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        kind: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    if (/^(?:[-*•])\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^(?:[-*•])\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^(?:[-*•])\s+/, ""));
        i++;
      }
      blocks.push({ kind: "list", ordered: false, items });
      continue;
    }

    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (!cur) break;
      if (
        (cur.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1])) ||
        /^#{1,4}\s+/.test(cur) ||
        /^(?:[-*•])\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ kind: "paragraph", text: paraLines.join(" ") });
    }
  }

  return blocks;
}

export function renderInlineEmphasis(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-bold text-[#0F172A]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded border border-[#E2E8F0] bg-[#F1F5F9] px-1.5 py-0.5 font-sans text-[0.9em] font-semibold text-[#0F172A]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

function computeBlankLines(
  promptMd: string | null | undefined,
  blankKeys: string[]
): BlankLine[] {
  const text = normalizePromptNewlines(promptMd);
  const labelByKey = new Map<string, string>();

  const numberedLine = /^(\d+)[.\)]\s*(.*)$/gm;
  let m: RegExpExecArray | null;
  while ((m = numberedLine.exec(text)) !== null) {
    const rest = m[2].trim();
    const inlineMatch = rest.match(/^(.*?)\s*\[(\d+)\](.*)$/);
    if (inlineMatch) {
      const before = inlineMatch[1].trim().replace(/[:\-|]\s*$/, "");
      const after = inlineMatch[3].trim();
      if (before && !before.includes("|")) labelByKey.set(inlineMatch[2], before);
      else if (after && !after.includes("|")) labelByKey.set(inlineMatch[2], after);
    }
  }

  const segments = text.split(/[\n•]/);
  for (const seg of segments) {
    if (seg.includes("|")) continue;
    const segMatch = seg.match(/^(.*?)\s*\[(\d+)\]\s*(.*)$/);
    if (!segMatch) continue;
    const key = segMatch[2];
    if (labelByKey.has(key)) continue;
    const before = segMatch[1].trim().replace(/[:\-]\s*$/, "");
    const after = segMatch[3].trim().replace(/\s*\[\d+\].*/g, "");
    if (before) labelByKey.set(key, before);
    else if (after) labelByKey.set(key, after);
  }

  const sortedKeys = [...blankKeys].sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    return a.localeCompare(b);
  });

  return sortedKeys.map((key, idx) => {
    const numeric = Number(key);
    const displayNumber = Number.isNaN(numeric) ? idx + 1 : numeric;
    return { displayNumber, key, label: labelByKey.get(key) ?? "" };
  });
}

export function CompletionCard({
  questionType,
  blankAcceptTexts,
  blankAcceptRegex,
  promptMd,
  instructionMd,
  wordList,
  questionNumber,
  imageUrl,
  bareFrame = false,
  inlineProse = false,
  hideWordLimitBadge = false,
  value,
  onChange,
}: CompletionCardProps) {
  let blankKeys = getBlankKeys({ promptMd, blankAcceptTexts, blankAcceptRegex });

  if (blankKeys.length === 0 && promptMd) {
    const bracketKeys = parseBracketedBlanks(promptMd);
    if (bracketKeys.length > 0) {
      blankKeys = bracketKeys;
    } else {
      const labelListMatch = promptMd.match(/\[(Diagram|Map):\s*([^\]]+)\]/i);
      if (labelListMatch) {
        const labels = labelListMatch[2]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (labels.length > 0) {
          blankKeys = labels.map((_, i) => String(i + 1));
        }
      }
    }
  }

  const lines = useMemo(
    () => computeBlankLines(promptMd, blankKeys),
    [promptMd, blankKeys.join("|")]
  );
  const [activeBlankKey, setActiveBlankKey] = useState<string | null>(null);
  const [selectedChip, setSelectedChip] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const wordBank: string[] = useMemo(() => {
    if (wordList && wordList.length > 0) return wordList;
    if (!promptMd) return [];
    const text = normalizePromptNewlines(promptMd);
    const labelListMatch = text.match(/\[(Diagram|Map):\s*([^\]]+)\]/i);
    if (!labelListMatch) return [];
    const bodyText = labelListMatch[2].trim();
    // ponytail: skip descriptive alt-like captions ("[Diagram: Vertical Farm — showing ...]") so prose isn't split into fake word chips
    if (/[—–]|\bshowing\b/i.test(bodyText)) return [];
    const items = bodyText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length < 2 || items.some((item) => item.split(/\s+/).length > 4)) return [];
    return items;
  }, [promptMd, wordList]);

  const { directive, body } = useMemo(
    () => splitCompletionDirective(promptMd),
    [promptMd]
  );

  const wordLimit: WordLimitSpec | null = useMemo(
    () => extractWordLimit(directive) ?? extractWordLimit(promptMd) ?? extractWordLimit(instructionMd),
    [directive, promptMd, instructionMd]
  );

  const blocks = useMemo(() => parsePromptBlocks(body), [body]);
  const inlineKeysInPrompt = useMemo(() => new Set(parseBracketedBlanks(body)), [body]);

  if (lines.length === 0) {
    return <p role="alert">No answer fields are available for this question.</p>;
  }

  const localBlank =
    questionNumber !== undefined && lines.length === 1 && lines[0].key === "1";

  const userDict: Record<string, string> =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, string>)
      : typeof value === "string"
      ? { [blankKeys[0]]: value }
      : {};

  const handleInputChange = (key: string, text: string) => {
    const next = { ...userDict, [key]: text };
    onChange(next);
  };

  const cleanChipLabel = (word: string) =>
    word.replace(/^[A-Z0-9]+[.)]\s+/i, "").trim() || word;

  const isDiagramOrMap =
    questionType === "DIAGRAM_LABEL" || questionType === "MAP_LABEL";
  const useWordBankDropSlots =
    wordBank.length > 0 && inlineKeysInPrompt.size > 0 && !isDiagramOrMap;

  const usedWords = new Set(
    Object.values(userDict)
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean)
  );

  const hasOverLimit =
    !useWordBankDropSlots &&
    wordLimit !== null &&
    lines.some((line) => countAnswerWords(userDict[line.key] ?? "") > wordLimit.maxWords);

  const handleWordChipClick = (word: string) => {
    const clean = cleanChipLabel(word);
    if (useWordBankDropSlots) {
      if (activeBlankKey && blankKeys.includes(activeBlankKey)) {
        handleInputChange(activeBlankKey, clean);
        setActiveBlankKey(null);
        setSelectedChip(null);
        return;
      }
      setSelectedChip((prev) => (prev === clean ? null : clean));
      return;
    }
    if (isDiagramOrMap) {
      setSelectedChip((prev) => (prev === clean ? null : clean));
      return;
    }
    const targetKey =
      (activeBlankKey && blankKeys.includes(activeBlankKey) ? activeBlankKey : null) ??
      lines.find((l) => !(userDict[l.key] ?? "").trim())?.key ??
      lines[0]?.key;
    if (!targetKey) return;
    handleInputChange(targetKey, clean);
  };

  const renderInlineBlank = (
    blankKey: string,
    occurrenceKey: string,
    tightRight = false,
    tightLeft = false
  ) => {
    const displayNum = localBlank ? questionNumber : blankKey;
    const val = userDict[blankKey] || "";

    // Recessed drop-slot pill inside word-bank summary
    if (useWordBankDropSlots) {
      const filled = val.trim().length > 0;
      const isOver = dragOverKey === blankKey;
      return (
        <span
          key={occurrenceKey}
          id={blankKeys.length > 1 ? `q-${displayNum}` : undefined}
          role="button"
          tabIndex={0}
          onClick={() => {
            if (selectedChip) {
              handleInputChange(blankKey, selectedChip);
              setSelectedChip(null);
            } else {
              setActiveBlankKey(blankKey);
            }
          }}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && selectedChip) {
              e.preventDefault();
              handleInputChange(blankKey, selectedChip);
              setSelectedChip(null);
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverKey(blankKey);
          }}
          onDragLeave={() => setDragOverKey((k) => (k === blankKey ? null : k))}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverKey(null);
            const dropped =
              e.dataTransfer.getData(WORD_BANK_MIME) ||
              e.dataTransfer.getData("text/plain");
            if (dropped) handleInputChange(blankKey, dropped);
          }}
          className={`${tightLeft ? "ml-0" : "ml-1"} ${tightRight ? "mr-[1px]" : "mr-1"} inline-flex h-[26px] min-w-[92px] align-baseline items-center justify-center gap-1.5 rounded-[9px] border-2 px-2.5 py-0 text-[13.5px] leading-none transition-all cursor-pointer ${
            isOver || activeBlankKey === blankKey
              ? `border-[#1CB0F6] bg-[#EFF6FF] shadow-[0_2px_0_#BAE6FD] ring-2 ring-[#1CB0F6]/20 ${filled ? "font-semibold text-[#0F172A]" : "font-bold tabular-nums text-[#1D4ED8]"}`
              : filled
                ? "border-[#1CB0F6] bg-[#EFF6FF] font-semibold text-[#0F172A] shadow-[0_2px_0_#BAE6FD]"
                : "border-dashed border-[#93C5FD] bg-[#F8FAFC] font-bold tabular-nums text-[#1D4ED8] hover:border-[#38BDF8] hover:bg-[#F0F9FF]"
          }`}
        >
          <input
            type="text"
            aria-label={`Blank [${displayNum}]`}
            value={val}
            onChange={(e) => handleInputChange(blankKey, e.target.value)}
            className="sr-only"
          />
          {filled ? (
            <>
              <span className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#2563EB] px-0 pt-[1px] text-[11px] font-bold leading-none tabular-nums text-white">
                {displayNum}
              </span>
              <span>{val}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleInputChange(blankKey, "");
                }}
                aria-label={`Clear blank ${displayNum}`}
                className="ml-0.5 inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-[#BFDBFE] bg-white leading-none text-[#475569] hover:border-[#93C5FD] hover:text-[#0F172A]"
              >
                <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </>
          ) : (
            <span className="inline-flex items-center justify-center leading-none pt-[1px] tabular-nums">{displayNum}</span>
          )}
        </span>
      );
    }

    // Standard inline underline input + soft circle number badge
    const words = countAnswerWords(val);
    const overLimit = wordLimit !== null && words > wordLimit.maxWords;
    const widthCh = Math.min(22, Math.max(11, val.length + 3));

    return (
      <span
        key={occurrenceKey}
        id={blankKeys.length > 1 ? `q-${displayNum}` : undefined}
        className={`scroll-mt-24 ${tightLeft ? "ml-0" : "ml-1"} ${tightRight ? "mr-0" : "mr-1"} inline-flex max-w-full items-baseline align-baseline gap-1.5`}
      >
        <span
          aria-hidden="true"
          className="relative -top-[1px] inline-flex h-[24px] w-[24px] shrink-0 select-none items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[11.5px] font-bold leading-none tabular-nums text-[#1D4ED8]"
        >
          {displayNum}
        </span>
        <input
          type="text"
          aria-label={`Blank [${displayNum}]`}
          value={val}
          onFocus={() => setActiveBlankKey(blankKey)}
          onBlur={() => setActiveBlankKey((cur) => (cur === blankKey ? null : cur))}
          onClick={() => {
            if (selectedChip) {
              handleInputChange(blankKey, selectedChip);
              setSelectedChip(null);
            }
          }}
          onDragOver={(e) => {
            if (wordBank.length > 0) {
              e.preventDefault();
              setDragOverKey(blankKey);
            }
          }}
          onDragLeave={() => setDragOverKey((k) => (k === blankKey ? null : k))}
          onDrop={(e) => {
            if (wordBank.length === 0) return;
            e.preventDefault();
            setDragOverKey(null);
            const dropped =
              e.dataTransfer.getData(WORD_BANK_MIME) ||
              e.dataTransfer.getData("text/plain");
            if (dropped) handleInputChange(blankKey, dropped);
          }}
          onChange={(e) => handleInputChange(blankKey, e.target.value)}
          style={{ width: `${widthCh}ch` }}
          className={`min-w-[100px] max-w-full border-0 border-b-2 bg-transparent px-1.5 py-0 pb-0 text-[length:inherit] leading-[1.35] font-normal text-[#1E293B] focus:text-[#0F172A] focus:outline-none transition-colors ${
            dragOverKey === blankKey
              ? "border-[#1CB0F6] bg-[#EFF6FF]"
              : overLimit
              ? "border-[#FF9600] text-[#B45309]"
              : "border-[#94A3B8] focus:border-[#1CB0F6]"
          }`}
        />
      </span>
    );
  };

  const renderTextWithBlanks = (text: string, prefix: string) => {
    const tokens = text.split(/(\[\d+\])/g);
    return tokens.map((token, idx) => {
      const m = token.match(/^\[(\d+)\]$/);
      if (m) {
        const prevToken = tokens[idx - 1] ?? "";
        const nextToken = tokens[idx + 1] ?? "";
        const tightLeft = idx === 0 || /\s$/.test(prevToken) || /[(\[{"']$/.test(prevToken);
        const tightRight = /^[.,;:!?)\]}]/.test(nextToken);
        return renderInlineBlank(m[1], `${prefix}-blank-${m[1]}-${idx}`, tightRight, tightLeft);
      }
      return (
        <React.Fragment key={`${prefix}-seg-${idx}`}>
          {renderInlineEmphasis(token, `${prefix}-em-${idx}`)}
        </React.Fragment>
      );
    });
  };

  const unrenderedLines = lines.filter((l) => !inlineKeysInPrompt.has(l.key));
  const showInlineSurface = blocks.length > 0 && inlineKeysInPrompt.size > 0;
  const hasOnlyTable = blocks.length === 1 && blocks[0].kind === "table";
  const shouldFrameBox =
    !bareFrame &&
    !hasOnlyTable &&
    showInlineSurface &&
    (questionType === "SUMMARY_COMPLETION" ||
      questionType === "NOTE_COMPLETION" ||
      questionType === "FORM_COMPLETION");

  if (
    inlineProse &&
    showInlineSurface &&
    blocks.length === 1 &&
    blocks[0].kind === "paragraph" &&
    unrenderedLines.length === 0 &&
    !imageUrl &&
    wordBank.length === 0
  ) {
    return (
      <span className="inline text-[14px] leading-[2.05] text-[#1E293B]">
        {renderTextWithBlanks(blocks[0].text, "ip-0")}{" "}
      </span>
    );
  }

  const isBoldSubhead = (blk?: PromptBlock) =>
    blk?.kind === "paragraph" && /^\*\*[^*]+\*\*$/.test(blk.text.trim());

  return (
    <div className="space-y-3.5">
      {imageUrl && (
        <div className="duo-card-sm flex justify-center p-3">
          <img
            src={imageUrl}
            alt="Question diagram"
            className="max-h-96 max-w-full rounded-[10px] bg-white object-contain"
            loading="lazy"
          />
        </div>
      )}

      {wordLimit && !useWordBankDropSlots && (!hideWordLimitBadge || hasOverLimit) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!hideWordLimitBadge && (
            <span className="inline-flex items-center rounded-full border-2 border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-[#1D4ED8]">
              {wordLimit.label}
            </span>
          )}
          {hasOverLimit && (
            <span className="font-bold text-[#B45309]">
              {!hideWordLimitBadge ? "· " : ""}Exceeds {wordLimit.maxWords} {wordLimit.maxWords === 1 ? "word" : "words"}
            </span>
          )}
        </div>
      )}

      {showInlineSurface && (
        <div
          className={`completion-prose space-y-2.5 text-[14px] ${
            useWordBankDropSlots ? "leading-[2.25]" : "leading-[2.05]"
          } text-[#1E293B] ${
            shouldFrameBox ? "duo-card rounded-[18px] px-5 py-4" : ""
          }`}
        >
          {blocks.map((block, bIdx) => {
            if (block.kind === "heading") {
              return (
                <h4
                  key={`blk-${bIdx}`}
                  className={`text-[15px] leading-[1.35] font-extrabold text-[#0F172A] ${
                    questionType === "SUMMARY_COMPLETION" ? "text-center mb-2" : "mb-1"
                  }`}
                >
                  {renderTextWithBlanks(block.text, `h-${bIdx}`)}
                </h4>
              );
            }

            if (block.kind === "table") {
              return (
                <div key={`blk-${bIdx}`} className="duo-card rounded-[18px] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-[13.5px]">
                      <thead>
                        <tr className="border-b-2 border-[#E2E8F0] bg-[#F8FAFC]">
                          {block.headers.map((header, hIdx) => (
                            <th
                              key={`th-${bIdx}-${hIdx}`}
                              className="border-r border-[#E2E8F0] last:border-r-0 px-3.5 py-2.5 text-[13px] font-bold text-[#334155]"
                            >
                              {renderTextWithBlanks(header, `th-${bIdx}-${hIdx}`)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {block.rows.map((row, rIdx) => (
                          <tr key={`tr-${bIdx}-${rIdx}`} className="bg-white">
                            {row.map((cell, cIdx) => (
                              <td
                                key={`td-${bIdx}-${rIdx}-${cIdx}`}
                                className={`border-r border-[#E2E8F0] last:border-r-0 px-3.5 py-3 align-top leading-[1.7] ${
                                  cIdx === 0 ? "w-[24%] font-semibold text-[#0F172A]" : "text-[#1E293B]"
                                }`}
                              >
                                {renderTextWithBlanks(cell, `td-${bIdx}-${rIdx}-${cIdx}`)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            }

            if (block.kind === "list") {
              const followsSubhead = bIdx > 0 && isBoldSubhead(blocks[bIdx - 1]);
              return (
                <ul
                  key={`blk-${bIdx}`}
                  className={`list-disc pl-5 ${
                    followsSubhead ? "!mt-1.5 space-y-1.5" : "space-y-2"
                  }`}
                >
                  {block.items.map((item, iIdx) => (
                    <li key={`li-${bIdx}-${iIdx}`} className="leading-[2.1]">
                      {renderTextWithBlanks(item, `li-${bIdx}-${iIdx}`)}
                    </li>
                  ))}
                </ul>
              );
            }

            if (isBoldSubhead(block)) {
              const followedByList = blocks[bIdx + 1]?.kind === "list";
              return (
                <p
                  key={`blk-${bIdx}`}
                  className={`pt-2 first:pt-0 text-[14px] leading-[1.4] text-[#0F172A] ${
                    followedByList ? "!mb-1.5" : ""
                  }`}
                >
                  {renderTextWithBlanks(block.text, `p-${bIdx}`)}
                </p>
              );
            }

            return (
              <p key={`blk-${bIdx}`} className="text-[#1E293B]">
                {renderTextWithBlanks(block.text, `p-${bIdx}`)}
              </p>
            );
          })}
        </div>
      )}

      {/* Diagram/Map full-width answer card or fallback rows */}
      {unrenderedLines.length > 0 && (
        <div
          className={
            isDiagramOrMap
              ? "w-full duo-card-sm overflow-hidden divide-y divide-[#E2E8F0]"
              : "space-y-2.5"
          }
        >
          {unrenderedLines.map((line) => {
            const userVal = userDict[line.key] || "";
            const displayNum = localBlank ? questionNumber : line.displayNumber;
            const words = countAnswerWords(userVal);
            const overLimit = wordLimit !== null && words > wordLimit.maxWords;
            const hasLabel = !localBlank && line.label.length > 0;
            const isOver = dragOverKey === line.key;

            const handleCompactDrop = (e: React.DragEvent) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOverKey(null);
              const dropped =
                e.dataTransfer.getData(WORD_BANK_MIME) ||
                e.dataTransfer.getData("text/plain");
              if (dropped) {
                handleInputChange(line.key, dropped);
                setSelectedChip(null);
              }
            };

            const handleCompactClick = () => {
              if (selectedChip) {
                handleInputChange(line.key, selectedChip);
                setSelectedChip(null);
              }
            };

            return (
              <div
                key={line.key}
                id={blankKeys.length > 1 ? `q-${displayNum}` : undefined}
                onClick={handleCompactClick}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverKey(line.key);
                }}
                onDragLeave={() => setDragOverKey((k) => (k === line.key ? null : k))}
                onDrop={handleCompactDrop}
                className={
                  isDiagramOrMap
                    ? `flex items-center gap-2.5 px-4 py-2.5 transition-colors ${isOver ? "bg-[#EFF6FF]" : ""}`
                    : "flex flex-wrap items-center gap-2.5"
                }
              >
                <span
                  aria-hidden="true"
                  className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[11.5px] font-bold leading-none tabular-nums text-[#1D4ED8]"
                >
                  {displayNum}
                </span>
                {hasLabel && (
                  <span className="text-[14px] text-[#1E293B]">{line.label}</span>
                )}
                <input
                  type="text"
                  aria-label={`Blank [${localBlank ? questionNumber : line.key}]`}
                  value={userVal}
                  onFocus={() => setActiveBlankKey(line.key)}
                  onClick={(e) => {
                    if (selectedChip) {
                      e.stopPropagation();
                      handleInputChange(line.key, selectedChip);
                      setSelectedChip(null);
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDragOverKey(line.key);
                  }}
                  onDragLeave={() => setDragOverKey((k) => (k === line.key ? null : k))}
                  onDrop={handleCompactDrop}
                  onChange={(e) => handleInputChange(line.key, e.target.value)}
                  className={`${
                    isDiagramOrMap ? "flex-1 min-w-0" : "min-w-[120px]"
                  } border-0 border-b-2 bg-transparent px-1.5 py-0 pb-0 text-[14px] leading-[1.35] font-normal text-[#1E293B] focus:text-[#0F172A] focus:outline-none transition-colors ${
                    isOver
                      ? "border-[#1CB0F6] bg-[#EFF6FF]/60"
                      : overLimit
                        ? "border-[#FF9600] text-[#B45309]"
                        : "border-[#94A3B8] focus:border-[#1CB0F6]"
                  }`}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Draggable + Clickable Word Bank Chips (below summary box / diagram table) */}
      {wordBank.length > 0 && (
        <div className="duo-card-sm bg-[#F8FAFC] p-4 space-y-2.5">
          <p className="text-[12.5px] font-medium text-[#475569]">
            Drag an answer into a blank, or click an answer then click a blank to place it.
          </p>
          <div className="flex flex-wrap gap-2.5">
            {wordBank.map((label, i) => {
              const clean = cleanChipLabel(label);
              const isUsed = usedWords.has(clean.toLowerCase()) || usedWords.has(label.trim().toLowerCase());
              const isPicked = selectedChip === clean;
              return (
                <button
                  key={`${label}-${i}`}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(WORD_BANK_MIME, clean);
                    e.dataTransfer.setData("text/plain", clean);
                    e.dataTransfer.effectAllowed = "copyMove";
                  }}
                  onClick={() => handleWordChipClick(label)}
                  className={`inline-flex min-h-[38px] cursor-grab active:cursor-grabbing items-center px-3 py-2 text-[13.5px] font-semibold leading-[20px] ${
                    isPicked
                      ? "duo-chip-active"
                      : isUsed
                        ? "rounded-[12px] border-2 border-dashed border-[#CBD5E1] bg-white/80 text-[#64748B] transition-colors hover:border-[#94A3B8] hover:text-[#334155]"
                        : "duo-chip text-[#1E293B]"
                  }`}
                >
                  {clean}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
