"use client";

import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import BookmarkButton from "@/components/BookmarkButton";
import { RagFeedbackCard } from "@/components/rag/RagFeedbackCard";
import { WordDiff } from "@/app/attempts/[attemptId]/components/WordDiff";
import { getMeta } from "@/app/admin/_lib/questionTypeRegistry";
import type { RagFeedbackEnvelope } from "@/types/rag";
import type { AnswerMap, InternalDeliveryQuestion, InternalDeliveryQuestionGroup } from "../types";
import { QuestionRenderer } from "./QuestionRenderer";
import { parsePromptBlocks, renderInlineEmphasis } from "./cards/CompletionCard";
import {
  COMPLETION_ANSWER_TYPES,
  MATCHING_ANSWER_TYPES,
  OPTION_ANSWER_TYPES,
  decodeAnswer,
  encodeAnswer,
  getBlankKeys,
  getTargetKeys,
  hasAnswer,
} from "../contract";
import {
  countAnswerWords,
  extractMatchingIntro,
  extractWordLimit,
  hasInlineCompletionPrompt,
  normalizePromptNewlines,
  parseOptionLabel,
  splitCompletionDirective,
} from "../questionFormatting";

export type ReviewResult = {
  questionId: string;
  isCorrect: boolean | null;
  correctAnswer?: string;
  explanation?: string;
  ragFeedback?: RagFeedbackEnvelope;
};

const GROUP_MCQ_DRAG_MIME = "application/x-langfens-group-mcq";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const comparableText = (text: string) =>
  normalizePromptNewlines(text).replace(/\*\*/g, "").replace(/\s+/g, " ");

function formatInstructionMarkdown(text: string): string {
  // Preserve intentional single newlines on prose lines without breaking markdown lists
  const emphasized = emphasizeIeltsInstruction(text);
  const lines = emphasized.split("\n");
  return lines
    .map((line, i) => {
      const next = lines[i + 1];
      const curTrim = line.trim();
      const nextTrim = (next ?? "").trim();
      const isListOrBlank =
        !curTrim ||
        !nextTrim ||
        /^[-*+•]\s+/.test(curTrim) ||
        /^\d+[.)]\s+/.test(curTrim) ||
        /^[-*+•]\s+/.test(nextTrim) ||
        /^\d+[.)]\s+/.test(nextTrim);
      return isListOrBlank ? line : `${line}  `;
    })
    .join("\n");
}

function emphasizeIeltsInstruction(text: string): string {
  // Bold standard IELTS constraint tokens when not already bolded in markdown
  return text
    .replace(
      /(?<!\*\*)\b(NO\s+MORE\s+THAN\s+(?:ONE|TWO|THREE|FOUR|FIVE|\d+)\s+WORDS?(?:\s+AND\/OR\s+A\s+NUMBER)?|ONE\s+WORD(?:\s+ONLY|\s+AND\/OR\s+A\s+NUMBER)?)\b(?!\*\*)/g,
      "**$1**"
    )
    .replace(
      /(?<!\*\*)\b(TRUE|FALSE|NOT GIVEN|YES|NO)\b(?!\*\*)/g,
      "**$1**"
    )
    .replace(
      /(?<!\*\*)\b([A-Z](?:\s*,\s*[A-Z]){2,}\s+or\s+[A-Z]|[A-Z][–-][A-Z])\b(?!\*\*)/g,
      "**$1**"
    );
}

function stripLeadingNumber(prompt: string, number: number): string {
  return prompt.replace(new RegExp(`^${number}[.)][ \\t]+`), "");
}

function getSharedMcqMode(
  qs: InternalDeliveryQuestion[]
): "matrix" | "chip-bank" | null {
  if (qs.length < 2) return null;
  const first = qs[0];
  if (first.type !== "MULTIPLE_CHOICE_SINGLE" || first.imageUrl) return null;
  const opts = first.options ?? [];
  if (opts.length < 2 || opts.length > 10) return null;
  if (opts.some((o) => Boolean(o.imageUrl))) return null;

  const signature = opts.map((o) => o.contentMd.trim().toLowerCase()).join("||");
  for (let i = 1; i < qs.length; i++) {
    const q = qs[i];
    if (q.type !== "MULTIPLE_CHOICE_SINGLE" || q.imageUrl) return null;
    if ((q.options?.length ?? 0) !== opts.length) return null;
    if (q.options?.some((o) => Boolean(o.imageUrl))) return null;
    const sig = q.options.map((o) => o.contentMd.trim().toLowerCase()).join("||");
    if (sig !== signature) return null;
  }

  const parsed = opts.map((o, i) => parseOptionLabel(o.contentMd, i));
  const isShortParagraphOrLetter = parsed.every(
    (p) =>
      p.body.trim().length <= 12 ||
      /^(?:Paragraph|Section|Part|Passage|Text|Speaker|Person|Option)\s+[A-Z0-9]{1,3}$/i.test(
        p.body.trim()
      )
  );
  if (isShortParagraphOrLetter && opts.length >= 3) return "matrix";

  const maxBodyLen = parsed.reduce((m, p) => Math.max(m, p.body.trim().length), 0);
  if (maxBodyLen > 0 && maxBodyLen <= 90) return "chip-bank";

  return null;
}

interface ParsedSingleRowTable {
  headers: string[];
  row: string[];
  blankCellIdx: number;
}

function parseSingleRowTableQuestion(q: InternalDeliveryQuestion): ParsedSingleRowTable | null {
  if (q.type !== "TABLE_COMPLETION" || q.imageUrl || (q.wordList?.length ?? 0) > 0) return null;
  const { body } = splitCompletionDirective(q.promptMd);
  const blocks = parsePromptBlocks(body);
  if (blocks.length !== 1 || blocks[0].kind !== "table") return null;
  const table = blocks[0];
  if (table.rows.length !== 1) return null;
  const row = table.rows[0];
  const keys = getBlankKeys(q);
  if (keys.length === 0) return null;

  // Ensure every blank lies within one cell so a single <fieldset> wraps cleanly inside that <td>
  let blankCellIdx = -1;
  for (let c = 0; c < row.length; c++) {
    if (/\[\d+\]/.test(row[c])) {
      if (blankCellIdx !== -1) return null;
      blankCellIdx = c;
    }
  }
  if (blankCellIdx === -1) return null;
  for (const k of keys) {
    if (!row[blankCellIdx].includes(`[${k}]`)) return null;
  }

  return { headers: table.headers, row, blankCellIdx };
}

