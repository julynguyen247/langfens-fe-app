"use client";

import { useState, useMemo } from "react";
import { AdminQuestionUpsert } from "@/app/admin/_lib/types";
import { QUESTION_TYPE_REGISTRY } from "@/app/admin/_lib/questionTypeRegistry";
import { createOption, createQuestion } from "@/app/admin/_lib/adminApi";
import { validateQuestionPayload } from "@/app/admin/_lib/validation";
interface QuestionImporterProps {
  sectionId: string;
  onImported?: (count: number) => void;
  onCancel: () => void;
}

interface ParsedOption {
  idx: number;
  contentMd: string;
  isCorrect: boolean;
  imageUrl?: string | null;
  altText?: string | null;
}

interface ParsedQuestion {
  raw: Record<string, unknown>;
  index: number;
  type: string;
  isValid: boolean;
  errors: string[];
  upsert: AdminQuestionUpsert | null;
  options?: ParsedOption[];
}

function validateAndCoerce(raw: unknown, index: number, sectionId: string): ParsedQuestion {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object") {
    return { raw: {}, index, type: "?", isValid: false, errors: ["Not a JSON object"], upsert: null };
  }
  const obj = raw as Record<string, unknown>;

  const type = String(obj.type || "").toUpperCase();
  if (!QUESTION_TYPE_REGISTRY[type]) {
    errors.push(`Unknown type: ${type}`);
  }

  const skill = String(obj.skill || "READING").toUpperCase();
  if (!["READING", "LISTENING", "SPEAKING", "WRITING"].includes(skill)) {
    errors.push(`Invalid skill: ${skill}`);
  }

  const difficulty = Number(obj.difficulty ?? 1);
  if (isNaN(difficulty) || difficulty < 1 || difficulty > 5) {
    errors.push(`Difficulty must be 1-5, got ${difficulty}`);
  }

  const promptMd = typeof obj.promptMd === "string" ? obj.promptMd : "";
  if (!promptMd.trim()) errors.push("promptMd is required");

  let options: ParsedOption[] | undefined;
  if (Array.isArray(obj.options)) {
    options = obj.options.map((o: unknown, optIdx: number) => {
      if (o && typeof o === "object") {
        const oo = o as Record<string, unknown>;
        return {
          idx: typeof oo.idx === "number" ? oo.idx : optIdx + 1,
          contentMd: String(oo.contentMd || ""),
          isCorrect: Boolean(oo.isCorrect),
          ...(typeof oo.imageUrl === "string" && oo.imageUrl.trim()
            ? { imageUrl: oo.imageUrl.trim() }
            : {}),
          ...(typeof oo.altText === "string" && oo.altText.trim()
            ? { altText: oo.altText.trim() }
            : {}),
        };
      }
      return { idx: optIdx + 1, contentMd: String(o || ""), isCorrect: false };
    });
  }

  let matchPairs: Record<string, string[] | null> | undefined;
  if (obj.matchPairs && typeof obj.matchPairs === "object") {
    matchPairs = {};
    for (const [k, v] of Object.entries(obj.matchPairs as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        matchPairs[k] = v.map((x: unknown) => String(x));
      } else if (v === null) {
        matchPairs[k] = null;
      } else {
        errors.push(`matchPairs.${k} must be array or null`);
      }
    }
  }

  let blankAcceptTexts: Record<string, string[] | null> | undefined;
  if (obj.blankAcceptTexts && typeof obj.blankAcceptTexts === "object") {
    blankAcceptTexts = {};
    for (const [k, v] of Object.entries(obj.blankAcceptTexts as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        blankAcceptTexts[k] = v.map((x: unknown) => String(x));
      } else {
        errors.push(`blankAcceptTexts.${k} must be array`);
      }
    }
  }

  let orderCorrects: string[] | undefined;
  if (Array.isArray(obj.orderCorrects)) {
    orderCorrects = obj.orderCorrects.map((x: unknown) => String(x));
  }

  let shortAnswerAcceptTexts: string[] | undefined;
  if (Array.isArray(obj.shortAnswerAcceptTexts)) {
    shortAnswerAcceptTexts = obj.shortAnswerAcceptTexts.map((x: unknown) => String(x));
  }

  let shortAnswerAcceptRegex: string[] | undefined;
  if (Array.isArray(obj.shortAnswerAcceptRegex)) {
    shortAnswerAcceptRegex = obj.shortAnswerAcceptRegex.map((x: unknown) => String(x));
    for (const r of shortAnswerAcceptRegex) {
      try {
        new RegExp(r);
      } catch {
        errors.push(`Invalid regex: ${r}`);
      }
    }
  }

  const upsert: AdminQuestionUpsert = {
    SectionId: sectionId,
    Type: type,
    Skill: skill,
    Difficulty: difficulty,
    PromptMd: promptMd,
    ExplanationMd: typeof obj.explanationMd === "string" ? obj.explanationMd : null,
    ImageUrl: typeof obj.imageUrl === "string" ? obj.imageUrl : null,
    BlankAcceptTexts: blankAcceptTexts,
    BlankAcceptRegex: obj.blankAcceptRegex as Record<string, string[] | null> | undefined,
    MatchPairs: matchPairs,
    OrderCorrects: orderCorrects,
    ShortAnswerAcceptTexts: shortAnswerAcceptTexts,
    ShortAnswerAcceptRegex: shortAnswerAcceptRegex,
  };
  const issues = validateQuestionPayload({
    type,
    skill,
    difficulty,
    promptMd,
    explanationMd: upsert.ExplanationMd,
    imageUrl: upsert.ImageUrl,
    options: options,
    blankAcceptTexts: upsert.BlankAcceptTexts,
    blankAcceptRegex: upsert.BlankAcceptRegex,
    matchPairs: upsert.MatchPairs,
    orderCorrects: upsert.OrderCorrects,
    shortAnswerAcceptTexts: upsert.ShortAnswerAcceptTexts,
    shortAnswerAcceptRegex: upsert.ShortAnswerAcceptRegex,
  });

  for (const issue of issues) {
    if (issue.level === "error") {
      errors.push(`[${issue.field}] ${issue.message}`);
    }
  }

  return {
    raw: obj,
    index,
    type: type || "?",
    isValid: errors.length === 0,
    errors,
    upsert: errors.length === 0 ? upsert : null,
    options: errors.length === 0 ? options : undefined,
  };
}

