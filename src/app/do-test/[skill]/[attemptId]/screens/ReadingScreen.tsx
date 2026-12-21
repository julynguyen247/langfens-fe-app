"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Group, Panel } from "react-resizable-panels";
import ExamSplitHandle from "@/features/exam/components/ExamSplitHandle";
import PassageView, {
  type PassageHeadingSlot,
} from "@/features/exam/components/PassageView";
import ReadingToolbar, { type ToolMode } from "@/components/ReadingToolbar";
import QuestionPanel from "@/features/exam/components/QuestionPanel";
import {
  decodeAnswer,
  encodeAnswer,
  expandQuestionSubItems,
  normalizeExamPaper,
  sectionQuestions,
  sortAnswerKeys,
} from "@/features/exam/contract";
import { useExamSession } from "@/features/exam/useExamSession";
import type { InternalDeliveryExam, InternalDeliveryQuestion } from "@/features/exam/types";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";
import {
  FONT_SIZE_CLASS_MAP,
  useDoTestUi,
} from "../components/common/DoTestUiContext";
import { ExamScreenError, ExamScreenLoading } from "./shared";

function parseChoiceKeyAndLabel(contentMd: string, idx: number) {
  const match = contentMd
    .trim()
    .match(/^\[([a-z0-9]+)\](?=$|\s)|^([a-z0-9]+)(?:[.)\-:]\s*|$)/i);
  const key = match?.[1] ?? match?.[2] ?? String(idx);
  const cleanLabel =
    contentMd
      .replace(new RegExp(`^(\\[${key}\\]|${key}[.)\\-:])\\s*`, "i"), "")
      .trim() || contentMd;
  return { key, cleanLabel };
}

function extractParagraphKey(label: string, fallbackIndex: number, passageKeys: Set<string>): string {
  const m = label.match(/(?:Paragraph|Section)\s+([A-Z]|\d+)\b/i);
  if (m) {
    const k = m[1].toUpperCase();
    if (passageKeys.has(k)) return k;
    // Map "Paragraph 1" -> "A" if passage uses letter markers
    if (/^\d+$/.test(k)) {
      const asLetter = String.fromCharCode(64 + Number(k));
      if (passageKeys.has(asLetter)) return asLetter;
    }
    return k;
  }
  if (/^[A-Z]$/i.test(label.trim())) return label.trim().toUpperCase();
  const letter = String.fromCharCode(65 + (fallbackIndex % 26));
  if (passageKeys.has(letter)) return letter;
  const num = String(fallbackIndex + 1);
  if (passageKeys.has(num)) return num;
  return letter;
}