type VisualRun =
  | { kind: "single"; q: InternalDeliveryQuestion }
  | { kind: "mcq-matrix"; qs: InternalDeliveryQuestion[] }
  | { kind: "mcq-chip-bank"; qs: InternalDeliveryQuestion[] }
  | { kind: "table-group"; headers: string[]; items: Array<{ q: InternalDeliveryQuestion; parsed: ParsedSingleRowTable }> }
  | { kind: "completion-group"; completionType: string; qs: InternalDeliveryQuestion[] }
  | { kind: "short-answer-group"; qs: InternalDeliveryQuestion[] };

function partitionVisualRuns(
  questions: InternalDeliveryQuestion[],
  groupKeyByQuestionId: Map<string, string>,
  enableGroupMerging: boolean
): VisualRun[] {
  if (!enableGroupMerging) {
    return questions.map((q) => ({ kind: "single", q }));
  }

  const runs: VisualRun[] = [];
  let i = 0;

  while (i < questions.length) {
    const q = questions[i];
    const gKey = q.id ? groupKeyByQuestionId.get(q.id) ?? "__none__" : "__none__";

    // Collect contiguous questions in the SAME group with the SAME type
    let end = i + 1;
    while (end < questions.length) {
      const next = questions[end];
      const nextGKey = next.id ? groupKeyByQuestionId.get(next.id) ?? "__none__" : "__none__";
      if (nextGKey !== gKey || next.type !== q.type) break;
      end++;
    }
    const slice = questions.slice(i, end);

    // 1. Consecutive MULTIPLE_CHOICE_SINGLE sharing identical option pool
    if (q.type === "MULTIPLE_CHOICE_SINGLE" && slice.length >= 2) {
      const mode = getSharedMcqMode(slice);
      if (mode === "matrix") {
        runs.push({ kind: "mcq-matrix", qs: slice });
        i = end;
        continue;
      }
      if (mode === "chip-bank") {
        runs.push({ kind: "mcq-chip-bank", qs: slice });
        i = end;
        continue;
      }
    }

    // 2. Consecutive single-row TABLE_COMPLETION sharing identical headers
    if (q.type === "TABLE_COMPLETION" && slice.length >= 2) {
      const parsedItems = slice.map((item) => ({
        q: item,
        parsed: parseSingleRowTableQuestion(item),
      }));
      const firstHeaders = parsedItems[0].parsed?.headers;
      const allValid =
        Boolean(firstHeaders) &&
        parsedItems.every(
          (item) =>
            item.parsed !== null &&
            item.parsed.headers.join("||").toLowerCase() ===
              firstHeaders!.join("||").toLowerCase()
        );
      if (allValid && firstHeaders) {
        runs.push({
          kind: "table-group",
          headers: firstHeaders,
          items: parsedItems as Array<{ q: InternalDeliveryQuestion; parsed: ParsedSingleRowTable }>,
        });
        i = end;
        continue;
      }
    }

    // 3. Consecutive inline SUMMARY_COMPLETION / SENTENCE_COMPLETION / NOTE_COMPLETION / FORM_COMPLETION
    if (
      slice.length >= 2 &&
      (q.type === "SUMMARY_COMPLETION" ||
        q.type === "SENTENCE_COMPLETION" ||
        q.type === "NOTE_COMPLETION" ||
        q.type === "FORM_COMPLETION") &&
      slice.every(
        (item) =>
          !item.imageUrl &&
          !(item.wordList && item.wordList.length > 0) &&
          hasInlineCompletionPrompt(item)
      )
    ) {
      runs.push({ kind: "completion-group", completionType: q.type, qs: slice });
      i = end;
      continue;
    }

    // 4. Consecutive same-group SHORT_ANSWER
    if (q.type === "SHORT_ANSWER" && slice.length >= 2) {
      runs.push({ kind: "short-answer-group", qs: slice });
      i = end;
      continue;
    }

    // Fallback: emit individually
    for (const item of slice) {
      runs.push({ kind: "single", q: item });
    }
    i = end;
  }

  return runs;
}

