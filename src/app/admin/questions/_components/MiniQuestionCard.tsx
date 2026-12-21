"use client";

import React from "react";
import { QuestionBankItem } from "./types";
import { QuestionType } from "@/app/admin/_lib/types";
import { getMeta } from "@/app/admin/_lib/questionTypeRegistry";

interface MiniQuestionCardProps {
  item: QuestionBankItem;
}

function MiniMcq({ item }: { item: QuestionBankItem }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
      {(item.options || []).map((opt) => (
        <div
          key={opt.id || opt.idx}
          className={`text-xs px-3 py-2 rounded-[12px] border-2 flex items-center gap-2 ${
            opt.isCorrect
              ? "bg-[#F0FDF4] border-[#58CC02] text-[#15803D] font-bold"
              : "bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]"
          }`}
        >
          <span className="tabular-nums text-[11px] font-bold text-[#64748B] shrink-0">#{opt.idx}</span>
          <span className="truncate">{opt.text}</span>
          {opt.isCorrect && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] uppercase font-bold ml-auto shrink-0">
              Correct
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function MiniMatching({ item }: { item: QuestionBankItem }) {
  const pairs = (item as unknown as { matchPairs?: Record<string, string[] | null> }).matchPairs || {};
  const opts = item.options || [];
  const pairKeys = Object.keys(pairs).sort();

  if (pairKeys.length === 0 && opts.length === 0) {
    return <div className="text-xs text-amber-600 italic">No match data configured</div>;
  }

  return (
    <div className="space-y-2 pt-1">
      {pairKeys.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {pairKeys.map((k) => {
            const v = pairs[k];
            const answer = Array.isArray(v) ? v[0] : null;
            const display = Array.isArray(v) ? v[1] : null;
            return (
              <div
                key={k}
                className="flex items-center gap-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
              >
                <span className="tabular-nums font-bold text-[#1D4ED8] shrink-0">[{k}]</span>
                <span className="text-[#64748B]">→</span>
                <span className="tabular-nums font-bold text-emerald-700 shrink-0">[{answer}]</span>
                {display && (
                  <span className="text-slate-500 truncate flex-1" title={display}>
                    {display}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      {opts.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
          <span className="text-[11px] text-[#64748B] font-bold uppercase tracking-wider w-full">
            Choice Pool ({opts.length})
          </span>
          {opts.map((o) => (
            <span
              key={o.id || o.idx}
              className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700"
            >
              {o.text}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function MiniCompletion({ item }: { item: QuestionBankItem }) {
  const blanks = (item as unknown as { blankAcceptTexts?: Record<string, string[]> }).blankAcceptTexts || {};
  const entries = Object.entries(blanks);

  if (entries.length === 0) {
    return <div className="text-xs text-amber-600 italic">No accepted answers configured</div>;
  }
  return (
    <div className="space-y-1.5 pt-1">
      {entries.map(([key, vals]) => (
        <div key={key} className="flex items-center gap-2 text-xs text-slate-700">
          <span className="tabular-nums font-bold px-2 py-0.5 rounded-[6px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
            [{key}]
          </span>
          <span className="text-[#64748B]">→</span>
          <span className="text-emerald-700 font-semibold">
            {Array.isArray(vals) ? vals.join(" / ") : String(vals)}
          </span>
        </div>
      ))}
    </div>
  );
}

function MiniFlowChart({ item }: { item: QuestionBankItem }) {
  const order = (item as unknown as { orderCorrects?: string[] }).orderCorrects || [];
  if (order.length === 0) {
    return <div className="text-xs text-amber-600 italic">No steps configured</div>;
  }
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-1">
      {order.map((step, i) => (
        <React.Fragment key={i}>
          <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <span className="tabular-nums font-bold text-[#2563EB]">{i + 1}</span>
            <span className="capitalize">{step.replace(/-/g, " ")}</span>
          </span>
          {i < order.length - 1 && (
            <svg className="w-3.5 h-3.5 text-[#64748B] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

function MiniShortAnswer({ item }: { item: QuestionBankItem }) {
  const texts = (item as unknown as { shortAnswerAcceptTexts?: string[] }).shortAnswerAcceptTexts || [];
  if (texts.length === 0) {
    return <div className="text-xs text-amber-600 italic">No accepted answers</div>;
  }
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      {texts.map((t, i) => (
        <span
          key={i}
          className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-mono font-semibold"
        >
          {t}
        </span>
      ))}
    </div>
  );
}

export function MiniQuestionCard({ item }: MiniQuestionCardProps) {
  const meta = getMeta(item.type);
  const renderBody = () => {
    const t = item.type;
    if (
      t === QuestionType.MultipleChoiceSingle ||
      t === QuestionType.MultipleChoiceSingleImage ||
      t === QuestionType.MultipleChoiceMultiple ||
      t === QuestionType.TrueFalseNotGiven ||
      t === QuestionType.YesNoNotGiven
    ) {
      return <MiniMcq item={item} />;
    }
    if (
      t === QuestionType.MatchingHeading ||
      t === QuestionType.MatchingInformation ||
      t === QuestionType.MatchingFeatures ||
      t === QuestionType.MatchingEndings ||
      t === QuestionType.Classification
    ) {
      return <MiniMatching item={item} />;
    }
    if (
      t === QuestionType.SummaryCompletion ||
      t === QuestionType.TableCompletion ||
      t === QuestionType.NoteCompletion ||
      t === QuestionType.FormCompletion ||
      t === QuestionType.SentenceCompletion ||
      t === QuestionType.DiagramLabel ||
      t === QuestionType.MapLabel
    ) {
      return <MiniCompletion item={item} />;
    }
    if (t === QuestionType.FlowChart) {
      return <MiniFlowChart item={item} />;
    }
    if (t === QuestionType.ShortAnswer) {
      return <MiniShortAnswer item={item} />;
    }
    return null;
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
          {meta.shortLabel}
        </span>
        {(item.options || []).length > 0 && (
          <span className="text-[11px] text-[#64748B] tabular-nums">
            · {(item.options || []).length} options
          </span>
        )}
      </div>
      {renderBody()}
    </div>
  );
}