// ponytail: mirror PassageView's paragraph-marker rules so we only hide MatchingCard slots when every target matches a rendered drop zone
function extractPassageParagraphKeys(passageMd: string | null | undefined): Set<string> {
  const keys = new Set<string>();
  if (!passageMd) return keys;
  const normalized = passageMd.replace(/\\n/g, "\n");
  for (const m of normalized.matchAll(/(?:^|\n)#{1,4}\s+(?:Paragraph\s+([A-Z]|\d+)|([A-Z]))\.?\s*(?:\n|$)/gi)) {
    const k = (m[1] ?? m[2] ?? "").toUpperCase();
    if (k) keys.add(k);
  }
  for (const m of normalized.matchAll(/(?:^|\n)\s*\[([A-Z]|\d+)\]\s+/g)) {
    if (m[1]) keys.add(m[1].toUpperCase());
  }
  for (const m of normalized.matchAll(/(?:^|\n)\s*\*\*(?:Paragraph\s+([A-Z]|\d+)|([A-Z]))\.?\*\*/gi)) {
    const k = (m[1] ?? m[2] ?? "").toUpperCase();
    if (k) keys.add(k);
  }
  return keys;
}

export function ReadingScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const setSubmitHandler = useAttemptStore((s) => s.setSubmitHandler);
  const setAnsweredIds = useAttemptStore((s) => s.setAnsweredIds);
  const setIsSubmitting = useAttemptStore((s) => s.setIsSubmitting);
  const setLoading = useLoadingStore((s) => s.setLoading);
  const ui = useDoTestUi();

  const [mobileTab, setMobileTab] = useState<"passage" | "questions">("passage");
  const [isDesktop, setIsDesktop] = useState(true);
  const [activeMode, setActiveMode] = useState<ToolMode>(null);
  const [selectedHeadingChip, setSelectedHeadingChip] = useState<string | null>(null);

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
  const session = useExamSession(attemptId, questions);
  const activeSection =
    paper?.sections.find((s) => s.id === search.get("sec")) ?? paper?.sections[0];
  const panelQuestions = useMemo(
    () => (activeSection ? sectionQuestions(activeSection) : []),
    [activeSection]
  );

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

  // Respond to bottom PassageFooter question clicks (including cross-passage jumps)
  useEffect(() => {
    const jump = ui?.pendingJump;
    if (!jump || !session.ready) return;
    if (jump.sectionId && activeSection?.id && jump.sectionId !== activeSection.id) {
      return;
    }
    setMobileTab("questions");
    const frame = requestAnimationFrame(() => {
      document.getElementById(`q-${jump.num}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      ui?.clearPendingJump();
    });
    return () => cancelAnimationFrame(frame);
  }, [ui?.pendingJump, activeSection?.id, session.ready, ui]);

  // Build synced PassageView Matching Heading drop-slots (pure UI binding to session.answers)
  const { headingSlots, allHeadingSlotsMatched } = useMemo<{
    headingSlots: Record<string, PassageHeadingSlot> | undefined;
    allHeadingSlotsMatched: boolean;
  }>(() => {
    const headingQs = panelQuestions.filter(
      (q): q is InternalDeliveryQuestion & { id: string } =>
        q.type === "MATCHING_HEADING" && Boolean(q.id)
    );
    if (headingQs.length === 0) return { headingSlots: undefined, allHeadingSlotsMatched: false };

    const passageKeys = extractPassageParagraphKeys(activeSection?.passageMd);
    const slots: Record<string, PassageHeadingSlot> = {};
    let totalTargets = 0;
    let matchedTargets = 0;

    const resolveChoiceText = (q: InternalDeliveryQuestion, key: string) => {
      if (!key) return undefined;
      for (const [idx, opt] of (q.options ?? []).entries()) {
        const parsed = parseChoiceKeyAndLabel(opt.contentMd, idx + 1);
        if (parsed.key.toLowerCase() === key.toLowerCase()) return parsed.cleanLabel;
      }
      return key;
    };

    if (headingQs.length === 1) {
      const q = headingQs[0];
      const decoded = decodeAnswer({ textAnswer: session.answers[q.id] ?? "" }, q);
      const dict: Record<string, string> =
        decoded && typeof decoded === "object" && !Array.isArray(decoded)
          ? (decoded as Record<string, string>)
          : {};
      const expanded = expandQuestionSubItems(q);
      const numBySubKey = new Map<string, number>();
      for (const item of expanded) {
        const sep = item.key.indexOf("::");
        if (sep >= 0) numBySubKey.set(item.key.slice(sep + 2), item.number);
      }
      const pairKeys = sortAnswerKeys(Object.keys(q.matchPairs ?? {}));
      const promptLines = Array.from(
        (q.promptMd ?? "").replace(/\\n/g, "\n").matchAll(/^(\d+)[.)]\s+(.+)$/gm)
      );
      const targets =
        pairKeys.length > 0
          ? pairKeys.map((k, i) => ({
              key: k,
              label:
                promptLines.find((m) => m[1] === k)?.[2] ||
                q.matchPairs?.[k]?.[1] ||
                `Paragraph ${String.fromCharCode(65 + i)}`,
            }))
          : promptLines.map((m) => ({ key: m[1], label: m[2] }));

      targets.forEach((t, idx) => {
        totalTargets++;
        const letter = extractParagraphKey(t.label, idx, passageKeys);
        if (passageKeys.has(letter)) matchedTargets++;
        const currentKey = dict[t.key] ?? "";
        const expandedNum =
          numBySubKey.get(t.key) ?? (expanded.length === 1 ? expanded[0].number : undefined);
        const slotNum = expandedNum !== undefined ? String(expandedNum) : t.key;
        const assign = (choiceKey: string) => {
          session.changeAnswers({
            ...session.answers,
            [q.id]: encodeAnswer({ ...dict, [t.key]: choiceKey }),
          });
        };
        slots[letter] = {
          slotNumber: slotNum,
          anchorNum: expandedNum,
          selectedKey: currentKey,
          selectedText: resolveChoiceText(q, currentKey),
          onAssignKey: assign,
          onClickSlot: () => {
            if (selectedHeadingChip) {
              assign(selectedHeadingChip);
              setSelectedHeadingChip(null);
            }
          },
          onClear: () => assign(""),
        };
      });
    } else {
      // Legacy multi-question MATCHING_HEADING (one question per paragraph)
      headingQs.forEach((q, idx) => {
        totalTargets++;
        const decoded = decodeAnswer({ textAnswer: session.answers[q.id] ?? "" }, q);
        const dict: Record<string, string> =
          decoded && typeof decoded === "object" && !Array.isArray(decoded)
            ? (decoded as Record<string, string>)
            : {};
        const targetKey = Object.keys(q.matchPairs ?? {})[0] ?? "1";
        const letter = extractParagraphKey(q.promptMd ?? "", idx, passageKeys);
        if (passageKeys.has(letter)) matchedTargets++;
        const currentKey = dict[targetKey] ?? (typeof decoded === "string" ? decoded : "");
        const expandedNum = expandQuestionSubItems(q)[0]?.number ?? (q.displayIdx ?? q.idx);
        const assign = (choiceKey: string) => {
          session.changeAnswers({
            ...session.answers,
            [q.id]: encodeAnswer({ ...dict, [targetKey]: choiceKey }),
          });
        };
        slots[letter] = {
          slotNumber: String(expandedNum),
          anchorNum: expandedNum,
          selectedKey: currentKey,
          selectedText: resolveChoiceText(q, currentKey),
          onAssignKey: assign,
          onClickSlot: () => {
            if (selectedHeadingChip) {
              assign(selectedHeadingChip);
              setSelectedHeadingChip(null);
            }
          },
          onClear: () => assign(""),
        };
      });
    }

    return {
      headingSlots: Object.keys(slots).length > 0 ? slots : undefined,
      allHeadingSlotsMatched: totalTargets > 0 && matchedTargets === totalTargets,
    };
  }, [panelQuestions, activeSection?.passageMd, session.answers, session.changeAnswers, selectedHeadingChip]);

  const panelSubItems = useMemo(
    () =>
      panelQuestions.flatMap((q) =>
        expandQuestionSubItems(
          q,
          q.id ? { textAnswer: session.answers[q.id] ?? "" } : undefined
        )
      ),
    [panelQuestions, session.answers]
  );

  const panelAnsweredCount = useMemo(
    () => panelSubItems.filter((item) => item.answered).length,
    [panelSubItems]
  );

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
        skill="reading"
        showReviewAction={session.error.toLowerCase().includes("already been submitted")}
      />
    );
  }
  if (!paper || !activeSection || !session.ready) {
    return <ExamScreenLoading message="Loading test and saved answers..." />;
  }

  const passage = activeSection.passageMd?.trim();
  const isGrammar = paper.category === "GRAMMAR";
  const hasPassage = Boolean(passage || (!isGrammar && paper.imageUrl));
  const questionCount = panelSubItems.length;
  const fontClass = ui ? FONT_SIZE_CLASS_MAP[ui.fontSize] : "text-[15px]";

  const questionColumn = (
    <div className="relative h-full min-h-0 overflow-hidden bg-white">
      <div
        className={`exam-scroll h-full min-h-0 overflow-y-auto overscroll-contain bg-white px-6 pt-7 pb-20 sm:px-9 sm:pt-7 focus:outline-none focus-visible:outline-none ${fontClass}`}
      >
        <div className={hasPassage ? "mx-auto max-w-[680px]" : "mx-auto max-w-3xl"}>
          <QuestionPanel
            attemptId={attemptId}
            skill="reading"
            questions={panelQuestions}
            questionGroups={activeSection.questionGroups}
            sectionInstructions={activeSection.instructionsMd}
            answers={session.answers}
            onAnswersChange={session.changeAnswers}
            selectedHeadingChip={selectedHeadingChip}
            onSelectHeadingChip={setSelectedHeadingChip}
            hasPassageHeadingSlots={isDesktop && allHeadingSlotsMatched}
          />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white via-white/80 to-transparent"
      />
    </div>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white">
      {/* Mobile Passage / Questions switcher */}
      {hasPassage && (
        <div className="flex shrink-0 gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 lg:hidden">
          {(["passage", "questions"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMobileTab(tab)}
              aria-pressed={mobileTab === tab}
              className={`inline-flex h-9 flex-1 items-center justify-center rounded-[12px] border-2 px-3 text-sm font-bold tabular-nums transition-all active:translate-y-[1px] active:shadow-none ${
                mobileTab === tab
                  ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                  : "border-[#E2E8F0] bg-white text-[#475569] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD]"
              }`}
            >
              {tab === "passage"
                ? "Passage"
                : `Questions (${panelAnsweredCount}/${questionCount})`}
            </button>
          ))}
        </div>
      )}

      {hasPassage && isDesktop ? (
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Docked left gutter tools column (Highlight / Notes / Lookup) */}
          <ReadingToolbar
            activeMode={activeMode}
            onModeChange={setActiveMode}
            onNoteSaved={ui?.bumpNotesVersion}
            attemptId={attemptId}
            sectionId={activeSection.id}
          />

          <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
            <Group orientation="horizontal" className="h-full">
              <Panel defaultSize="50%" minSize="30%">
                <div className="h-full min-h-0 overflow-hidden bg-white">
                  <PassageView
                    passage={{
                      title: activeSection.title || paper.title,
                      content: passage ?? "",
                    }}
                    imageUrl={paper.imageUrl ?? undefined}
                    attemptId={attemptId}
                    sectionId={activeSection.id}
                    activeMode={activeMode}
                    onModeChange={setActiveMode}
                    hideToolbar
                    hideLocalControls
                    disableVocabularyExtractor
                    fontSizeClass={fontClass}
                    headingSlots={headingSlots}
                  />
                </div>
              </Panel>

              <ExamSplitHandle
                orientation="horizontal"
                label="Resize passage and questions panels"
              />

              <Panel defaultSize="50%" minSize="30%">
                {questionColumn}
              </Panel>
            </Group>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-hidden">
          {hasPassage && mobileTab === "passage" ? (
            <div className="h-full min-h-0 overflow-hidden bg-white">
              <PassageView
                passage={{
                  title: activeSection.title || paper.title,
                  content: passage ?? "",
                }}
                imageUrl={paper.imageUrl ?? undefined}
                attemptId={attemptId}
                sectionId={activeSection.id}
                activeMode={activeMode}
                onModeChange={setActiveMode}
                hideLocalControls
                disableVocabularyExtractor
                fontSizeClass={fontClass}
                onNoteSaved={ui?.bumpNotesVersion}
                headingSlots={headingSlots}
              />
            </div>
          ) : (
            questionColumn
          )}
        </div>
      )}
    </div>
  );
}