export function QuestionImporter({
  sectionId,
  onImported,
  onCancel,
}: QuestionImporterProps) {
  const [text, setText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState<{ index: number; ok: boolean; message: string }[]>(
    []
  );

  const { parsed, parseError } = useMemo<{
    parsed: ParsedQuestion[];
    parseError: string | null;
  }>(() => {
    if (!text.trim()) return { parsed: [], parseError: null };
    try {
      const json = JSON.parse(text);
      const arr = Array.isArray(json) ? json : [json];
      return {
        parsed: arr.map((q, i) => validateAndCoerce(q, i, sectionId)),
        parseError: null,
      };
    } catch (e) {
      return {
        parsed: [],
        parseError: e instanceof Error ? e.message : "Invalid JSON",
      };
    }
  }, [text, sectionId]);

  const validCount = parsed.filter((p) => p.isValid).length;
  const invalidCount = parsed.length - validCount;

  const handleImport = async () => {
    if (validCount === 0) return;
    setImporting(true);
    setImportResults([]);
    const results: { index: number; ok: boolean; message: string }[] = [];
    for (const p of parsed) {
      if (!p.isValid || !p.upsert) continue;
      try {
        const created = await createQuestion(p.upsert);
        if (!created?.id) {
          throw new Error("Server did not return a valid question ID.");
        }
        if (p.options && p.options.length > 0) {
          for (const opt of p.options) {
            await createOption({
              QuestionId: created.id,
              Idx: opt.idx,
              ContentMd: opt.contentMd,
              IsCorrect: opt.isCorrect,
              ...(opt.imageUrl ? { ImageUrl: opt.imageUrl } : {}),
              ...(opt.altText ? { AltText: opt.altText } : {}),
            });
          }
        }
        results.push({ index: p.index, ok: true, message: "Created" });
      } catch (e) {
        results.push({
          index: p.index,
          ok: false,
          message: e instanceof Error ? e.message : "Failed",
        });
      }
    }
    setImportResults(results);
    setImporting(false);
    const okCount = results.filter((r) => r.ok).length;
    if (okCount > 0 && onImported) onImported(okCount);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl rounded-[14px] bg-white border border-[#E2E8F0] shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Bulk Import Questions</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Paste a JSON array of question payloads. Each must follow the Langfens schema.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-4 flex-1 overflow-y-auto space-y-3">
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setImportResults([]);
            }}
            rows={10}
            placeholder={`[
  { "type": "CLASSIFICATION", "skill": "READING", "difficulty": 3, "promptMd": "...", "matchPairs": { "0": ["A"] } },
  { "type": "MULTIPLE_CHOICE_SINGLE", "skill": "READING", "difficulty": 2, "promptMd": "...", "options": [...] }
]`}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-900 font-mono placeholder-slate-400 focus:outline-none focus:border-blue-300"
          />

          {parseError && (
            <div className="p-2 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-700">
              JSON parse error: {parseError}
            </div>
          )}

          {parsed.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-3 text-xs">
                <span className="text-slate-500">
                  Parsed <strong className="text-slate-800">{parsed.length}</strong> question(s)
                </span>
                {validCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    <span>{validCount} valid</span>
                  </span>
                )}
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    <span>{invalidCount} invalid</span>
                  </span>
                )}
              </div>

              <div className="space-y-1 max-h-48 overflow-y-auto">
                {parsed.map((p) => (
                  <div
                    key={p.index}
                    className={`p-2 rounded-[8px] text-[11px] border ${
                      p.isValid
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-rose-50 border-rose-200 text-rose-800"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono">#{p.index + 1}</span>
                      <span className="font-bold">{p.type}</span>
                      {p.upsert && (
                        <span className="text-slate-500">
                          {p.upsert.Skill} · Diff {p.upsert.Difficulty}
                        </span>
                      )}
                    </div>
                    {p.errors.length > 0 && (
                      <ul className="mt-1 ml-2 space-y-0.5 text-rose-700/80">
                        {p.errors.map((e, i) => (
                          <li key={i}>· {e}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {importResults.length > 0 && (
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
              <div className="text-xs font-bold text-slate-700 mb-1">Import Results</div>
              <ul className="text-[11px] space-y-0.5">
                {importResults.map((r, i) => (
                  <li
                    key={i}
                    className={`flex items-center gap-1.5 ${r.ok ? "text-emerald-700" : "text-rose-700"}`}
                  >
                    <span className="tabular-nums font-semibold">#{r.index + 1}:</span>
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      {r.ok ? (
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                      ) : (
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      )}
                    </svg>
                    <span>{r.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold text-[#334155] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-[10px] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={importing || validCount === 0}
              className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold rounded-[10px] border border-transparent bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:opacity-100 disabled:cursor-not-allowed"
            >
              {importing
                ? "Importing…"
                : `Import ${validCount} question${validCount === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