const QuestionPanel = memo(function QuestionPanel({
  questions,
  attemptId,
  skill,
  initialAnswers,
  answers: controlledAnswers,
  onAnswersChange,
  questionGroups,
  sectionInstructions,
  isReviewMode = false,
  reviewData = [],
  selectedHeadingChip,
  onSelectHeadingChip,
  hasPassageHeadingSlots = false,
}: {
  questions: InternalDeliveryQuestion[];
  attemptId: string;
  skill?: string;
  initialAnswers?: AnswerMap;
  answers?: AnswerMap;
  onAnswersChange?: (answers: AnswerMap) => void;
  questionGroups?: InternalDeliveryQuestionGroup[] | null;
  sectionInstructions?: string | null;
  isReviewMode?: boolean;
  reviewData?: ReviewResult[];
  selectedHeadingChip?: string | null;
  onSelectHeadingChip?: (choiceKey: string | null) => void;
  hasPassageHeadingSlots?: boolean;
}) {
  const [localAnswers, setLocalAnswers] = useState<AnswerMap>(initialAnswers ?? {});
  const [pickedChipByRun, setPickedChipByRun] = useState<Record<string, number | null>>({});
  const [dragOverQuestionId, setDragOverQuestionId] = useState<string | null>(null);

  const answers = controlledAnswers ?? localAnswers;
  const answersRef = useRef(answers);
  answersRef.current = answers;

  useEffect(() => {
    if (initialAnswers) setLocalAnswers(initialAnswers);
  }, [initialAnswers]);

  const handleAnswer = (id: string, value: string) => {
    if (isReviewMode) return;
    const next = { ...answersRef.current, [id]: value };
    answersRef.current = next;
    if (!controlledAnswers) setLocalAnswers(next);
    onAnswersChange?.(next);
  };

  const reviewMap = new Map(reviewData.map((r) => [r.questionId, r]));
  const visibleIds = new Set(questions.map((q) => q.id));

  const groupStartByQuestionId = new Map<
    string,
    { instruction: string; startIdx?: number; endIdx?: number }
  >();
  const groupInstructions = new Map<string, string>();
  const groupKeyByQuestionId = new Map<string, string>();

  for (const [gIdx, group] of (questionGroups ?? []).entries()) {
    const instruction = normalizePromptNewlines(group.instructionMd ?? "");
    const visibleGroupQs = (group.questions ?? []).filter(
      (q) => q.id && visibleIds.has(q.id)
    );
    const first = visibleGroupQs[0];
    const gKey = group.id || `grp-${gIdx}`;

    if (first?.id && (instruction || visibleGroupQs.length > 1)) {
      let startNum = first.displayIdx ?? first.idx ?? group.startIdx;
      const last = visibleGroupQs[visibleGroupQs.length - 1];
      let endNum = last?.displayIdx ?? last?.idx ?? group.endIdx;
      // Composite single question holding multiple numbered items (e.g. matchPairs 14..17 or blanks 21..23)
      if (visibleGroupQs.length === 1) {
        const subKeys = [
          ...Object.keys(first.matchPairs ?? {}),
          ...Object.keys(first.blankAcceptTexts ?? {}),
        ]
          .map((k) => Number(k))
          .filter((n) => Number.isInteger(n) && n > 0)
          .sort((a, b) => a - b);
        if (subKeys.length > 1) {
          startNum = subKeys[0];
          endNum = subKeys[subKeys.length - 1];
        }
      }
      groupStartByQuestionId.set(first.id, {
        instruction,
        startIdx: startNum,
        endIdx: endNum,
      });
    }

    for (const question of visibleGroupQs) {
      if (!question.id) continue;
      if (instruction) groupInstructions.set(question.id, instruction);
      groupKeyByQuestionId.set(question.id, gKey);
    }
  }

  const sectionText = normalizePromptNewlines(sectionInstructions ?? "");
  const showSectionInstructions =
    sectionText &&
    !Array.from(groupInstructions.values()).some(
      (text) => comparableText(text) === comparableText(sectionText)
    );

  const isFlatTestMode = !isReviewMode && skill !== "grammar";

  const visualRuns = useMemo(
    () => partitionVisualRuns(questions, groupKeyByQuestionId, isFlatTestMode),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questions, questionGroups, isFlatTestMode]
  );

  const renderGroupHeader = (firstQuestionId?: string, fallbackNumber?: number, showDivider = false) => {
    if (!firstQuestionId) return null;
    const banner = groupStartByQuestionId.get(firstQuestionId);
    if (!banner) return null;
    const rangeLabel =
      banner.startIdx !== undefined &&
      banner.endIdx !== undefined &&
      banner.startIdx !== banner.endIdx
        ? `Questions ${banner.startIdx} - ${banner.endIdx}`
        : `Question ${banner.startIdx ?? fallbackNumber}`;
    const instructionBody = banner.instruction
      .replace(/^#{0,6}\s*\*{0,2}Questions?\s+\d+(?:\s*[–—-]\s*\d+)?\*{0,2}\s*(?:\n+|$)/i, "")
      .trim();

    return (
      <div className={`!mb-4 ${showDivider ? "border-t-2 border-[#F1F5F9] pt-6" : ""}`}>
        <h3 className="mb-2 text-[17px] font-extrabold tracking-[-0.01em] text-[#0F172A]">
          {rangeLabel}
        </h3>
        {instructionBody && (
          <div className="prose prose-sm max-w-none text-[13.5px] leading-[1.6] text-[#334155]">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {formatInstructionMarkdown(instructionBody)}
            </ReactMarkdown>
          </div>
        )}
      </div>
    );
  };

  const cleanPromptForQuestion = (q: InternalDeliveryQuestion) => {
    const number = q.displayIdx ?? q.idx;
    let prompt = normalizePromptNewlines(q.promptMd ?? "");
    if (!MATCHING_ANSWER_TYPES.has(q.type)) {
      prompt = stripLeadingNumber(prompt, number);
    }
    const instruction = q.id ? groupInstructions.get(q.id) : undefined;
    const separator = prompt.indexOf("\n\n");
    if (
      instruction &&
      separator >= 0 &&
      comparableText(prompt.slice(0, separator)) === comparableText(instruction)
    ) {
      prompt = prompt.slice(separator + 2);
    }
    return prompt;
  };

  return (
    <div className="flex min-h-0 flex-col space-y-7 text-[#0F172A]">
      {showSectionInstructions && (
        <div className="rounded-[16px] border-2 border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-[13px] font-semibold leading-[1.55] text-[#1E40AF] shadow-[0_3px_0_#DBEAFE] text-pretty">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{sectionText}</ReactMarkdown>
        </div>
      )}

      {visualRuns.map((run, runIndex) => {
        // ============================================================
        // RUN A: A–H Radio Matrix for grouped short-option MCQ
        // ============================================================
        if (run.kind === "mcq-matrix") {
          const first = run.qs[0];
          const cols = (first.options ?? []).map((opt, idx) =>
            parseOptionLabel(opt.contentMd, idx)
          );
          const gridColsStyle = {
            gridTemplateColumns: `minmax(240px, 1fr) repeat(${cols.length}, 44px)`,
          };

          return (
            <section key={`run-matrix-${first.id ?? runIndex}`} className="space-y-0">
              {renderGroupHeader(first.id, first.displayIdx ?? first.idx, runIndex > 0)}

              <div className="duo-card-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <div className="w-full" style={{ minWidth: `${240 + cols.length * 44}px` }}>
                    {/* Matrix Column Header */}
                    <div
                      className="grid border-b-2 border-[#E2E8F0] bg-[#F8FAFC]"
                      style={gridColsStyle}
                    >
                      <div className="border-r border-[#E2E8F0] px-3.5 py-2.5" />
                      {cols.map((col, cIdx) => (
                        <div
                          key={cIdx}
                          className="flex items-center justify-center border-r border-[#E2E8F0] last:border-r-0 py-2.5 text-[13px] font-bold text-[#334155]"
                        >
                          {col.badge}
                        </div>
                      ))}
                    </div>

                    {/* Matrix Rows (each question retains #q-N + own <fieldset> + own option UUIDs) */}
                    <div className="divide-y divide-[#E2E8F0]">
                      {run.qs.map((q) => {
                        const id = q.id!;
                        const num = q.displayIdx ?? q.idx;
                        const prompt = cleanPromptForQuestion(q);
                        const value = decodeAnswer({ textAnswer: answers[id] ?? "" }, q);
                        const selectedList = Array.isArray(value)
                          ? value.map(String)
                          : typeof value === "string" && value
                            ? [value]
                            : [];

                        return (
                          <div key={id} id={`q-${num}`} className="scroll-mt-24">
                            <fieldset disabled={isReviewMode} className="min-w-0 border-0 p-0 m-0">
                              <div
                                className="grid items-stretch hover:bg-[#F8FAFC]"
                                style={gridColsStyle}
                              >
                                <div className="flex items-start justify-between gap-2 border-r border-[#E2E8F0] px-3.5 py-3">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[12px] font-bold leading-none tabular-nums text-[#1D4ED8]">
                                      {num}
                                    </span>
                                    <span className="pt-[1.5px] text-[14px] leading-[22px] text-[#1E293B]">
                                      {prompt}
                                    </span>
                                  </div>
                                </div>

                                {(q.options ?? []).map((opt) => {
                                  const isSelected = selectedList.some((s) => {
                                    const str = s.trim().toLowerCase();
                                    return (
                                      (opt.id && str === opt.id.toLowerCase()) ||
                                      (opt.contentMd && str === opt.contentMd.trim().toLowerCase())
                                    );
                                  });

                                  return (
                                    <div
                                      key={opt.id || opt.idx}
                                      className="flex items-center justify-center border-r border-[#E2E8F0] last:border-r-0 py-3"
                                    >
                                      <button
                                        type="button"
                                        aria-pressed={isSelected}
                                        aria-label={opt.contentMd || `Option ${opt.idx}`}
                                        onClick={() =>
                                          handleAnswer(id, encodeAnswer(opt.id || opt.contentMd))
                                        }
                                        className="group flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#EFF6FF]"
                                      >
                                        <span className="sr-only">{opt.contentMd}</span>
                                        <span
                                          aria-hidden="true"
                                          className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 transition-colors ${
                                            isSelected
                                              ? "border-[#1CB0F6] bg-white"
                                              : "border-[#CBD5E1] bg-white group-hover:border-[#38BDF8]"
                                          }`}
                                        >
                                          {isSelected && (
                                            <span className="h-[8px] w-[8px] rounded-full bg-[#2563EB]" />
                                          )}
                                        </span>
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </fieldset>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        }

        // ============================================================
        // RUN B: Drop-Slot + Shared Chip Bank for grouped named-pool MCQ
        // ============================================================
        if (run.kind === "mcq-chip-bank") {
          const first = run.qs[0];
          const runKey = `bank-${first.id ?? runIndex}`;
          const sharedChoices = (first.options ?? []).map((opt, idx) =>
            parseOptionLabel(opt.contentMd, idx)
          );
          const pickedIdx = pickedChipByRun[runKey] ?? null;
          const setPickedIdx = (idx: number | null) =>
            setPickedChipByRun((prev) => ({ ...prev, [runKey]: idx }));

          const usedIndices = new Set<number>();
          for (const q of run.qs) {
            const val = decodeAnswer({ textAnswer: answers[q.id!] ?? "" }, q);
            const sel = Array.isArray(val) ? val[0] : typeof val === "string" ? val : "";
            if (!sel) continue;
            const foundIdx = (q.options ?? []).findIndex(
              (o) =>
                (o.id && o.id.toLowerCase() === sel.toLowerCase()) ||
                o.contentMd.trim().toLowerCase() === sel.trim().toLowerCase()
            );
            if (foundIdx >= 0) usedIndices.add(foundIdx);
          }

          return (
            <section key={runKey} className="space-y-0">
              {renderGroupHeader(first.id, first.displayIdx ?? first.idx, runIndex > 0)}

              <div className="space-y-3">
                {run.qs.map((q) => {
                  const id = q.id!;
                  const num = q.displayIdx ?? q.idx;
                  const prompt = cleanPromptForQuestion(q);
                  const val = decodeAnswer({ textAnswer: answers[id] ?? "" }, q);
                  const selectedList = Array.isArray(val)
                    ? val.map(String)
                    : typeof val === "string" && val
                      ? [val]
                      : [];
                  const matchedIdx = (q.options ?? []).findIndex((opt) =>
                    selectedList.some((s) => {
                      const str = s.trim().toLowerCase();
                      return (
                        (opt.id && str === opt.id.toLowerCase()) ||
                        (opt.contentMd && str === opt.contentMd.trim().toLowerCase())
                      );
                    })
                  );
                  const matchedLabel =
                    matchedIdx >= 0 ? sharedChoices[matchedIdx]?.body : undefined;
                  const isOver = dragOverQuestionId === id;

                  const assignByIndex = (colIdx: number) => {
                    const targetOpt = q.options?.[colIdx];
                    if (!targetOpt) return;
                    handleAnswer(id, encodeAnswer(targetOpt.id || targetOpt.contentMd));
                  };

                  return (
                    <div key={id} id={`q-${num}`} className="scroll-mt-24">
                      <fieldset disabled={isReviewMode} className="min-w-0 border-0 p-0 m-0">
                        {/* Accessible exact option buttons for keyboard & contract parity */}
                        <div className="sr-only">
                          {(q.options ?? []).map((opt, idx) => (
                            <button
                              key={opt.id || opt.idx}
                              type="button"
                              aria-pressed={matchedIdx === idx}
                              aria-label={opt.contentMd || `Option ${opt.idx}`}
                              onClick={() => assignByIndex(idx)}
                            >
                              {opt.contentMd}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              if (pickedIdx !== null) {
                                assignByIndex(pickedIdx);
                                setPickedIdx(null);
                              }
                            }}
                            onKeyDown={(e) => {
                              if ((e.key === "Enter" || e.key === " ") && pickedIdx !== null) {
                                e.preventDefault();
                                assignByIndex(pickedIdx);
                                setPickedIdx(null);
                              }
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDragOverQuestionId(id);
                            }}
                            onDragLeave={() =>
                              setDragOverQuestionId((cur) => (cur === id ? null : cur))
                            }
                            onDrop={(e) => {
                              e.preventDefault();
                              setDragOverQuestionId(null);
                              const raw = e.dataTransfer.getData(GROUP_MCQ_DRAG_MIME);
                              const idx = Number(raw);
                              if (Number.isInteger(idx) && idx >= 0) {
                                assignByIndex(idx);
                              }
                            }}
                            className={`flex min-h-[40px] w-full sm:w-[224px] shrink-0 cursor-pointer items-center rounded-[12px] px-3 py-1.5 text-[13.5px] transition-all ${
                              isOver
                                ? "justify-center border-2 border-[#1CB0F6] bg-[#EFF6FF] shadow-[0_2px_0_#BAE6FD] ring-2 ring-[#1CB0F6]/20"
                                : matchedLabel
                                  ? "justify-between border-2 border-[#1CB0F6] bg-[#EFF6FF] font-semibold text-[#0F172A] shadow-[0_2px_0_#BAE6FD]"
                                  : "justify-center border-2 border-dashed border-[#93C5FD] bg-[#F8FAFC] font-bold tabular-nums text-[#1D4ED8] hover:border-[#38BDF8] hover:bg-[#F0F9FF]"
                            }`}
                          >
                            {matchedLabel ? (
                              <>
                                <span className="flex min-w-0 items-start gap-2 text-left leading-[20px]">
                                  <span className="inline-flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-[#2563EB] px-0 pt-[1px] text-[11px] font-bold leading-none tabular-nums text-white">
                                    {num}
                                  </span>
                                  <span className="break-words">{matchedLabel}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAnswer(id, "");
                                  }}
                                  aria-label={`Clear question ${num}`}
                                  className="ml-2 inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-[#BFDBFE] bg-white leading-none text-[#475569] hover:border-[#93C5FD] hover:text-[#0F172A]"
                                >
                                  <svg aria-hidden="true" className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                              </>
                            ) : (
                              <span className="inline-flex items-center justify-center leading-none pt-[1px] tabular-nums">{num}</span>
                            )}
                          </div>

                          <span className="min-w-0 flex-1 text-[14px] leading-[1.55] text-[#1E293B] sm:pt-[8px]">
                            {prompt}
                          </span>
                        </div>
                      </fieldset>
                    </div>
                  );
                })}
              </div>

              {/* Shared Chip Bank (NO aria-pressed on helper bank chips) */}
              <div className="mt-4 duo-card-sm bg-[#F8FAFC] p-4 space-y-2.5">
                <p className="text-[12.5px] font-medium text-[#475569]">
                  Drag an answer into a blank, or click an answer then click a blank to place it.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {sharedChoices.map((choice, cIdx) => {
                    const isPicked = pickedIdx === cIdx;
                    const isUsed = usedIndices.has(cIdx);
                    return (
                      <button
                        key={`${choice.badge}-${cIdx}`}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(GROUP_MCQ_DRAG_MIME, String(cIdx));
                          e.dataTransfer.setData("text/plain", choice.body);
                          e.dataTransfer.effectAllowed = "copyMove";
                        }}
                        onClick={() => setPickedIdx(isPicked ? null : cIdx)}
                        className={`inline-flex min-h-[38px] w-fit max-w-full cursor-grab active:cursor-grabbing items-center px-3 py-2 text-left text-[13.5px] font-semibold leading-[20px] ${
                          isPicked
                            ? "duo-chip-active"
                            : isUsed
                              ? "rounded-[12px] border-2 border-dashed border-[#CBD5E1] bg-white/80 text-[#64748B] transition-colors hover:border-[#94A3B8] hover:text-[#334155]"
                              : "duo-chip text-[#1E293B]"
                        }`}
                      >
                        {choice.body}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        }

        // ============================================================
        // RUN C: Merged Unified IELTS Table for consecutive TABLE_COMPLETION
        // ============================================================
        if (run.kind === "table-group") {
          const first = run.items[0].q;
          const groupInstr = first.id ? groupInstructions.get(first.id) : undefined;
          const wordLimit = extractWordLimit(groupInstr) ?? extractWordLimit(first.promptMd);

          return (
            <section key={`run-table-${first.id ?? runIndex}`} className="space-y-0">
              {renderGroupHeader(first.id, first.displayIdx ?? first.idx, runIndex > 0)}

              <div className="duo-card rounded-[18px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[13.5px]">
                    <thead>
                      <tr className="border-b-2 border-[#E2E8F0] bg-[#F8FAFC]">
                        {run.headers.map((header, hIdx) => (
                          <th
                            key={hIdx}
                            className="border-r border-[#E2E8F0] last:border-r-0 px-3.5 py-2.5 text-[13px] font-bold text-[#334155]"
                          >
                            {renderInlineEmphasis(header, `tgh-${runIndex}-${hIdx}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {run.items.map(({ q, parsed }) => {
                        const id = q.id!;
                        const num = q.displayIdx ?? q.idx;
                        const blankKeys = getBlankKeys(q);
                        const localBlank = blankKeys.length === 1 && blankKeys[0] === "1";
                        const decoded = decodeAnswer({ textAnswer: answers[id] ?? "" }, q);
                        const userDict: Record<string, string> =
                          decoded && typeof decoded === "object" && !Array.isArray(decoded)
                            ? (decoded as Record<string, string>)
                            : typeof decoded === "string" && blankKeys[0]
                              ? { [blankKeys[0]]: decoded }
                              : {};

                        return (
                          <tr key={id} id={`q-${num}`} className="scroll-mt-24 bg-white">
                            {parsed.row.map((cell, cIdx) => {
                              if (cIdx !== parsed.blankCellIdx) {
                                return (
                                  <td
                                    key={cIdx}
                                    className={`border-r border-[#E2E8F0] last:border-r-0 px-3.5 py-3 align-top leading-[1.7] ${
                                      cIdx === 0 ? "w-[24%] font-semibold text-[#0F172A]" : "text-[#1E293B]"
                                    }`}
                                  >
                                    {renderInlineEmphasis(cell, `tgc-${id}-${cIdx}`)}
                                  </td>
                                );
                              }

                              const tokens = cell.split(/(\[\d+\])/g);
                              return (
                                <td
                                  key={cIdx}
                                  className={`border-r border-[#E2E8F0] last:border-r-0 px-3.5 py-3 align-top leading-[1.7] ${
                                    cIdx === 0 ? "w-[24%] font-semibold text-[#0F172A]" : "text-[#1E293B]"
                                  }`}
                                >
                                  <fieldset disabled={isReviewMode} className="min-w-0 border-0 p-0 m-0">
                                    {tokens.map((tok, tIdx) => {
                                      const m = tok.match(/^\[(\d+)\]$/);
                                      if (!m) {
                                        return (
                                          <React.Fragment key={tIdx}>
                                            {renderInlineEmphasis(tok, `tgb-${id}-${tIdx}`)}
                                          </React.Fragment>
                                        );
                                      }
                                      const bKey = m[1];
                                      const displayNum = localBlank ? num : bKey;
                                      const val = userDict[bKey] || "";
                                      const overLimit =
                                        wordLimit !== null &&
                                        countAnswerWords(val) > wordLimit.maxWords;
                                      const widthCh = Math.min(20, Math.max(10, val.length + 3));
                                      const prevTok = tokens[tIdx - 1] ?? "";
                                      const nextTok = tokens[tIdx + 1] ?? "";
                                      const tightLeft =
                                        tIdx === 0 || /\s$/.test(prevTok) || /[(\[{"']$/.test(prevTok);
                                      const tightRight = /^[.,;:!?)\]}]/.test(nextTok);

                                      return (
                                        <span
                                          key={`b-${bKey}-${tIdx}`}
                                          className={`${tightLeft ? "ml-0" : "ml-1"} ${tightRight ? "mr-0" : "mr-1"} inline-flex max-w-full items-baseline align-baseline gap-1.5`}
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
                                            onChange={(e) =>
                                              handleAnswer(
                                                id,
                                                encodeAnswer({ ...userDict, [bKey]: e.target.value })
                                              )
                                            }
                                            style={{ width: `${widthCh}ch` }}
                                            className={`min-w-[96px] max-w-full border-0 border-b-2 bg-transparent px-1.5 py-0 pb-0 text-[length:inherit] leading-[1.35] font-normal text-[#1E293B] focus:text-[#0F172A] focus:outline-none transition-colors ${
                                              overLimit
                                                ? "border-[#FF9600] text-[#B45309]"
                                                : "border-[#94A3B8] focus:border-[#1CB0F6]"
                                            }`}
                                          />
                                        </span>
                                      );
                                    })}
                                  </fieldset>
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
            </section>
          );
        }

        // ============================================================
        // RUN D: Grouped Completion — Open Bullets for SENTENCE_COMPLETION, Rounded Card for SUMMARY/NOTE/FORM
        // ============================================================
        if (run.kind === "completion-group") {
          const first = run.qs[0];
          const isSentence = run.completionType === "SENTENCE_COMPLETION";
          const isSummaryProse = run.completionType === "SUMMARY_COMPLETION";
          const groupInstr = first.id ? groupInstructions.get(first.id) : undefined;

          if (isSummaryProse) {
            return (
              <section key={`run-comp-${first.id ?? runIndex}`} className="space-y-0">
                {renderGroupHeader(first.id, first.displayIdx ?? first.idx, runIndex > 0)}

                <fieldset disabled={isReviewMode} className="min-w-0 border-0 p-0 m-0">
                  <div className="duo-card rounded-[18px] px-5 py-4 text-[14px] leading-[2.1] text-[#1E293B]">
                    {run.qs.map((q) => {
                      const id = q.id!;
                      const num = q.displayIdx ?? q.idx;
                      const value = decodeAnswer({ textAnswer: answers[id] ?? "" }, q);
                      return (
                        <span key={id} id={`q-${num}`} className="inline scroll-mt-24">
                          <QuestionRenderer
                            question={q}
                            value={value}
                            readOnly={isReviewMode}
                            instructionMd={groupInstr}
                            bareCompletionFrame
                            inlineCompletionProse
                            hideCompletionWordLimit
                            onChange={(next) => handleAnswer(id, encodeAnswer(next))}
                          />
                        </span>
                      );
                    })}
                  </div>
                </fieldset>
              </section>
            );
          }

          return (
            <section key={`run-comp-${first.id ?? runIndex}`} className="space-y-0">
              {renderGroupHeader(first.id, first.displayIdx ?? first.idx, runIndex > 0)}

              <div
                className={
                  isSentence
                    ? "space-y-3"
                    : "duo-card rounded-[18px] px-5 py-4 space-y-2.5"
                }
              >
                {run.qs.map((q) => {
                  const id = q.id!;
                  const num = q.displayIdx ?? q.idx;
                  const value = decodeAnswer({ textAnswer: answers[id] ?? "" }, q);
                  return (
                    <div
                      key={id}
                      id={`q-${num}`}
                      className={`scroll-mt-24 ${isSentence ? "flex items-start gap-2.5" : ""}`}
                    >
                      {isSentence && (
                        <span
                          aria-hidden="true"
                          className="mt-[10.5px] h-[5px] w-[5px] shrink-0 rounded-full bg-[#64748B]"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <QuestionRenderer
                          question={q}
                          value={value}
                          readOnly={isReviewMode}
                          instructionMd={groupInstr}
                          bareCompletionFrame
                          hideCompletionWordLimit
                          onChange={(next) => handleAnswer(id, encodeAnswer(next))}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        // ============================================================
        // RUN D2: Grouped Short Answer — Single Left Circle Gutter + Aligned Underline Inputs
        // ============================================================
        if (run.kind === "short-answer-group") {
          const first = run.qs[0];
          const groupInstr = first.id ? groupInstructions.get(first.id) : undefined;

          return (
            <section key={`run-sa-${first.id ?? runIndex}`} className="space-y-0">
              {renderGroupHeader(first.id, first.displayIdx ?? first.idx, runIndex > 0)}

              <div className="space-y-4">
                {run.qs.map((q) => {
                  const id = q.id!;
                  const num = q.displayIdx ?? q.idx;
                  const prompt = cleanPromptForQuestion(q);
                  const value = decodeAnswer({ textAnswer: answers[id] ?? "" }, q);

                  return (
                    <div key={id} id={`q-${num}`} className="scroll-mt-24">
                      <div className="grid grid-cols-[24px_1fr] items-start gap-x-2.5">
                        <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[12px] font-bold leading-none tabular-nums text-[#1D4ED8]">
                          {num}
                        </span>
                        <div className="min-w-0">
                          {prompt && (
                            <div className="prose prose-sm max-w-none pt-[1.5px] text-[14px] leading-[22px] text-[#0F172A]">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>{prompt}</ReactMarkdown>
                            </div>
                          )}
                          <QuestionRenderer
                            question={q}
                            value={value}
                            readOnly={false}
                            instructionMd={groupInstr}
                            hideShortAnswerBadge
                            onChange={(next) => handleAnswer(id, encodeAnswer(next))}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }

        // ============================================================
        // RUN E: Individual Question (Flat test mode OR Review / Grammar)
        // ============================================================
        const q = run.q;
        if (!q.id) {
          return (
            <p
              role="alert"
              key={`missing-${runIndex}`}
              className="rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-3.5 text-sm font-bold text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
            >
              Question identity is missing. Please reload the exam.
            </p>
          );
        }

        const id = q.id;
        const number = q.displayIdx ?? q.idx;
        const prompt = cleanPromptForQuestion(q);
        const instruction = groupInstructions.get(id);
        const inlineCompletion = hasInlineCompletionPrompt(q);
        const matchingIntroRaw =
          MATCHING_ANSWER_TYPES.has(q.type) || q.type === "FLOW_CHART"
            ? extractMatchingIntro(prompt)
            : prompt;
        const instructionHasFlowChart = Boolean(
          instruction && /flow[\s-]?chart/i.test(instruction)
        );
        const matchingIntro =
          (MATCHING_ANSWER_TYPES.has(q.type) || q.type === "FLOW_CHART") && matchingIntroRaw
            ? matchingIntroRaw
                .split("\n")
                .filter((line) => {
                  const norm = comparableText(line);
                  if (!norm) return false;
                  if (q.type === "FLOW_CHART" && /\[\d+\]/.test(line)) return false;
                  if (
                    q.type === "FLOW_CHART" &&
                    instructionHasFlowChart &&
                    /^complete\s+the\b.*\bflow[\s-]?chart\b/i.test(norm)
                  ) {
                    return false;
                  }
                  return !instruction || !comparableText(instruction).includes(norm);
                })
                .join("\n")
                .trim()
            : matchingIntroRaw;
        const promptToRender = inlineCompletion ? "" : matchingIntro;

        const answer = answers[id] ?? "";
        const value = decodeAnswer({ textAnswer: answer }, q);
        const review = reviewMap.get(id);
        const answered = hasAnswer({ textAnswer: answer }, q);
        const status =
          review?.isCorrect === true
            ? "Correct"
            : !answered
              ? "Unanswered"
              : review?.isCorrect === false
                ? "Wrong"
                : "Not graded";

        const resolveOptionText = (optionId: string) => {
          const match = q.options?.find(
            (o) => o.id?.toLowerCase() === optionId.toLowerCase()
          );
          if (match?.contentMd) return match.contentMd;
          return UUID_RE.test(optionId.trim()) ? "" : optionId;
        };

        const formatFlowLabels = (labels: Record<string, unknown>) =>
          Object.entries(labels)
            .filter(
              ([, text]) => typeof text === "string" && text.trim().length > 0
            )
            .sort(([a], [b]) => {
              const na = Number(a);
              const nb = Number(b);
              if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
              return a.localeCompare(b);
            })
            .map(([key, text]) => `${key}. ${String(text).trim()}`)
            .join("\n");

        const resolveStepLabel = (stepKey: string) =>
          q.flowChartNodes?.find((n) => n.key === stepKey)?.label || stepKey;

        const flowLabels =
          value &&
          typeof value === "object" &&
          !Array.isArray(value) &&
          "labels" in value &&
          value.labels &&
          typeof value.labels === "object"
            ? (value.labels as Record<string, unknown>)
            : null;
        const formattedFlowLabels = flowLabels ? formatFlowLabels(flowLabels) : "";
        const hasFlowLabels =
          flowLabels !== null &&
          (formattedFlowLabels.length > 0 ||
            Object.keys(flowLabels).length > 0 ||
            getBlankKeys(q).length > 0);

        const userText = Array.isArray(value)
          ? q.type === "FLOW_CHART"
            ? value.map(resolveStepLabel).join(" → ")
            : value.map(resolveOptionText).filter(Boolean).join(", ")
          : typeof value === "string"
            ? resolveOptionText(value)
            : hasFlowLabels
              ? formattedFlowLabels
              : value &&
                  typeof value === "object" &&
                  "steps" in value &&
                  Array.isArray((value as { steps?: unknown }).steps)
                ? (value as { steps: string[] }).steps
                    .map(resolveStepLabel)
                    .join(" → ")
                : Object.entries(value)
                    .map(
                      ([key, text]) =>
                        `${key}. ${typeof text === "string" ? text : JSON.stringify(text)}`
                    )
                    .join("\n");

        // Flat test-taking layout
        if (isFlatTestMode) {
          // SHORT_ANSWER: single left circle gutter + aligned underline input
          if (q.type === "SHORT_ANSWER") {
            return (
              <React.Fragment key={id}>
                {renderGroupHeader(id, number, runIndex > 0)}
                <div id={`q-${number}`} className="scroll-mt-24">
                  <div className="grid grid-cols-[24px_1fr] items-start gap-x-2.5">
                    <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[12px] font-bold leading-none tabular-nums text-[#1D4ED8]">
                      {number}
                    </span>
                    <div className="min-w-0">
                      {promptToRender && (
                        <div className="prose prose-sm max-w-none pt-[1.5px] text-[14px] leading-[22px] text-[#0F172A]">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{promptToRender}</ReactMarkdown>
                        </div>
                      )}
                      <QuestionRenderer
                        question={q}
                        value={value}
                        readOnly={false}
                        instructionMd={instruction}
                        hideShortAnswerBadge
                        onChange={(next) => handleAnswer(id, encodeAnswer(next))}
                      />
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          }

          // Inline completion, Diagram/Map Label, Matching, or FlowChart: clean flat layout without redundant number header
          if (
            inlineCompletion ||
            q.type === "DIAGRAM_LABEL" ||
            q.type === "MAP_LABEL" ||
            MATCHING_ANSWER_TYPES.has(q.type) ||
            q.type === "FLOW_CHART"
          ) {
            const flowNodeBlanks =
              q.type === "FLOW_CHART" && Array.isArray(q.flowChartNodes)
                ? q.flowChartNodes.flatMap((n) =>
                    Array.from((n?.label ?? "").matchAll(/\[(\d+)\]/g), (m) => m[1])
                  )
                : [];
            const childOwnsAnchor =
              (MATCHING_ANSWER_TYPES.has(q.type) &&
                !(q.type === "MATCHING_HEADING" && hasPassageHeadingSlots) &&
                getTargetKeys(q).includes(String(number))) ||
              (q.type === "FLOW_CHART" &&
                (getBlankKeys(q).includes(String(number)) ||
                  flowNodeBlanks.includes(String(number))));
            const isSingleSentence = q.type === "SENTENCE_COMPLETION" && inlineCompletion;
            const hideWordLimit = Boolean(extractWordLimit(instruction));

            return (
              <React.Fragment key={id}>
                {renderGroupHeader(id, number, runIndex > 0)}
                <div
                  id={childOwnsAnchor ? undefined : `q-${number}`}
                  className="scroll-mt-24 space-y-3"
                >
                  {promptToRender && (
                    q.type === "FLOW_CHART" ? (
                      <div className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-[1px] inline-flex h-[24px] min-w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-1 pt-[1px] text-[11.5px] font-bold leading-none tabular-nums text-[#1D4ED8]"
                        >
                          {number}
                        </span>
                        <div className="prose prose-sm min-w-0 flex-1 max-w-none text-[14px] leading-[1.6] text-[#1E293B]">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{promptToRender}</ReactMarkdown>
                        </div>
                      </div>
                    ) : (
                      <div className="prose prose-sm max-w-none text-[14px] leading-[1.6] text-[#1E293B]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{promptToRender}</ReactMarkdown>
                      </div>
                    )
                  )}
                  {isSingleSentence ? (
                    <div className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-[10.5px] h-[5px] w-[5px] shrink-0 rounded-full bg-[#64748B]"
                      />
                      <div className="min-w-0 flex-1">
                        <QuestionRenderer
                          question={q}
                          value={value}
                          readOnly={false}
                          instructionMd={instruction}
                          hideCompletionWordLimit={hideWordLimit}
                          onChange={(next) => handleAnswer(id, encodeAnswer(next))}
                        />
                      </div>
                    </div>
                  ) : (
                    <QuestionRenderer
                      question={q}
                      value={value}
                      readOnly={false}
                      instructionMd={instruction}
                      hideCompletionWordLimit={hideWordLimit}
                      selectedHeadingChip={selectedHeadingChip}
                      onSelectHeadingChip={onSelectHeadingChip}
                      hasPassageHeadingSlots={hasPassageHeadingSlots}
                      onChange={(next) => handleAnswer(id, encodeAnswer(next))}
                    />
                  )}
                </div>
              </React.Fragment>
            );
          }

          // Standard TFNG / YNNG / MCQ: tactile circle badge + statement + Duolingo 3D choice tiles below
          return (
            <React.Fragment key={id}>
              {renderGroupHeader(id, number, runIndex > 0)}
              <div id={`q-${number}`} className="scroll-mt-24 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <span className="inline-flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-[12px] font-bold leading-none tabular-nums text-[#1D4ED8]">
                      {number}
                    </span>
                    {promptToRender && (
                      <div className="prose prose-sm min-w-0 flex-1 max-w-none pt-[1.5px] text-[14px] leading-[22px] text-[#0F172A]">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{promptToRender}</ReactMarkdown>
                      </div>
                    )}
                  </div>
                  <BookmarkButton
                    questionId={id}
                    attemptId={attemptId}
                    skill={skill}
                    questionContent={q.promptMd ?? ""}
                    questionType={q.type}
                    className="-my-[2px] -mr-1.5"
                  />
                </div>

                <div className={OPTION_ANSWER_TYPES.has(q.type) ? "pl-[34px]" : undefined}>
                  <QuestionRenderer
                    question={q}
                    value={value}
                    readOnly={false}
                    instructionMd={instruction}
                    onChange={(next) => handleAnswer(id, encodeAnswer(next))}
                  />
                </div>
              </div>
            </React.Fragment>
          );
        }

        // Review Mode or Grammar All-Questions Mode (structured Duolingo 3D card with feedback)
        const typeMeta = getMeta(q.type);
        const cardSurfaceClass = isReviewMode
          ? status === "Correct"
            ? "rounded-[20px] border-2 border-[#58CC02] bg-white shadow-[0_4px_0_#BBF7D0]"
            : status === "Wrong"
              ? "rounded-[20px] border-2 border-[#FCA5A5] bg-white shadow-[0_4px_0_#FECDD3]"
              : "duo-card"
          : answered
            ? "rounded-[20px] border-2 border-[#93C5FD] bg-white shadow-[0_4px_0_#DBEAFE]"
            : "duo-card";

        const statusBadgeClass =
          status === "Correct"
            ? "border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D]"
            : status === "Wrong"
              ? "border-2 border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
              : "border-2 border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]";

        const showWordDiff =
          isReviewMode &&
          status === "Wrong" &&
          Boolean(review?.correctAnswer) &&
          (q.type === "SHORT_ANSWER" || COMPLETION_ANSWER_TYPES.has(q.type)) &&
          !userText.includes("\n");

        return (
          <div key={id} id={`q-${number}`} className="scroll-mt-24 space-y-3">
            {renderGroupHeader(id, number)}
            <div className={`p-4 sm:p-5 space-y-3.5 ${cardSurfaceClass}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-0 pt-[1px] text-xs font-bold leading-none tabular-nums text-[#1D4ED8]">
                    {number}
                  </span>
                  <span className="text-sm font-extrabold text-[#0F172A]">
                    Question {number}
                  </span>
                  <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-bold text-[#475569]">
                    {typeMeta.shortLabel}
                  </span>
                </div>

                {isReviewMode ? (
                  <span
                    role="status"
                    className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${statusBadgeClass}`}
                  >
                    {status}
                  </span>
                ) : (
                  <BookmarkButton
                    questionId={id}
                    attemptId={attemptId}
                    skill={skill}
                    questionContent={q.promptMd ?? ""}
                    questionType={q.type}
                  />
                )}
              </div>

              {promptToRender && (
                <div className="prose prose-sm max-w-none overflow-x-auto text-[14.5px] leading-relaxed text-[#0F172A]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{promptToRender}</ReactMarkdown>
                </div>
              )}

              <QuestionRenderer
                question={q}
                value={value}
                readOnly={isReviewMode}
                instructionMd={instruction}
                onChange={(next) => handleAnswer(id, encodeAnswer(next))}
              />

              {isReviewMode && (
                <div className="space-y-3 border-t-2 border-[#F1F5F9] pt-4">
                  <div
                    className={`grid gap-3 whitespace-pre-wrap ${
                      review?.correctAnswer ? "sm:grid-cols-2" : "grid-cols-1"
                    }`}
                  >
                    <div
                      className={`rounded-[14px] border-2 px-3.5 py-2.5 text-sm ${
                        status === "Correct"
                          ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_3px_0_#BBF7D0]"
                          : status === "Wrong"
                            ? "border-[#FCA5A5] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
                            : "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569] shadow-[0_3px_0_#E2E8F0]"
                      }`}
                    >
                      <span className="font-bold">Your answer: </span>
                      {answered ? userText || "—" : "Not answered"}
                    </div>

                    {review?.correctAnswer && (
                      <div className="rounded-[14px] border-2 border-[#58CC02] bg-[#F0FDF4] px-3.5 py-2.5 text-sm text-[#15803D] shadow-[0_3px_0_#BBF7D0]">
                        <span className="font-bold">Correct answer: </span>
                        {review.correctAnswer}
                      </div>
                    )}
                  </div>

                  {showWordDiff && review?.correctAnswer && (
                    <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm shadow-[0_2px_0_#E2E8F0]">
                      <span className="mr-2 text-xs font-extrabold uppercase tracking-wide text-[#475569]">
                        Comparison:
                      </span>
                      <WordDiff
                        original={userText}
                        improved={review.correctAnswer}
                        side="inline"
                      />
                    </div>
                  )}

                  {review?.explanation && (
                    <div className="rounded-[16px] border-2 border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-sm text-[#1E293B] shadow-[0_3px_0_#DBEAFE]">
                      <div className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                        Explanation
                      </div>
                      <div className="prose prose-sm max-w-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {normalizePromptNewlines(review.explanation)}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}

                  {answered && review?.ragFeedback && (
                    <RagFeedbackCard envelope={review.ragFeedback} />
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});

export default QuestionPanel;
