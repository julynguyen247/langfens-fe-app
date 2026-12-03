"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PassageView from "@/features/exam/components/PassageView";
import QuestionPanel from "@/features/exam/components/QuestionPanel";
import { normalizeExamPaper, sectionQuestions } from "@/features/exam/contract";
import { useExamSession } from "@/features/exam/useExamSession";
import type { InternalDeliveryExam } from "@/features/exam/types";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";

export function ReadingScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const attempt = useAttemptStore(s => s.byId[attemptId]);
  const setSubmitHandler = useAttemptStore(s => s.setSubmitHandler);
  const setIsSubmitting = useAttemptStore(s => s.setIsSubmitting);
  const setLoading = useLoadingStore(s => s.setLoading);
  const [mobileTab, setMobileTab] = useState<"passage" | "questions">("passage");
  const paper = useMemo(() => attempt?.paper ? normalizeExamPaper(attempt.paper as unknown as InternalDeliveryExam) : null, [attempt?.paper]);
  const questions = useMemo(() => paper?.sections.flatMap(sectionQuestions) ?? [], [paper]);
  const session = useExamSession(attemptId, questions);
  const activeSection = paper?.sections.find(s => s.id === search.get("sec")) ?? paper?.sections[0];
  const panelQuestions = useMemo(() => activeSection ? sectionQuestions(activeSection) : [], [activeSection]);
  const doSubmit = useCallback(async () => {
    setIsSubmitting(true); setLoading(true);
    try {
      await session.submit();
      router.replace(`/attempts/${attemptId}`);
    } finally { setIsSubmitting(false); setLoading(false); }
  }, [session.submit, attemptId, router, setLoading, setIsSubmitting]);
  useEffect(() => {
    setSubmitHandler(attemptId, session.ready && !session.error ? doSubmit : undefined);
    return () => setSubmitHandler(attemptId, undefined);
  }, [attemptId, session.ready, session.error, doSubmit, setSubmitHandler]);

  if (session.error) return <p role="alert" className="p-6 text-red-600">{session.error}</p>;
  if (!paper || !activeSection || !session.ready) return <p role="status" className="p-6 text-[var(--text-muted)]">Loading test and saved answers...</p>;
  const passage = activeSection.passageMd?.trim();
  const isGrammar = paper.category === "GRAMMAR";
  const hasPassage = Boolean(passage || (!isGrammar && paper.imageUrl));
  const questionCount = panelQuestions.length;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {hasPassage && (
        <div className="lg:hidden flex shrink-0 border-b-[2px] border-[var(--border)] bg-white">
          {(["passage", "questions"] as const).map(tab => <button key={tab} type="button" onClick={() => setMobileTab(tab)} aria-pressed={mobileTab === tab} className={`flex-1 px-4 py-3 font-bold ${mobileTab === tab ? "text-[var(--primary)] border-b-[2px] border-[var(--primary)] bg-[var(--primary-light)]" : "text-[var(--text-muted)]"}`}>{tab === "passage" ? "Passage" : `Questions (${questionCount})`}</button>)}
        </div>
      )}
      <div className={`grid flex-1 min-h-0 grid-rows-[minmax(0,1fr)] overflow-hidden ${hasPassage ? "lg:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]" : ""}`}>
        {hasPassage && (
          <div className={`min-h-0 overflow-hidden bg-white lg:block lg:border-r-[2px] lg:border-[var(--border)] ${mobileTab === "passage" ? "" : "hidden"}`}>
            <PassageView passage={{ title: activeSection.title || paper.title, content: passage ?? "" }} imageUrl={paper.imageUrl ?? undefined} attemptId={attemptId} sectionId={activeSection.id} />
          </div>
        )}
        <div className={`min-h-0 flex-col overflow-hidden bg-[var(--background)] lg:flex ${!hasPassage || mobileTab === "questions" ? "flex" : "hidden"}`}>
          <div className={`items-center justify-between bg-white border-b-[2px] border-[var(--border)] text-[var(--foreground)] px-6 py-4 ${hasPassage ? "hidden lg:flex" : "flex"}`}>
            <h2 className="font-bold">{isGrammar ? "Grammar questions" : "Questions"}</h2>
            <span className="text-sm text-[var(--text-muted)]">{questionCount} questions</span>
          </div>
          <div className="flex-1 min-h-0 overflow-auto p-4 lg:p-6">
            <div className={hasPassage ? undefined : "mx-auto max-w-3xl"}>
              <QuestionPanel attemptId={attemptId} skill="reading" questions={panelQuestions} questionGroups={activeSection.questionGroups} sectionInstructions={activeSection.instructionsMd} answers={session.answers} onAnswersChange={session.changeAnswers} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
