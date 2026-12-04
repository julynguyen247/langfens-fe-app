"use client";

import { useState } from "react";
import { InternalDeliveryQuestion } from "@/app/admin/_lib/types";
import { getSchema } from "@/app/admin/_lib/questionSchemas";

interface QuestionExporterProps {
  question: InternalDeliveryQuestion;
  onCopied?: () => void;
}

function buildExportPayload(q: InternalDeliveryQuestion) {
  const payload: Record<string, unknown> = {
    type: q.type,
    skill: q.skill,
    difficulty: q.difficulty,
    promptMd: q.promptMd || "",
    explanationMd: q.explanationMd || null,
  };

  if (q.imageUrl) payload.imageUrl = q.imageUrl;
  if (q.options && q.options.length > 0) {
    payload.options = q.options.map((o) => {
      const out: Record<string, unknown> = { contentMd: o.contentMd };
      if (o.imageUrl) out.imageUrl = o.imageUrl;
      if (o.altText) out.altText = o.altText;
      out.isCorrect = Boolean(o.isCorrect);
      return out;
    });
  }
  if (q.blankAcceptTexts) payload.blankAcceptTexts = q.blankAcceptTexts;
  if (q.blankAcceptRegex) payload.blankAcceptRegex = q.blankAcceptRegex;
  if (q.matchPairs) payload.matchPairs = q.matchPairs;
  if (q.orderCorrects) payload.orderCorrects = q.orderCorrects;
  if (q.shortAnswerAcceptTexts) payload.shortAnswerAcceptTexts = q.shortAnswerAcceptTexts;
  if (q.shortAnswerAcceptRegex) payload.shortAnswerAcceptRegex = q.shortAnswerAcceptRegex;

  return payload;
}

export function QuestionExporter({ question, onCopied }: QuestionExporterProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [includeSchema, setIncludeSchema] = useState(true);

  const payload = buildExportPayload(question);
  const schema = getSchema(question.type);

  const fullText = includeSchema
    ? `// Question type: ${schema.label}\n// Constraints: ${schema.constraints.join("; ")}\n\n${JSON.stringify(payload, null, 2)}`
    : JSON.stringify(payload, null, 2);

  const handleCopy = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      onCopied?.();
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopyError("Could not copy to clipboard. Please select and copy the JSON manually.");
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-8 w-8 inline-flex items-center justify-center text-[#64748B] hover:text-[#1D4ED8] bg-white hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#BFDBFE] rounded-[8px] transition-colors cursor-pointer"
        title="Copy question as JSON"
        aria-label="Copy question as JSON"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" />
        </svg>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-[14px] bg-white border border-[#E2E8F0] shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Copy Question as JSON</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Paste into an LLM conversation as a few-shot example.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close modal"
            className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 py-4 space-y-3">
          <label className="flex items-center gap-2 text-xs text-[#334155]">
            <input
              type="checkbox"
              checked={includeSchema}
              onChange={(e) => setIncludeSchema(e.target.checked)}
              className="rounded accent-[#2563EB]"
            />
            Include schema header (constraints + example) for LLM context
          </label>

          {copyError && (
            <div role="alert" className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {copyError}
            </div>
          )}

          <pre className="p-3 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] text-[#334155] overflow-x-auto max-h-96 overflow-y-auto font-mono">
            {fullText}
          </pre>
        </div>

        <div className="px-6 py-4 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold text-[#334155] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-[10px] transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-[10px] border border-transparent bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
                <span>Copied</span>
              </>
            ) : (
              <span>Copy to clipboard</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
