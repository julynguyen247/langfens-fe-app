"use client";

import { InternalDeliveryOption } from "@/app/admin/_lib/types";

interface OptionsEditorProps {
  options: InternalDeliveryOption[];
  isMultiple: boolean;
  questionType: string;
  onChange: (options: InternalDeliveryOption[]) => void;
  enableImage?: boolean;
}

export function OptionsEditor({
  options,
  isMultiple,
  questionType,
  onChange,
  enableImage = false,
}: OptionsEditorProps) {
  const handleToggleCorrect = (idx: number) => {
    const updated = options.map((opt) => {
      if (opt.idx === idx) {
        return { ...opt, isCorrect: !opt.isCorrect };
      }
      // If single choice, unselect others when selecting this one
      if (!isMultiple) {
        return { ...opt, isCorrect: false };
      }
      return opt;
    });
    onChange(updated);
  };

  const handleContentChange = (idx: number, content: string) => {
    const updated = options.map((opt) =>
      opt.idx === idx ? { ...opt, contentMd: content } : opt
    );
    onChange(updated);
  };

  const handleImageChange = (idx: number, imageUrl: string, altText: string) => {
    const updated = options.map((opt) =>
      opt.idx === idx ? { ...opt, imageUrl: imageUrl || undefined, altText: altText || undefined } : opt
    );
    onChange(updated);
  };

  const handleAddOption = () => {
    const maxIdx = options.reduce((m, o) => Math.max(m, o.idx), 0);
    const nextIdx = maxIdx + 1;
    const defaultLabels = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const defaultLabel = defaultLabels[options.length]
      ? `${defaultLabels[options.length]}. `
      : `Option ${nextIdx}`;

    const newOption: InternalDeliveryOption = {
      id: `temp-${Date.now()}-${nextIdx}`,
      idx: nextIdx,
      contentMd: defaultLabel,
      isCorrect: false,
    };
    onChange([...options, newOption]);
  };

  const handleRemoveOption = (idx: number) => {
    const remaining = options.filter((opt) => opt.idx !== idx);
    // Renumber remaining sequentially
    const renumbered = remaining.map((opt, i) => ({
      ...opt,
      idx: i + 1,
    }));
    onChange(renumbered);
  };

  const handleApplyPreset = (presetType: "TFNG" | "YNNG" | "ABCD") => {
    if (presetType === "TFNG") {
      const presets: InternalDeliveryOption[] = [
        { id: `preset-tf-1`, idx: 1, contentMd: "True", isCorrect: true },
        { id: `preset-tf-2`, idx: 2, contentMd: "False", isCorrect: false },
        { id: `preset-tf-3`, idx: 3, contentMd: "Not Given", isCorrect: false },
      ];
      onChange(presets);
    } else if (presetType === "YNNG") {
      const presets: InternalDeliveryOption[] = [
        { id: `preset-yn-1`, idx: 1, contentMd: "Yes", isCorrect: true },
        { id: `preset-yn-2`, idx: 2, contentMd: "No", isCorrect: false },
        { id: `preset-yn-3`, idx: 3, contentMd: "Not Given", isCorrect: false },
      ];
      onChange(presets);
    } else if (presetType === "ABCD") {
      const presets: InternalDeliveryOption[] = [
        { id: `preset-abcd-1`, idx: 1, contentMd: "A. ", isCorrect: true },
        { id: `preset-abcd-2`, idx: 2, contentMd: "B. ", isCorrect: false },
        { id: `preset-abcd-3`, idx: 3, contentMd: "C. ", isCorrect: false },
        { id: `preset-abcd-4`, idx: 4, contentMd: "D. ", isCorrect: false },
      ];
      onChange(presets);
    }
  };

  return (
    <div className="space-y-3">
      {/* Header and Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Options & Answer Key
          </span>
          <span className="text-[11px] text-slate-500">
            ({isMultiple ? "Multiple correct answers allowed" : "Exactly one correct answer"})
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {questionType === "TRUE_FALSE_NOT_GIVEN" && (
            <button
              type="button"
              onClick={() => handleApplyPreset("TFNG")}
              className="min-h-8 px-2.5 py-1 inline-flex items-center justify-center text-[11px] font-medium rounded bg-slate-100 text-[#1D4ED8] hover:bg-slate-200 border border-blue-300 transition cursor-pointer"
            >
              Reset T/F/NG
            </button>
          )}
          {questionType === "YES_NO_NOT_GIVEN" && (
            <button
              type="button"
              onClick={() => handleApplyPreset("YNNG")}
              className="min-h-8 px-2.5 py-1 inline-flex items-center justify-center text-[11px] font-medium rounded bg-slate-100 text-[#1D4ED8] hover:bg-slate-200 border border-blue-300 transition cursor-pointer"
            >
              Reset Yes/No/NG
            </button>
          )}
          {options.length === 0 && (
            <button
              type="button"
              onClick={() => handleApplyPreset("ABCD")}
              className="min-h-8 px-2.5 py-1 inline-flex items-center justify-center text-[11px] font-medium rounded bg-slate-100 text-[#1D4ED8] hover:bg-slate-200 border border-blue-300 transition cursor-pointer"
            >
              Add A/B/C/D
            </button>
          )}
        </div>
      </div>

      {/* Options List */}
      <div className="space-y-2">
        {options.length === 0 ? (
          <div className="p-4 text-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
            No options defined yet. Click &ldquo;Add Option&rdquo; or use a preset.
          </div>
        ) : (
          options.map((opt) => (
            <div
              key={opt.idx}
              className={`flex items-start gap-3 p-3 rounded-lg border transition ${
                opt.isCorrect
                  ? "bg-emerald-50 border-emerald-200"
                  : "bg-white border-slate-200"
              }`}
            >
              {/* Correct toggle (Radio or Checkbox style) */}
              <button
                type="button"
                onClick={() => handleToggleCorrect(opt.idx)}
                className="h-8 w-8 -ml-1.5 shrink-0 inline-flex items-center justify-center rounded-lg hover:bg-emerald-100/60 transition cursor-pointer"
                aria-label={
                  opt.isCorrect
                    ? `Option ${opt.idx}: marked correct`
                    : `Mark option ${opt.idx} as correct`
                }
                aria-pressed={Boolean(opt.isCorrect)}
                title={opt.isCorrect ? "Marked as correct answer" : "Click to mark as correct"}
              >
                <span
                  aria-hidden="true"
                  className={`flex items-center justify-center w-5 h-5 transition ${
                    isMultiple ? "rounded-md" : "rounded-full"
                  } ${
                    opt.isCorrect
                      ? "bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/30"
                      : "border-2 border-slate-600 hover:border-slate-400 bg-slate-50"
                  }`}
                >
                  {opt.isCorrect && (
                    <svg className="w-3.5 h-3.5 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  )}
                </span>
              </button>

              {/* Option Index badge */}
              <span className="leading-8 font-mono text-xs font-bold text-slate-500 shrink-0 w-6">
                #{opt.idx}
              </span>

              {/* Content Markdown input */}
              <div className="flex-1 space-y-1.5">
                <input
                  type="text"
                  placeholder="Option text (Markdown supported)..."
                  value={opt.contentMd}
                  onChange={(e) => handleContentChange(opt.idx, e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-300"
                />
                {enableImage && (
                  <div className="flex items-center gap-2 pl-1">
                    {opt.imageUrl ? (
                      <img
                        src={opt.imageUrl}
                        alt={opt.altText || ""}
                        className="w-8 h-8 rounded border border-slate-300 object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-600 shrink-0">
                        IMG
                      </div>
                    )}
                    <input
                      type="url"
                      placeholder="Image URL (optional)"
                      value={opt.imageUrl || ""}
                      onChange={(e) => handleImageChange(opt.idx, e.target.value, opt.altText || "")}
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-md px-2 py-0.5 text-[11px] text-slate-700 placeholder-slate-400 focus:outline-none focus:border-blue-300"
                    />
                    {opt.imageUrl && (
                      <input
                        type="text"
                        placeholder="Alt text"
                        value={opt.altText || ""}
                        onChange={(e) => handleImageChange(opt.idx, opt.imageUrl || "", e.target.value)}
                        className="w-24 bg-slate-50 border border-slate-200 rounded-md px-2 py-0.5 text-[11px] text-slate-700 placeholder-slate-400 focus:outline-none focus:border-blue-300"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Remove button */}
              <button
                type="button"
                onClick={() => handleRemoveOption(opt.idx)}
                className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                aria-label={`Remove option ${opt.idx}`}
                title="Remove option"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))
        )}
      </div>

      {/* Add option button */}
      <button
        type="button"
        onClick={handleAddOption}
        className="min-h-8 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition cursor-pointer"
      >
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        Add Option
      </button>
    </div>
  );
}
