"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Group, Panel } from "react-resizable-panels";
import AudioPlayer from "@/features/exam/components/AudioPlayer";
import ExamSplitHandle from "@/features/exam/components/ExamSplitHandle";
import QuestionPanel from "@/features/exam/components/QuestionPanel";
import {
  expandQuestionSubItems,
  normalizeExamPaper,
  sectionQuestions,
} from "@/features/exam/contract";
import { useExamSession } from "@/features/exam/useExamSession";
import type { InternalDeliveryExam } from "@/features/exam/types";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";
import {
  FONT_SIZE_CLASS_MAP,
  useDoTestUi,
} from "../components/common/DoTestUiContext";
import { ExamScreenError, ExamScreenLoading } from "./shared";

function getSectionPartNumber(title: string | undefined, index: number): string {
  const match = title?.match(/\b(?:section|part)\s*(\d+)\b/i);
  return match ? match[1] : String(index + 1);
}

export function ListeningScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const setSubmitHandler = useAttemptStore((s) => s.setSubmitHandler);
  const setAnsweredIds = useAttemptStore((s) => s.setAnsweredIds);
  const setIsSubmitting = useAttemptStore((s) => s.setIsSubmitting);
  const setLoading = useLoadingStore((s) => s.setLoading);
  const ui = useDoTestUi();
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const [isDesktop, setIsDesktop] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    setIsDesktop(mq.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const paper = useMemo(
    () =>
      attempt?.paper
        ? normalizeExamPaper(attempt.paper as unknown as InternalDeliveryExam)
        : null,
    [attempt?.paper]
  );
  const questions = useMemo(
    () => paper?.sections.flatMap(sectionQuestions) ?? [],
    [paper]
  );
  const activeIndex = useMemo(() => {
    if (!paper?.sections.length) return 0;
    const found = paper.sections.findIndex((s) => s.id === search.get("sec"));
    return found >= 0 ? found : 0;
  }, [paper, search]);
  const activeSection = paper?.sections[activeIndex];
  const panelQuestions = useMemo(
    () => (activeSection ? sectionQuestions(activeSection) : questions),
    [activeSection, questions]
  );

  const switchToSection = useCallback(
    (sectionId: string) => {
      if (!sectionId) return;
      const nextParams = new URLSearchParams(search.toString());
      nextParams.set("sec", sectionId);
      router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false });
    },
    [pathname, router, search]
  );

  const session = useExamSession(attemptId, questions);

  const answeredKeys = useMemo(() => {
    const keys: string[] = [];
    for (const q of questions) {
      const answer = q.id ? { textAnswer: session.answers[q.id] ?? "" } : undefined;
      for (const item of expandQuestionSubItems(q, answer)) {
        if (item.answered) keys.push(item.key);
      }
    }
    return keys;
  }, [questions, session.answers]);

  useEffect(() => {
    setAnsweredIds(attemptId, answeredKeys);
  }, [attemptId, answeredKeys, setAnsweredIds]);

  useEffect(() => {
    const jump = ui?.pendingJump;
    if (!jump || !session.ready) return;
    if (jump.sectionId && activeSection?.id && jump.sectionId !== activeSection.id) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      document.getElementById(`q-${jump.num}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      ui?.clearPendingJump();
    });
    return () => cancelAnimationFrame(frame);
  }, [ui?.pendingJump, activeSection?.id, session.ready, ui]);

  useEffect(() => {
    if (!isDesktop || !session.ready || !activeSection) return;
    const key = activeSection.id ?? String(activeIndex);
    sectionRefs.current[key]?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [activeSection?.id, activeIndex, isDesktop, session.ready, activeSection]);

  const doSubmit = useCallback(async () => {
    setIsSubmitting(true);
    setLoading(true);
    try {
      await session.submit();
      router.replace(`/attempts/${attemptId}`);
    } finally {
      setIsSubmitting(false);
      setLoading(false);
    }
  }, [session.submit, attemptId, router, setLoading, setIsSubmitting]);

  useEffect(() => {
    setSubmitHandler(
      attemptId,
      session.ready && !session.error ? doSubmit : undefined
    );
    return () => setSubmitHandler(attemptId, undefined);
  }, [attemptId, session.ready, session.error, doSubmit, setSubmitHandler]);

  if (session.error) {
    return (
      <ExamScreenError
        message={session.error}
        attemptId={attemptId}
        skill="listening"
        showReviewAction={session.error.toLowerCase().includes("already been submitted")}
        practiceHref="/practice/listening"
        practiceLabel="Back to Listening Practice"
      />
    );
  }
  if (!paper || !activeSection || !session.ready) {
    return <ExamScreenLoading message="Loading test and saved answers..." />;
  }

  const fontClass = ui ? FONT_SIZE_CLASS_MAP[ui.fontSize] : "text-[15px]";
  const isMultiPart = paper.sections.length > 1;
  const activePartNum = getSectionPartNumber(activeSection.title, activeIndex);
  const mobileActiveBadge = isMultiPart
    ? `Active · Part ${activeIndex + 1} of ${paper.sections.length}`
    : `Active · Part ${activePartNum}`;

  const questionsPane = (
    <div className="relative h-full min-h-0 overflow-hidden bg-white">
      <div
        className={`exam-scroll h-full min-h-0 overflow-y-auto overscroll-contain bg-white px-6 pt-7 pb-20 sm:px-9 sm:pt-7 focus:outline-none focus-visible:outline-none ${fontClass}`}
      >
        <div className="mx-auto max-w-[680px]">
          <QuestionPanel
            attemptId={attemptId}
            skill="listening"
            questions={panelQuestions}
            questionGroups={activeSection.questionGroups}
            sectionInstructions={activeSection.instructionsMd}
            answers={session.answers}
            onAnswersChange={session.changeAnswers}
          />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white via-white/80 to-transparent"
      />
    </div>
  );

  if (!isDesktop) {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-white">
        <div className="shrink-0 space-y-2.5 border-b-2 border-[#E2E8F0] bg-[#F8FAFC]/80 px-4 pt-3 pb-3.5">
          <div className="flex items-start justify-between gap-2">
            <h2 className="min-w-0 flex-1 text-sm font-bold leading-snug text-[#0F172A]">
              {activeSection.title || `Part ${activePartNum}`}
            </h2>
            <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
              {mobileActiveBadge}
            </span>
          </div>

          {isMultiPart && (
            <div
              role="group"
              aria-label="Listening parts"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {paper.sections.map((section, index) => {
                const isCurrent = section.id
                  ? section.id === activeSection.id
                  : index === activeIndex;
                const partNum = getSectionPartNumber(section.title, index);
                return (
                  <button
                    key={section.id ?? index}
                    type="button"
                    aria-pressed={isCurrent}
                    disabled={!section.id}
                    onClick={() => section.id && switchToSection(section.id)}
                    className={`inline-flex min-h-8 shrink-0 items-center justify-center rounded-full border-2 px-3 py-1 text-xs font-bold leading-none transition-all active:translate-y-[1px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6] ${
                      isCurrent
                        ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                        : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
                    }`}
                  >
                    Part {partNum}
                  </button>
                );
              })}
            </div>
          )}

          {activeSection.audioUrl && <AudioPlayer src={activeSection.audioUrl} />}
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden bg-white">
          {questionsPane}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden bg-white">
      <Group key="desktop-listening" orientation="horizontal" className="h-full">
        <Panel defaultSize="40%" minSize="28%">
          <div className="relative h-full min-h-0 overflow-hidden bg-white">
            <div className="exam-scroll h-full min-h-0 overflow-y-auto overscroll-contain bg-white px-6 pt-7 pb-20 sm:px-9 sm:pt-7 focus:outline-none focus-visible:outline-none">
              <div className="mx-auto max-w-[680px] space-y-5">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[#0F172A]">Listening Audio</h2>
                  <p className="text-xs font-medium leading-relaxed text-[#64748B]">
                    Play the highlighted recording while answering the questions on the right.
                    {isMultiPart ? " Select another section to switch parts." : ""}
                  </p>
                </div>
                {paper.sections.map((section, index) => {
                  const isCurrent = section.id
                    ? section.id === activeSection.id
                    : index === activeIndex;
                  const partNum = getSectionPartNumber(section.title, index);
                  const sectionKey = section.id ?? String(index);
                  return (
                    <section
                      key={sectionKey}
                      ref={(el) => {
                        sectionRefs.current[sectionKey] = el;
                      }}
                      className={`space-y-3 rounded-[20px] border-2 p-4 transition-all ${
                        isCurrent
                          ? "border-[#1CB0F6] bg-[#EFF6FF]/45 shadow-[0_4px_0_#BAE6FD]"
                          : "border-[#E2E8F0] bg-white shadow-[0_4px_0_#E2E8F0]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          {section.title || `Part ${partNum}`}
                        </h3>
                        {isCurrent ? (
                          <span className="inline-flex shrink-0 items-center rounded-full border border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                            Active Part
                          </span>
                        ) : (
                          isMultiPart &&
                          section.id && (
                            <button
                              type="button"
                              onClick={() => switchToSection(section.id!)}
                              className="inline-flex h-8 shrink-0 items-center rounded-full border-2 border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#334155] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6]"
                            >
                              View questions
                            </button>
                          )
                        )}
                      </div>
                      {section.audioUrl && <AudioPlayer src={section.audioUrl} />}
                    </section>
                  );
                })}
              </div>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white via-white/80 to-transparent"
            />
          </div>
        </Panel>

        <ExamSplitHandle
          orientation="horizontal"
          label="Resize audio and questions panels"
        />

        <Panel defaultSize="60%" minSize="40%">
          {questionsPane}
        </Panel>
      </Group>
    </div>
  );
}
