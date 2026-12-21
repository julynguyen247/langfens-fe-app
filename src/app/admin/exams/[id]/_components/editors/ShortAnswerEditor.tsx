"use client";

import { useState } from "react";

interface ShortAnswerEditorProps {
  shortAnswerAcceptTexts?: string[] | null;
  shortAnswerAcceptRegex?: string[] | null;
  onChange: (texts: string[], regex: string[]) => void;
}

export function ShortAnswerEditor({
  shortAnswerAcceptTexts,
  shortAnswerAcceptRegex,
  onChange,
}: ShortAnswerEditorProps) {
  const texts = shortAnswerAcceptTexts || [];
  const regex = shortAnswerAcceptRegex || [];

  const [newTextInput, setNewTextInput] = useState("");
  const [newRegexInput, setNewRegexInput] = useState("");

  const handleAddText = () => {
    const val = newTextInput.trim();
    if (!val) return;
    onChange([...texts, val], regex);
    setNewTextInput("");
  };

  const handleRemoveText = (index: number) => {
    onChange(
      texts.filter((_, i) => i !== index),
      regex
    );
  };

  const handleAddRegex = () => {
    const val = newRegexInput.trim();
    if (!val) return;
    onChange(texts, [...regex, val]);
    setNewRegexInput("");
  };

  const handleRemoveRegex = (index: number) => {
    onChange(
      texts,
      regex.filter((_, i) => i !== index)
    );
  };

  return (
    <div className="space-y-4">
      {/* Accepted Texts Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Accepted Answer Texts *
          </label>
          <span className="text-[11px] text-slate-500">
            Candidate answer will be compared case-insensitively with these
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Add valid answer text (e.g. 15 percent, 15%)..."
            value={newTextInput}
            onChange={(e) => setNewTextInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddText())}
            className="flex-1 bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-300"
          />
          <button
            type="button"
            onClick={handleAddText}
            className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
          >
            Add
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {texts.map((t, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs text-slate-800"
            >
              <span>{t}</span>
              <button
                type="button"
                onClick={() => handleRemoveText(idx)}
                aria-label="Remove accepted text"
                className="text-[#64748B] hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          ))}
          {texts.length === 0 && (
            <p className="text-xs text-amber-600/80 italic">
              No accepted texts added yet. Add at least one valid answer text.
            </p>
          )}
        </div>
      </div>

      {/* Accepted Regex Patterns */}
      <div className="space-y-2 pt-3 border-t border-slate-200">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Optional Regex Matchers
          </label>
          <span className="text-[11px] text-slate-500">
            Advanced regex patterns for fuzzy or formatted answers
          </span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="e.g. ^15\\s*(%|percent)$"
            value={newRegexInput}
            onChange={(e) => setNewRegexInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddRegex())}
            className="flex-1 bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-300 font-mono"
          />
          <button
            type="button"
            onClick={handleAddRegex}
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 transition"
          >
            Add Regex
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {regex.map((r, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-xs font-mono text-[#1D4ED8]"
            >
              <span>{r}</span>
              <button
                type="button"
                onClick={() => handleRemoveRegex(idx)}
                aria-label="Remove regex matcher"
                className="text-[#64748B] hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
