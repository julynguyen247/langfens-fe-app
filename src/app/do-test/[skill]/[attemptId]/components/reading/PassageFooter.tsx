"use client";

import { Fragment, useEffect, useRef, useState } from "react";

export interface FooterQuestionPill {
  id?: string;
  num: number;
  answered: boolean;
}

export interface FooterSection {
  id: string;
  label: string;
  questions: FooterQuestionPill[];
}

function getSectionRange(questions: FooterQuestionPill[]): string {
  if (questions.length === 0) return "";
  if (questions.length === 1) return String(questions[0].num);
  return `${questions[0].num}–${questions[questions.length - 1].num}`;
}

export default function PassageFooter({
  sections,
  sectionUnit,
  currentSectionId,
  activeQuestionNum,
  onSelectQuestion,
  onChangeSection,
  onSubmit,
  isSubmitting = false,
  canSubmit = true,
  totalAnswered = 0,
  totalQuestions = 0,
}: {
  sections: FooterSection[];
  sectionUnit?: "passage" | "part" | "section";
  currentSectionId: string;
  activeQuestionNum?: number | null;
  onSelectQuestion: (sectionId: string, num: number) => void;
  onChangeSection: (sectionId: string) => void;
  onSubmit?: () => void;
  isSubmitting?: boolean;
  canSubmit?: boolean;
  totalAnswered?: number;
  totalQuestions?: number;
}) {
  const activeBoxRef = useRef<HTMLDivElement | null>(null);
  const activePillRef = useRef<HTMLButtonElement | null>(null);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  const unitLabel =
    sectionUnit ??
    (/^part\b/i.test(sections[0]?.label ?? "")
      ? "part"
      : /^section\b/i.test(sections[0]?.label ?? "")
        ? "section"
        : "passage");
  const prevSectionLabel = `Previous ${unitLabel}`;
  const nextSectionLabel = `Next ${unitLabel}`;

  const currentIndex = Math.max(
    0,
    sections.findIndex((s) => s.id === currentSectionId)
  );
  const activeSection = sections[currentIndex] ?? sections[0];
  const isMultiSection = sections.length > 1;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < sections.length - 1;

  useEffect(() => {
    activeBoxRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [currentSectionId]);

  useEffect(() => {
    if (activeQuestionNum == null) return;
    activePillRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [activeQuestionNum]);

  useEffect(() => {
    if (!mobilePaletteOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobilePaletteOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobilePaletteOpen]);

  const isCompact = totalQuestions > 26;
  const collapseInactiveBelowWide = isMultiSection && totalQuestions > 16;

  const activeAnswered = activeSection
    ? activeSection.questions.filter((q) => q.answered).length
    : 0;
  const activeTotal = activeSection ? activeSection.questions.length : 0;

  return (
    <>
      {mobilePaletteOpen && (
        <div className="sm:hidden fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-slate-900/20"
            onClick={() => setMobilePaletteOpen(false)}
          />
          <div
            id="mobile-question-palette"
            role="dialog"
            aria-label="All exam questions"
            className="exam-scroll fixed inset-x-3 bottom-[68px] z-10 max-h-[60vh] overflow-y-auto rounded-[20px] border-2 border-[#E2E8F0] bg-white p-4 shadow-[0_6px_0_#CBD5E1] space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#E2E8F0] pb-2.5">
              <span className="text-sm font-bold text-[#0F172A]">
                Questions ({totalAnswered} / {totalQuestions})
              </span>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                aria-label="Close question palette"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[1px] active:shadow-none"
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.1}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="space-y-3.5">
              {sections.map((sec, idx) => {
                const isSecActive = sec.id === activeSection?.id;
                const secAnswered = sec.questions.filter((q) => q.answered).length;
                return (
                  <div key={sec.id || idx} className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeSection(sec.id);
                          setMobilePaletteOpen(false);
                        }}
                        className={isSecActive ? "text-[#1D4ED8]" : "text-[#334155]"}
                      >
                        {sec.label}
                      </button>
                      <span className="tabular-nums text-[#64748B]">
                        {secAnswered} / {sec.questions.length}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sec.questions.map((q) => {
                        const isFocused = isSecActive && activeQuestionNum === q.num;
                        return (
                          <button
                            key={q.id ?? q.num}
                            type="button"
                            onClick={() => {
                              onSelectQuestion(sec.id, q.num);
                              setMobilePaletteOpen(false);
                            }}
                            aria-label={`Question ${q.num}${q.answered ? " (answered)" : " (unanswered)"}`}
                            aria-current={isFocused ? "step" : undefined}
                            className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 px-1 pt-[1px] text-xs leading-none tabular-nums transition-all active:scale-95 ${
                              q.answered
                                ? isFocused
                                  ? "border-[#1D4ED8] bg-[#2563EB] font-bold text-white shadow-[inset_0_0_0_1.5px_#FFFFFF]"
                                  : "border-[#1D4ED8] bg-[#2563EB] font-bold text-white"
                                : isFocused
                                  ? "border-[#1CB0F6] bg-[#EFF6FF] font-bold text-[#1D4ED8]"
                                  : "border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#334155] hover:border-[#93C5FD]"
                            }`}
                          >
                            {q.num}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Exam question navigator"
        className="z-40 shrink-0 h-[60px] border-t-2 border-[#E2E8F0] bg-white px-3 sm:px-5"
      >
        <div
          className={
            !isCompact
              ? "flex h-full items-center justify-between gap-2 sm:gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center"
              : "flex h-full items-center justify-between gap-2 sm:gap-3"
          }
        >
          {!isCompact && <div className="hidden lg:block" aria-hidden="true" />}

          {/* Mobile (<640px) compact passage switcher + question palette trigger (zero sliced digits) */}
          <div className="flex sm:hidden min-w-0 flex-1 items-center gap-1.5">
            {isMultiSection && (
              <button
                type="button"
                onClick={() => hasPrev && onChangeSection(sections[currentIndex - 1].id)}
                disabled={!hasPrev}
                aria-label={prevSectionLabel}
                title={prevSectionLabel}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
              >
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.1}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobilePaletteOpen((v) => !v)}
              aria-expanded={mobilePaletteOpen}
              aria-controls="mobile-question-palette"
              className="inline-flex h-9 min-w-0 flex-1 items-center justify-between gap-1.5 rounded-[12px] border-2 border-[#1CB0F6] bg-white px-3 text-xs font-bold tabular-nums text-[#0F172A] shadow-[0_2px_0_#BAE6FD] transition-all active:translate-y-[1px] active:shadow-none"
            >
              <span className="truncate">
                {activeSection?.label ?? "Questions"} · {activeAnswered}/{activeTotal}
              </span>
              <svg
                className={`h-3.5 w-3.5 shrink-0 text-[#2563EB] transition-transform ${
                  mobilePaletteOpen ? "rotate-180" : ""
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.1}
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 15l-7-7-7 7" />
              </svg>
            </button>

            {isMultiSection && (
              <button
                type="button"
                onClick={() => hasNext && onChangeSection(sections[currentIndex + 1].id)}
                disabled={!hasNext}
                aria-label={nextSectionLabel}
                title={nextSectionLabel}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
              >
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.1}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            )}
          </div>

          {/* Tablet & Desktop (>=640px) grouped passage question boxes + arrows */}
          <div
            className={`hidden sm:flex min-w-0 items-center gap-2 ${
              isCompact ? "flex-1 justify-start" : "justify-center"
            }`}
          >
            <div
              className={`flex min-w-0 items-center ${
                isCompact ? "gap-1.5" : "gap-2"
              } overflow-x-auto py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
            >
              {sections.map((sec, idx) => {
                const isActive =
                  sec.id === currentSectionId || (!currentSectionId && idx === 0);
                const rangeLabel = getSectionRange(sec.questions);
                const secAnswered = sec.questions.filter((q) => q.answered).length;
                const allSecAnswered =
                  sec.questions.length > 0 && secAnswered === sec.questions.length;
                const collapseWhenInactive = collapseInactiveBelowWide && !isActive;

                return (
                  <Fragment key={sec.id || idx}>
                    {collapseWhenInactive && (
                      <button
                        type="button"
                        onClick={() => onChangeSection(sec.id)}
                        title={`${sec.label} (${secAnswered}/${sec.questions.length} answered)`}
                        aria-label={`${sec.label}${rangeLabel ? `, questions ${rangeLabel}` : ""} (${secAnswered}/${sec.questions.length} answered)`}
                        className={`inline-flex min-[1360px]:hidden h-9 shrink-0 items-center gap-1 rounded-[12px] border-2 px-2.5 text-xs font-bold leading-none tabular-nums transition-all active:translate-y-[1px] active:shadow-none ${
                          allSecAnswered
                            ? "border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#86EFAC] hover:bg-[#DCFCE7]"
                            : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD]"
                        }`}
                      >
                        <span>P{idx + 1}</span>
                        {rangeLabel && (
                          <span className="hidden lg:inline font-semibold text-[#64748B]">
                            ({rangeLabel})
                          </span>
                        )}
                      </button>
                    )}

                    <div
                      ref={isActive ? activeBoxRef : undefined}
                      className={`${
                        collapseWhenInactive ? "hidden min-[1360px]:flex" : "flex"
                      } h-10 shrink-0 items-center rounded-[14px] border-2 bg-white transition-all ${
                        isCompact ? "gap-[2px] px-1.5" : "gap-[3px] px-2"
                      } ${
                        isActive
                          ? "border-[#1CB0F6] shadow-[0_2px_0_#BAE6FD]"
                          : "border-[#E2E8F0] shadow-[0_2px_0_#E2E8F0] hover:border-[#CBD5E1]"
                      }`}
                    >
                      {sec.questions.map((q) => {
                        const isFocused = isActive && activeQuestionNum === q.num;
                        return (
                          <button
                            key={q.id ?? q.num}
                            ref={isFocused ? activePillRef : undefined}
                            type="button"
                            onClick={() => onSelectQuestion(sec.id, q.num)}
                            aria-label={`Question ${q.num}${q.answered ? " (answered)" : " (unanswered)"}`}
                            aria-current={isFocused ? "step" : undefined}
                            className={`inline-flex items-center justify-center rounded-full border-2 leading-none pt-[1px] tabular-nums transition-all active:scale-95 ${
                              isCompact
                                ? "h-6 min-w-6 px-0.5 text-[11.5px]"
                                : "h-6 min-w-6 px-1 text-[12px]"
                            } ${
                              q.answered
                                ? isFocused
                                  ? "border-[#1D4ED8] bg-[#2563EB] font-bold text-white shadow-[inset_0_0_0_1.5px_#FFFFFF]"
                                  : "border-[#1D4ED8] bg-[#2563EB] font-bold text-white"
                                : isFocused
                                  ? "border-[#1CB0F6] bg-[#EFF6FF] font-bold text-[#1D4ED8]"
                                  : "border-transparent bg-transparent font-semibold text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                            }`}
                          >
                            {q.num}
                          </button>
                        );
                      })}
                    </div>
                  </Fragment>
                );
              })}
            </div>

            {/* Multi-passage prev / next chevron buttons */}
            {isMultiSection && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => hasPrev && onChangeSection(sections[currentIndex - 1].id)}
                  disabled={!hasPrev}
                  aria-label={prevSectionLabel}
                  title={prevSectionLabel}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => hasNext && onChangeSection(sections[currentIndex + 1].id)}
                  disabled={!hasNext}
                  aria-label={nextSectionLabel}
                  title={nextSectionLabel}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* Right: Answered counter + Submit button */}
          <div className="flex shrink-0 items-center justify-end gap-3">
            {totalQuestions > 0 && (
              <span className="hidden md:inline-block min-w-[46px] text-right text-[13px] font-bold leading-none tabular-nums text-[#64748B]">
                {totalAnswered} / {totalQuestions}
              </span>
            )}
            {onSubmit && (
              <button
                type="button"
                onClick={onSubmit}
                disabled={isSubmitting || !canSubmit}
                className={`inline-flex h-10 items-center gap-2 rounded-[12px] border-2 px-4 sm:px-5 text-[13.5px] font-bold leading-none transition-all active:translate-y-[2px] disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100 ${
                  totalAnswered > 0
                    ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8] hover:bg-[#3B82F6] active:shadow-[0_1px_0_#1D4ED8]"
                    : "border-[#CBD5E1] bg-white text-[#334155] shadow-[0_3px_0_#CBD5E1] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_3px_0_#BAE6FD] active:shadow-[0_1px_0_#BAE6FD]"
                }`}
              >
                {isSubmitting ? (
                  <>
                    <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Submitting...</span>
                  </>
                ) : (
                  "Submit"
                )}
              </button>
            )}
          </div>
        </div>
      </nav>
    </>
  );
}
