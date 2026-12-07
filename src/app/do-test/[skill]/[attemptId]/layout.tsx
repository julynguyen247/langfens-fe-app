"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import TopBar from "./components/common/TopBar";
import TimerDisplay from "./components/common/TimerDisplay";
import {
  DoTestUiProvider,
  type TestFontSize,
  useDoTestUi,
} from "./components/common/DoTestUiContext";
import PassageFooter, { type FooterSection } from "./components/reading/PassageFooter";
import NotesPanel from "@/components/NotesPanel";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";
import Modal from "@/components/Modal";
import {
  expandQuestionSubItems,
  normalizeExamPaper,
  sectionQuestions,
} from "@/features/exam/contract";
import type { InternalDeliveryExam } from "@/features/exam/types";

type Skill = "reading" | "listening" | "writing" | "speaking";

const FONT_OPTIONS: Array<{ id: TestFontSize; label: string }> = [
  { id: "sm", label: "S" },
  { id: "md", label: "M" },
  { id: "lg", label: "L" },
  { id: "xl", label: "XL" },
];

export default function DoTestAttemptLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DoTestUiProvider>
      <DoTestAttemptShell>{children}</DoTestAttemptShell>
    </DoTestUiProvider>
  );
}

function DoTestAttemptShell({ children }: { children: React.ReactNode }) {
  const { skill, attemptId } = useParams() as {
    skill: Skill;
    attemptId: string;
  };
  const isAutoGraded = skill === "reading" || skill === "listening";

  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const answeredIds = useAttemptStore((s) => s.answeredIdsByAttempt[attemptId]);
  const isSubmitting = useAttemptStore((s) => s.isSubmitting);
  const setIsSubmitting = useAttemptStore((s) => s.setIsSubmitting);
  const submitHandler = useAttemptStore((s) => s.submitHandlers[attemptId]);
  const clearAttempt = useAttemptStore((s) => s.clear);
  const { setLoading } = useLoadingStore();

  const ui = useDoTestUi()!;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [openConfirm, setOpenConfirm] = useState(false);
  const [submitConfirm, setSubmitConfirm] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const { notesOpen, setNotesOpen } = ui;

  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!notesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotesOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [notesOpen, setNotesOpen]);

  const answeredSet = useMemo(() => new Set(answeredIds ?? []), [answeredIds]);

  const footerSections: FooterSection[] = useMemo(() => {
    if (!attempt || !isAutoGraded) return [];
    const normalized = normalizeExamPaper(
      attempt.paper as unknown as InternalDeliveryExam
    );
    return normalized.sections.map((sec, idx) => {
      const qs = sectionQuestions(sec);
      const items = qs.flatMap((q) =>
        expandQuestionSubItems(q).map((item) => ({
          id: item.key,
          num: item.number,
          answered: answeredSet.has(item.key),
        }))
      );
      const partMatch =
        skill === "listening"
          ? sec.title?.match(/\b(?:section|part)\s*(\d+)\b/i)
          : null;
      return {
        id: sec.id ?? String(idx),
        label:
          skill === "listening"
            ? `Part ${partMatch ? partMatch[1] : idx + 1}`
            : `Passage ${idx + 1}`,
        questions: items,
      };
    });
  }, [attempt, isAutoGraded, answeredSet, skill]);

  const totalQuestions = useMemo(
    () => footerSections.reduce((sum, s) => sum + s.questions.length, 0),
    [footerSections]
  );
  const totalDone = useMemo(
    () =>
      footerSections.reduce(
        (sum, s) => sum + s.questions.filter((q) => q.answered).length,
        0
      ),
    [footerSections]
  );

  const currentSecId =
    searchParams.get("sec") ?? (footerSections.length > 0 ? footerSections[0].id : "");

  const prettySkill =
    skill === "reading"
      ? "Reading"
      : skill === "listening"
        ? "Listening"
        : skill === "writing"
          ? "Writing"
          : "Speaking";

  const testTitle = useMemo(() => {
    const fallbackAttemptTitle = (attempt as { title?: unknown } | undefined)?.title;
    const rawTitle =
      ui.headerTitle?.trim() ||
      attempt?.paper?.title?.trim() ||
      (typeof fallbackAttemptTitle === "string" ? fallbackAttemptTitle.trim() : "");
    if (!rawTitle) return `${prettySkill} Test`;
    if (rawTitle.toLowerCase().includes(prettySkill.toLowerCase())) return rawTitle;
    return (
      <>
        <span className="hidden sm:inline">{prettySkill} — </span>
        {rawTitle}
      </>
    );
  }, [ui.headerTitle, attempt, prettySkill]);

  const gotoSection = (id: string) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set("sec", id);
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
  };

  const handleSelectQuestion = (sectionId: string, num: number) => {
    if (sectionId && sectionId !== currentSecId) {
      gotoSection(sectionId);
    }
    ui.requestJump(num, sectionId);
  };

  const handleExit = () => {
    setOpenConfirm(true);
  };

  const confirmExit = async () => {
    if (isSubmitting) return;

    try {
      setBannerError(null);
      setIsSubmitting(true);
      setLoading(true);

      if (isAutoGraded && attempt) {
        if (!submitHandler) throw new Error("Test answers are still loading.");
        await submitHandler();
        clearAttempt(attemptId);
        router.replace(`/attempts/${attempt.attemptId}`);
        return;
      }

      router.replace("/home");
    } catch {
      setOpenConfirm(false);
      setBannerError("Could not save and submit your answers. Your draft is retained; please try again.");
    } finally {
      setLoading(false);
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting || !attempt) return;

    if (submitHandler) {
      setBannerError(null);
      try {
        await submitHandler();
      } catch {
        setBannerError("Could not save and submit your answers. Your draft is retained; please try again.");
      }
      return;
    }

    setBannerError("Test is still loading. Please wait a moment and try again.");
  };

  const showTimer = isAutoGraded && Boolean(attempt && submitHandler);

  const timerSlot = showTimer ? (
    <TimerDisplay
      startedAt={attempt!.startedAt}
      durationSec={attempt!.durationSec}
      timeLeft={attempt!.timeLeft}
      onTimeUp={confirmExit}
      hidden={!ui.showTimer}
    />
  ) : null;

  const utilityControls = (
    <div className="flex items-center gap-2">
      {isAutoGraded && (
        <button
          type="button"
          onClick={() => {
            setSettingsOpen(false);
            ui.setNotesOpen(!ui.notesOpen);
          }}
          aria-pressed={ui.notesOpen}
          aria-label="View notes"
          title="View notes"
          className={`inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-[12px] border-2 px-2.5 text-[13px] font-bold leading-none transition-all active:translate-y-[1px] active:shadow-none sm:h-8 sm:min-w-0 sm:px-3 ${
            ui.notesOpen
              ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
              : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD]"
          }`}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.9}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
          <span className="hidden sm:inline leading-none">View notes</span>
        </button>
      )}

      <div ref={settingsRef} className="relative">
        <button
          type="button"
          onClick={() => setSettingsOpen((v) => !v)}
          aria-expanded={settingsOpen}
          aria-label="Test settings"
          title="Test settings"
          className={`inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-[12px] border-2 px-2.5 text-[13px] font-bold leading-none transition-all active:translate-y-[1px] active:shadow-none sm:h-8 sm:min-w-0 sm:px-3 ${
            settingsOpen
              ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
              : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD]"
          }`}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.9}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span className="hidden sm:inline leading-none">Settings</span>
        </button>

        {settingsOpen && (
          <div className="absolute right-0 top-full z-[60] mt-2 w-64 space-y-4 rounded-[18px] border-2 border-[#E2E8F0] bg-white p-4 shadow-[0_5px_0_#CBD5E1]">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Text size
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {FONT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => ui.setFontSize(opt.id)}
                    aria-pressed={ui.fontSize === opt.id}
                    aria-label={`Text size ${opt.label}`}
                    className={`inline-flex h-8 items-center justify-center rounded-[10px] border-2 text-xs font-bold transition-all active:translate-y-[1px] active:shadow-none ${
                      ui.fontSize === opt.id
                        ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_2px_0_#1D4ED8]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {isAutoGraded && (
              <div className="flex items-center justify-between border-t-2 border-[#F1F5F9] pt-3">
                <span className="text-xs font-bold text-[#334155]">Show timer</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ui.showTimer}
                  onClick={() => ui.setShowTimer(!ui.showTimer)}
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border-2 transition-colors ${
                    ui.showTimer
                      ? "border-[#1D4ED8] bg-[#2563EB]"
                      : "border-[#CBD5E1] bg-[#E2E8F0]"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-[0_1px_0_rgba(15,23,42,0.16)] transition-transform ${
                      ui.showTimer ? "translate-x-[18px]" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            )}

            {skill === "reading" && (
              <div className="space-y-1.5 border-t-2 border-[#F1F5F9] pt-3 text-[11px] text-[#64748B]">
                <p className="font-bold uppercase tracking-wider text-[#475569]">Shortcuts</p>
                <div className="flex items-center justify-between">
                  <span>Highlight text</span>
                  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-1.5 font-sans text-[11px] font-bold text-[#0F172A] shadow-[0_1px_0_#CBD5E1]">
                    H
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Add note</span>
                  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-1.5 font-sans text-[11px] font-bold text-[#0F172A] shadow-[0_1px_0_#CBD5E1]">
                    N
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Dictionary lookup</span>
                  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-1.5 font-sans text-[11px] font-bold text-[#0F172A] shadow-[0_1px_0_#CBD5E1]">
                    T
                  </kbd>
                </div>
                <div className="flex items-center justify-between">
                  <span>Exit tool mode</span>
                  <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-1.5 font-sans text-[11px] font-bold text-[#0F172A] shadow-[0_1px_0_#CBD5E1]">
                    Esc
                  </kbd>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className="academic-ui flex h-screen flex-col overflow-hidden bg-white">
        <TopBar
          title={testTitle}
          onClose={handleExit}
          centerSlot={timerSlot}
          rightSlot={utilityControls}
        />

        <div className="flex flex-1 min-h-0 w-full flex-col overflow-hidden pt-[56px]">
          {bannerError && (
            <div
              role="alert"
              className="shrink-0 flex items-center justify-between gap-3 border-b-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2 text-xs font-bold text-[#B91C1C]"
            >
              <span>{bannerError}</span>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                aria-label="Dismiss error"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#B91C1C] hover:bg-[#FFE4E6] transition-colors"
              >
                <svg
                  className="h-3.5 w-3.5"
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
          )}
          <div className="flex-1 min-h-0 w-full overflow-hidden">
            {children}
          </div>
        </div>

        {isAutoGraded && attempt && Boolean(submitHandler) && footerSections.length > 0 && (
          <PassageFooter
            sections={footerSections}
            sectionUnit={skill === "listening" ? "part" : "passage"}
            currentSectionId={currentSecId}
            activeQuestionNum={ui.activeQuestionNum}
            onSelectQuestion={handleSelectQuestion}
            onChangeSection={gotoSection}
            onSubmit={() => setSubmitConfirm(true)}
            isSubmitting={isSubmitting}
            canSubmit={Boolean(submitHandler)}
            totalAnswered={totalDone}
            totalQuestions={totalQuestions}
          />
        )}
      </div>

      {/* Notes Slide-Over Drawer */}
      {ui.notesOpen && (
        <div className="academic-ui fixed inset-0 z-[70] flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/25"
            onClick={() => ui.setNotesOpen(false)}
          />
          <aside
            aria-label="Test notes"
            className="relative z-10 flex h-full w-full max-w-sm flex-col border-l-2 border-[#E2E8F0] bg-white shadow-[-6px_0_0_rgba(226,232,240,0.45)]"
          >
            <div className="flex h-[56px] shrink-0 items-center justify-between border-b-2 border-[#E2E8F0] px-5">
              <h2 className="text-sm font-bold text-[#0F172A]">Study Notes</h2>
              <button
                type="button"
                onClick={() => ui.setNotesOpen(false)}
                aria-label="Close notes"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[1px] active:shadow-none"
              >
                <svg
                  className="h-3.5 w-3.5"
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
            <div className="exam-scroll flex-1 overflow-y-auto">
              <NotesPanel
                key={ui.notesVersion}
                attemptId={attemptId}
                sectionId={currentSecId}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      <Modal
        open={openConfirm}
        onClose={() => setOpenConfirm(false)}
        title={skill === "writing" ? "Leave Writing Task?" : "Exit Test?"}
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setOpenConfirm(false)}
              className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
            >
              {skill === "writing" ? "Continue Writing" : "Continue Test"}
            </button>
            <button
              type="button"
              onClick={confirmExit}
              disabled={isSubmitting}
              className={
                skill === "writing"
                  ? "duo-btn-primary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
                  : "inline-flex h-10 items-center justify-center rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] px-4 text-[13.5px] font-bold text-white shadow-[0_4px_0_#B91C1C] transition-all hover:bg-[#EF4444] active:translate-y-[2px] active:shadow-[0_2px_0_#B91C1C] disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
              }
            >
              {skill === "writing"
                ? "Leave Task"
                : isAutoGraded
                  ? "Exit & Submit"
                  : "Exit Without Saving"}
            </button>
          </div>
        }
      >
        <p className="text-sm text-[#334155]">
          {skill === "writing"
            ? "Your draft is saved locally on this device so you can return and continue later. Nothing will be submitted for grading."
            : isAutoGraded
              ? "If you exit now, your test will be submitted and graded immediately."
              : "If you exit now, your progress will not be saved."}
        </p>
      </Modal>

      {/* Submit Confirmation Modal */}
      <Modal
        open={submitConfirm}
        onClose={() => setSubmitConfirm(false)}
        title="Submit Test?"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSubmitConfirm(false)}
              className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-[13.5px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmitConfirm(false);
                void handleSubmit();
              }}
              disabled={isSubmitting}
              className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-[13.5px]"
            >
              Submit
            </button>
          </div>
        }
      >
        <div className="space-y-2.5 text-sm text-[#334155]">
          {isAutoGraded && totalQuestions > 0 && (
            <p className="rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2.5 text-[#0F172A] shadow-[0_2px_0_#BFDBFE]">
              You have answered{" "}
              <span className="font-bold tabular-nums text-[#1D4ED8]">
                {totalDone} / {totalQuestions}
              </span>{" "}
              questions.
              {totalDone < totalQuestions && (
                <span className="mt-0.5 block text-xs font-bold tabular-nums text-[#B45309]">
                  {totalQuestions - totalDone}{" "}
                  {totalQuestions - totalDone === 1 ? "question is" : "questions are"} still unanswered.
                </span>
              )}
            </p>
          )}
          <p>
            Are you sure you want to submit your test? You cannot change your answers after submission.
          </p>
        </div>
      </Modal>
    </>
  );
}
