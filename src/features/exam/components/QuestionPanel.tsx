"use client";

import React, { memo, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import BookmarkButton from "@/components/BookmarkButton";
import { RagFeedbackCard } from "@/components/rag/RagFeedbackCard";
import type { RagFeedbackEnvelope } from "@/types/rag";
import type { AnswerMap, InternalDeliveryQuestion, InternalDeliveryQuestionGroup } from "../types";
import { QuestionRenderer } from "./QuestionRenderer";
import { COMPLETION_ANSWER_TYPES, MATCHING_ANSWER_TYPES, decodeAnswer, encodeAnswer, getBlankKeys, hasAnswer } from "../contract";

export type ReviewResult = {
  questionId: string;
  isCorrect: boolean | null;
  correctAnswer?: string;
  explanation?: string;
  ragFeedback?: RagFeedbackEnvelope;
};

const normalizeMarkdown = (text: string) => text.replace(/\\n/g, "\n").trim();
const comparableText = (text: string) => normalizeMarkdown(text).replace(/\*\*/g, "").replace(/\s+/g, " ");

const QuestionPanel = memo(function QuestionPanel({ questions, attemptId, skill, initialAnswers, answers: controlledAnswers, onAnswersChange, questionGroups, sectionInstructions, isReviewMode = false, reviewData = [] }: {
  questions: InternalDeliveryQuestion[];
  attemptId: string;
  skill?: string;
  initialAnswers?: AnswerMap;
  answers?: AnswerMap;
  onAnswersChange?: (answers: AnswerMap) => void;
  questionGroups?: InternalDeliveryQuestionGroup[] | null;
  sectionInstructions?: string | null;
  isReviewMode?: boolean;
  reviewData?: ReviewResult[];
}) {
  const [localAnswers, setLocalAnswers] = useState<AnswerMap>(initialAnswers ?? {});
  const answers = controlledAnswers ?? localAnswers;
  const answersRef = useRef(answers);
  answersRef.current = answers;
  useEffect(() => { if (initialAnswers) setLocalAnswers(initialAnswers); }, [initialAnswers]);
  const handleAnswer = (id: string, value: string) => {
    if (isReviewMode) return;
    const next = { ...answersRef.current, [id]: value };
    answersRef.current = next;
    if (!controlledAnswers) setLocalAnswers(next);
    onAnswersChange?.(next);
  };
  const reviewMap = new Map(reviewData.map(r => [r.questionId, r]));
  const visibleIds = new Set(questions.map(q => q.id));
  const instructions = new Map<string, string>();
  const groupInstructions = new Map<string, string>();
  for (const group of questionGroups ?? []) {
    const instruction = normalizeMarkdown(group.instructionMd ?? "");
    if (!instruction) continue;
    const first = group.questions?.find(q => q.id && visibleIds.has(q.id));
    if (first?.id) instructions.set(first.id, instruction);
    for (const question of group.questions ?? []) {
      if (question.id) groupInstructions.set(question.id, instruction);
    }
  }
  const sectionText = normalizeMarkdown(sectionInstructions ?? "");
  const showSectionInstructions = sectionText && !Array.from(instructions.values()).some(text => comparableText(text) === comparableText(sectionText));
  return (
    <div className="flex flex-col min-h-0 rounded-[2rem] border-[3px] border-[var(--border)] bg-white text-[var(--foreground)] text-sm">
      <div className="p-4 space-y-4">
        {showSectionInstructions && <div className="prose prose-sm max-w-none rounded-xl border-[2px] border-[var(--border)] bg-slate-50 text-[var(--text-body)] p-4"><ReactMarkdown remarkPlugins={[remarkGfm]}>{sectionText}</ReactMarkdown></div>}
        {questions.map((q, index) => {
          if (!q.id) return <p role="alert" key={index}>Question identity is missing. Please reload the exam.</p>;
          const id = q.id;
          const number = q.displayIdx ?? q.idx;
          let prompt = normalizeMarkdown(q.promptMd ?? "");
          if (!MATCHING_ANSWER_TYPES.has(q.type)) {
            prompt = prompt.replace(new RegExp(`^${number}[.)][ \\t]+`), "");
          }
          const instruction = groupInstructions.get(id);
          const separator = prompt.indexOf("\n\n");
          if (instruction && separator >= 0 && comparableText(prompt.slice(0, separator)) === comparableText(instruction)) {
            prompt = prompt.slice(separator + 2);
          }
          const blankKeys = COMPLETION_ANSWER_TYPES.has(q.type) ? getBlankKeys(q) : [];
          if (blankKeys.length === 1 && blankKeys[0] === "1") prompt = prompt.replace(/\[1\]/g, "______");
          const answer = answers[id] ?? "";
          const value = decodeAnswer({ textAnswer: answer }, q);
          const review = reviewMap.get(id);
          const answered = hasAnswer({ textAnswer: answer }, q);
          const status = review?.isCorrect === true ? "Correct" : !answered ? "Unanswered" : review?.isCorrect === false ? "Wrong" : "Not graded";
          const resolveOptionText = (optionId: string) => {
            const match = q.options?.find(o => o.id?.toLowerCase() === optionId.toLowerCase());
            return match?.contentMd ?? optionId;
          };
          const userText = Array.isArray(value)
            ? (q.type === "FLOW_CHART" ? value.join(" -> ") : value.map(resolveOptionText).join(", "))
            : typeof value === "string"
            ? resolveOptionText(value)
            : value && typeof value === "object" && "steps" in value && Array.isArray((value as any).steps)
            ? (value as any).steps.join(" -> ")
            : Object.entries(value).map(([key, text]) => `[${key}]: ${typeof text === "string" ? text : JSON.stringify(text)}`).join("\n");
          return (
            <div key={id} id={`q-${number}`} className="space-y-3 scroll-mt-24">
              {instructions.get(id) && <div className="prose prose-sm max-w-none whitespace-pre-line rounded-xl border-[2px] border-blue-200 bg-[var(--primary-light)] text-[var(--text-body)] p-4"><ReactMarkdown remarkPlugins={[remarkGfm]}>{instructions.get(id)}</ReactMarkdown></div>}
              <div className="rounded-xl border-[2px] border-[var(--border)] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">Question {number}</span>
                  {isReviewMode ? <span role="status">{status}</span> : <BookmarkButton questionId={id} attemptId={attemptId} skill={skill} questionContent={q.promptMd ?? ""} questionType={q.type} />}
                </div>
                <div className="prose prose-sm max-w-none overflow-x-auto text-[var(--text-body)]"><ReactMarkdown remarkPlugins={[remarkGfm]}>{prompt}</ReactMarkdown></div>
                <QuestionRenderer question={q} value={value} readOnly={isReviewMode} onChange={next => handleAnswer(id, encodeAnswer(next))} />
                {isReviewMode && <div className="grid gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-2 whitespace-pre-wrap">
                  <div><span className="font-semibold">Your answer: </span>{answered ? userText : "Empty"}</div>
                  {review?.correctAnswer && <div><span className="font-semibold">Correct answer: </span>{review.correctAnswer}</div>}
                </div>}
                {isReviewMode && review?.explanation && <ReactMarkdown remarkPlugins={[remarkGfm]}>{review.explanation}</ReactMarkdown>}
                {isReviewMode && review?.ragFeedback && <RagFeedbackCard envelope={review.ragFeedback} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
export default QuestionPanel;
