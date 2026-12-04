"use client";

import type { InternalDeliveryOption, UserAnswerValue } from "../../types";

function normalizeStatement(value: string) {
  const text = value.replace(/^[A-Z]\.\s+/, "").toUpperCase().replace(/[\s_]+/g, "").trim();
  return ({ T: "TRUE", F: "FALSE", Y: "YES", N: "NO", NG: "NOTGIVEN" } as Record<string, string>)[text] ?? text;
}

/**
 * Root element MUST directly wrap `choices.map(...)` as its children array
 * (pinned by tests/unit/statement-choice.test.cjs).
 */
export function TrueFalseCard({ questionType, options, value, onChange }: {
  questionType: string;
  options: InternalDeliveryOption[];
  value?: UserAnswerValue;
  onChange: (value: UserAnswerValue) => void;
}) {
  const defaults = questionType === "YES_NO_NOT_GIVEN" ? ["YES", "NO", "NOT GIVEN"] : ["TRUE", "FALSE", "NOT GIVEN"];
  const choices = options.length ? options : defaults.map((contentMd, i) => ({ id: "", idx: i + 1, contentMd }));
  const selected = Array.isArray(value) ? value : typeof value === "string" && value ? [value] : [];

  return (
    <div className="space-y-2">
      {choices.map((option) => {
        const norm = normalizeStatement(option.contentMd);
        const active = selected.some(
          (id) =>
            (option.id && id.toLowerCase() === option.id.toLowerCase()) ||
            normalizeStatement(id) === norm
        );
        return (
          <button
            key={option.id || option.idx}
            type="button"
            aria-pressed={active}
            aria-label={`Select ${option.contentMd}`}
            onClick={() => onChange(option.id || option.contentMd)}
            className={`group flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[13.5px] leading-5 ${
              active
                ? "duo-choice-active font-bold text-[#1D4ED8]"
                : "duo-choice font-semibold text-[#1E293B]"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                active
                  ? "border-[#1CB0F6] bg-white"
                  : "border-[#CBD5E1] bg-white group-hover:border-[#38BDF8]"
              }`}
            >
              {active && (
                <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              )}
            </span>
            <span className="pt-[0.5px] uppercase leading-none tracking-[0.015em]">{option.contentMd}</span>
          </button>
        );
      })}
    </div>
  );
}
