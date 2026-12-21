"use client";

import { InternalDeliveryOption, UserAnswerValue } from "../../types";
import { parseOptionLabel } from "../../questionFormatting";

interface McqCardProps {
  options: InternalDeliveryOption[];
  isMultiple: boolean;
  imageUrl?: string | null;
  value?: UserAnswerValue;
  onChange: (val: UserAnswerValue) => void;
}

export function McqCard({
  options,
  isMultiple,
  imageUrl,
  value,
  onChange,
}: McqCardProps) {
  const selectedList: string[] = Array.isArray(value)
    ? value.map((s) => String(s))
    : typeof value === "string" && value
    ? [value]
    : [];

  const handleSelect = (optId: string) => {
    if (isMultiple) {
      if (selectedList.includes(optId)) {
        onChange(selectedList.filter((x) => x !== optId));
      } else {
        onChange([...selectedList, optId]);
      }
    } else {
      onChange(optId);
    }
  };

  const hasOptionImages = options.some((opt) => Boolean(opt.imageUrl));
  const parsedOptions = options.map((opt, idx) => ({
    opt,
    parsed: parseOptionLabel(opt.contentMd, idx),
  }));

  return (
    <div className="space-y-2.5">
      {imageUrl && (
        <div className="duo-card-sm flex justify-center p-3">
          <img
            src={imageUrl}
            alt="Question illustration"
            className="max-h-96 max-w-full rounded-[10px] bg-white object-contain"
            loading="lazy"
          />
        </div>
      )}

      {isMultiple && (
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#475569]">
          <span>Select all matching options</span>
          <span className="rounded-full border-2 border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-sans text-[11.5px] font-bold tabular-nums text-[#1D4ED8]">
            {selectedList.length} selected
          </span>
        </div>
      )}

      <div className={hasOptionImages ? "mt-1 grid grid-cols-1 gap-3 sm:grid-cols-2" : "space-y-2"}>
        {parsedOptions.map(({ opt, parsed }) => {
          const isSelected = selectedList.some((s) => {
            const str = String(s).trim().toLowerCase();
            return (
              (opt.id && str === opt.id.toLowerCase()) ||
              (opt.contentMd && str === opt.contentMd.trim().toLowerCase())
            );
          });

          if (hasOptionImages) {
            return (
              <button
                key={opt.id || opt.idx}
                type="button"
                aria-pressed={isSelected}
                aria-label={opt.contentMd || `Option ${opt.idx}`}
                onClick={() => handleSelect(opt.id || opt.contentMd)}
                className={`group flex w-full flex-col gap-2.5 p-3.5 text-left ${
                  isSelected
                    ? "duo-choice-active font-semibold text-[#0F172A]"
                    : "duo-choice text-[#1E293B]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden={parsed.derivedBadge ? "true" : undefined}
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] border-2 leading-none pt-[1px] text-xs font-extrabold transition-colors ${
                      isSelected
                        ? "border-[#1CB0F6] bg-[#2563EB] text-white"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] group-hover:border-[#BAE6FD] group-hover:text-[#1D4ED8]"
                    }`}
                  >
                    {parsed.badge}
                    {!parsed.derivedBadge && parsed.separator ? (
                      <span className="sr-only">{parsed.separator}</span>
                    ) : null}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center border-2 transition-colors ${
                      isMultiple ? "rounded-[5px]" : "rounded-full"
                    } ${
                      isSelected
                        ? isMultiple
                          ? "border-[#1CB0F6] bg-[#2563EB] text-white"
                          : "border-[#1CB0F6] bg-white"
                        : "border-[#CBD5E1] bg-white group-hover:border-[#38BDF8]"
                    }`}
                  >
                    {isSelected &&
                      (isMultiple ? (
                        <svg aria-hidden="true" className="h-3 w-3 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                      ) : (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                      ))}
                  </span>
                </div>
                {opt.imageUrl && (
                  <div className="flex h-36 w-full items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-white p-2">
                    <img
                      src={opt.imageUrl}
                      alt={opt.altText || opt.contentMd || "Option image"}
                      className="max-h-full max-w-full object-contain"
                      loading="lazy"
                    />
                  </div>
                )}
                {parsed.body ? (
                  <span
                    className={`text-[14px] leading-[1.55] ${
                      isSelected ? "font-semibold text-[#0F172A]" : "font-medium text-[#1E293B]"
                    }`}
                  >
                    {parsed.body}
                  </span>
                ) : null}
              </button>
            );
          }

          return (
            <button
              key={opt.id || opt.idx}
              type="button"
              aria-pressed={isSelected}
              aria-label={opt.contentMd || `Option ${opt.idx}`}
              onClick={() => handleSelect(opt.id || opt.contentMd)}
              className={`group flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-[14px] leading-[1.55] ${
                isSelected
                  ? "duo-choice-active font-semibold text-[#0F172A]"
                  : "duo-choice text-[#1E293B]"
              }`}
            >
              {/* Duolingo 3D MCQ anatomy: Keycap badge + symmetric radio/checkbox + option copy */}
              <span
                aria-hidden={parsed.derivedBadge ? "true" : undefined}
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] border-2 leading-none pt-[1px] text-xs font-extrabold transition-colors ${
                  isSelected
                    ? "border-[#1CB0F6] bg-[#2563EB] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] group-hover:border-[#BAE6FD] group-hover:text-[#1D4ED8]"
                }`}
              >
                {parsed.badge}
                {!parsed.derivedBadge && parsed.separator ? (
                  <span className="sr-only">{parsed.separator}</span>
                ) : null}
              </span>

              <span
                aria-hidden="true"
                className={`mt-[2px] flex h-5 w-5 shrink-0 items-center justify-center border-2 transition-colors ${
                  isMultiple ? "rounded-[5px]" : "rounded-full"
                } ${
                  isSelected
                    ? isMultiple
                      ? "border-[#1CB0F6] bg-[#2563EB] text-white"
                      : "border-[#1CB0F6] bg-white"
                    : "border-[#CBD5E1] bg-white group-hover:border-[#38BDF8]"
                }`}
              >
                {isSelected &&
                  (isMultiple ? (
                    <svg aria-hidden="true" className="h-3 w-3 stroke-[3]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  ) : (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
                  ))}
              </span>

              <span className={`min-w-0 flex-1 pt-[1px] ${isSelected ? "font-semibold text-[#0F172A]" : "font-medium text-[#1E293B]"}`}>
                {parsed.body}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
