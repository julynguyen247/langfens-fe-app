"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { InternalDeliveryQuestion, UserAnswerValue } from "@/features/exam/types";
import { normalizeDeliveryQuestion } from "@/features/exam/contract";
import { QuestionRenderer } from "@/features/exam/components/QuestionRenderer";
import { getMeta } from "@/app/admin/_lib/questionTypeRegistry";
import { hasInlineCompletionPrompt } from "@/features/exam/questionFormatting";
import { AdminPreviewFrame } from "./AdminPreviewFrame";

function AdminQuestionPreviewBody({ q }: { q: InternalDeliveryQuestion }) {
  const [value, setValue] = useState<UserAnswerValue>("");
  const inlineCompletion = hasInlineCompletionPrompt(q);
  const promptText = (q.promptMd ?? "").trim();

  return (
    <div>
      {!inlineCompletion && promptText.length > 0 && (
        <div className="prose max-w-none text-sm leading-relaxed text-[#1E293B] mb-4">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{promptText}</ReactMarkdown>
        </div>
      )}
      <QuestionRenderer question={q} value={value} onChange={setValue} />
    </div>
  );
}

export function AdminQuestionPreview({ question, displayIdx }: { question: InternalDeliveryQuestion; displayIdx?: number }) {
  const q = normalizeDeliveryQuestion(question);
  const meta = getMeta(q.type);
  const resetKey = q.id || `${q.type}-${q.idx}`;

  return (
    <AdminPreviewFrame
      title={`Preview Q${displayIdx ?? q.displayIdx ?? q.idx} — ${meta.label}`}
      hint="Interactive — answer like a candidate"
    >
      <AdminQuestionPreviewBody key={resetKey} q={q} />
    </AdminPreviewFrame>
  );
}
