"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Group, Panel } from "react-resizable-panels";
import ReactMarkdown from "react-markdown";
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

export function ListeningScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const setSubmitHandler = useAttemptStore((s) => s.setSubmitHandler);
  const setAnsweredIds = useAttemptStore((s) => s.setAnsweredIds);
  const setIsSubmitting = useAttemptStore((s) => s.setIsSubmitting);
  const setLoading = useLoadingStore((s) => s.setLoading);
  const ui = useDoTestUi();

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
  const activeSection =
    paper?.sections.find((s) => s.id === search.get("sec")) ?? paper?.sections[0];
  const panelQuestions = useMemo(
    () => (activeSection ? sectionQuestions(activeSection) : questions),
    [activeSection, questions]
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
    return <ExamScreenError message={session.error} />;
  }
  if (!paper || !activeSection || !session.ready) {
    return <ExamScreenLoading message="Loading test and saved answers..." />;
  }

  const fontClass = ui ? FONT_SIZE_CLASS_MAP[ui.fontSize] : "text-[15px]";

  return (
    <div className="h-full w-full overflow-hidden bg-white">
      <Group orientation={isDesktop ? "horizontal" : "vertical"} className="h-full">
        <Panel defaultSize={isDesktop ? 42 : 34} minSize={24}>
          <div className="relative h-full min-h-0 overflow-hidden bg-white">
            <div className="exam-scroll h-full min-h-0 overflow-y-auto overscroll-contain bg-white px-6 pt-7 pb-20 sm:px-9 sm:pt-7 focus:outline-none focus-visible:outline-none">
              <div className="mx-auto max-w-[680px] space-y-5">
                <h2 className="text-base font-bold text-[#0F172A]">Listening Audio</h2>
                {paper.sections.map((section, index) => {
                  const isCurrent = section.id === activeSection.id;
                  return (
                    <section
                      key={section.id ?? index}
                      className={`space-y-3 rounded-[20px] border-2 p-4 transition-all ${
                        isCurrent
                          ? "border-[#1CB0F6] bg-[#EFF6FF]/45 shadow-[0_4px_0_#BAE6FD]"
                          : "border-[#E2E8F0] bg-white shadow-[0_4px_0_#E2E8F0]"
                      }`}
                    >
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        {section.title || `Part ${index + 1}`}
                      </h3>
                      {section.audioUrl && <AudioPlayer src={section.audioUrl} />}
                      {section.passageMd && (
                        <div className="prose prose-sm max-w-none text-[#334155]">
                          <ReactMarkdown>{section.passageMd}</ReactMarkdown>
                        </div>
                      )}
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

        <ExamSplitHandle orientation={isDesktop ? "horizontal" : "vertical"} />

        <Panel defaultSize={isDesktop ? 58 : 66} minSize={30}>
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
        </Panel>
      </Group>
    </div>
  );
}
