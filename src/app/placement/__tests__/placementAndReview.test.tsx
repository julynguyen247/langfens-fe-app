// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchAttemptResult: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  panelProps: [] as Array<Record<string, unknown>>,
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ attemptId: "att-placement-1" }),
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  motion: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div>,
  },
}));

vi.mock("@/app/speaking/roleplay/useScopedAudioRecorder", () => ({
  useScopedAudioRecorder: () => ({
    status: "idle",
    recorderError: "",
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    mediaBlobUrl: undefined,
    clearBlobUrl: vi.fn(),
  }),
}));

vi.mock("react-resizable-panels", () => ({
  Group: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="resizable-group" className={className}>{children}</div>
  ),
  Panel: ({ children, ...rest }: { children: React.ReactNode; [k: string]: unknown }) => {
    mocks.panelProps.push(rest);
    return <div data-testid="resizable-panel">{children}</div>;
  },
}));

vi.mock("@/features/exam/useExamSession", () => ({
  useExamSession: () => ({
    ready: true,
    error: null,
    answers: {},
    changeAnswers: vi.fn(),
    submit: vi.fn(),
  }),
}));

vi.mock("@/features/exam/resultApi", () => ({
  fetchAttemptResult: mocks.fetchAttemptResult,
}));

vi.mock("@/components/BookmarkButton", () => ({ default: () => null }));
vi.mock("@/components/rag/RagFeedbackCard", () => ({ RagFeedbackCard: () => null }));
vi.mock("@/services/attempts", () => ({ getAttemptDetail: vi.fn(), startAttempt: vi.fn() }));
vi.mock("@/services/speaking", () => ({ uploadFile: vi.fn() }));

import MultiSkillAttemptPage from "../[attemptId]/page";
import { GrammarBatchView } from "@/app/attempts/[attemptId]/components/grammar/GrammarBatchView";
import { AttemptReview } from "@/features/exam/components/AttemptReview";
import PassageView from "@/features/exam/components/PassageView";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { normalizeExamPaper } from "@/features/exam/contract";
import type { AttemptResultData, InternalDeliveryExam } from "@/features/exam/types";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

async function renderEl(el: React.ReactNode) {
  await act(async () => {
    root.render(el);
    await tick(25);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.panelProps = [];
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as any;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("Placement, Grammar empty state, AttemptReview transcript, and PassageView Lookup regressions", () => {
  it("renders Placement Listening with percentage Panel sizes + full-width audio and Writing target 150 words", async () => {
    useAttemptStore.setState({
      byId: {
        "att-placement-1": {
          attemptId: "att-placement-1",
          durationSec: 3600,
          timeLeft: 3600,
          paper: {
            id: "exam-place",
            slug: "english-placement-a2-c1-sample-01",
            title: "English Placement Test",
            category: "PLACEMENT",
            level: "B1",
            durationMin: 60,
            sections: [
              {
                id: "sec-read",
                idx: 1,
                title: "Reading – The Story of Coffee",
                passageMd: "Coffee began in Ethiopia.",
                questions: [
                  { id: "q-r1", idx: 1, type: "TRUE_FALSE_NOT_GIVEN", skill: "READING", difficulty: 1, promptMd: "Q1", options: [] },
                ],
              },
              {
                id: "sec-list",
                idx: 2,
                title: "Listening – Choosing an Online Course",
                audioUrl: "/media/audio/placement-listening-online-course.mp3",
                instructionsMd: "Listen carefully.",
                questions: [
                  { id: "q-l1", idx: 1, type: "MULTIPLE_CHOICE_SINGLE", skill: "LISTENING", difficulty: 1, promptMd: "Q1", options: [] },
                ],
              },
              {
                id: "sec-write",
                idx: 3,
                title: "Writing – Short Essay",
                instructionsMd: "Recommended time: **15–20 minutes**.",
                questions: [
                  {
                    id: "q-w1",
                    idx: 1,
                    type: "SHORT_ANSWER",
                    skill: "WRITING",
                    difficulty: 4,
                    promptMd: "Write **120–150 words** describing advantages and disadvantages.",
                    options: [],
                  },
                ],
              },
            ],
          },
        } as any,
      },
    });

    await renderEl(<MultiSkillAttemptPage />);

    // Switch to Listening tab
    mocks.panelProps = [];
    const listeningBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Listening"
    )!;
    await act(async () => {
      listeningBtn.click();
      await tick(15);
    });

    const group = container.querySelector('[data-testid="resizable-group"]');
    expect(group?.parentElement?.className).toContain("flex-col");
    expect(group?.className).toContain("w-full");
    expect(mocks.panelProps.map((p) => p.defaultSize)).toEqual(["45%", "55%"]);
    const audio = container.querySelector("audio");
    expect(audio).not.toBeNull();
    expect(audio?.className).toContain("w-full");

    // Switch to Writing tab -> target must be 150, NOT 250
    const writingBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Writing"
    )!;
    await act(async () => {
      writingBtn.click();
      await tick(15);
    });

    expect(container.textContent).toContain("Target: 150 words");
    expect(container.textContent).toContain("0 / 150");
  });

  it("GrammarBatchView shows matched grammarRules and positive empty state when errors are empty", async () => {
    await renderEl(
      <GrammarBatchView
        analysis={{ phase: "done", rows: [], categoryCounts: {}, failedCount: 0 }}
        onRetry={vi.fn()}
        essayErrors={[]}
        grammarRules={[
          { id: "rule-1", category: "tense", text: "Use present perfect for actions continuing to the present." },
        ]}
      />
    );

    expect(container.textContent).toContain("No grammar issues detected");
    expect(container.textContent).toContain("No inline grammar errors detected in this essay.");
    expect(container.textContent).toContain("Matched grammar rules");
    expect(container.textContent).toContain("Use present perfect for actions continuing to the present.");
  });

  it("AttemptReview renders Listening section transcriptMd in left pane", async () => {
    const paper = normalizeExamPaper({
      id: "exam-list-1",
      slug: "listening-1",
      title: "Listening Practice 1",
      category: "IELTS",
      level: "B2",
      durationMin: 30,
      sections: [
        {
          id: "sec-1",
          idx: 1,
          title: "Part 1: Online Course",
          audioUrl: "/media/audio/placement-listening-online-course.mp3",
          instructionsMd: "Listen to the recording.",
          passageMd: "Generic listening instructions.",
          transcriptMd: "**Advisor:** Good morning, LanguageHub support, this is Maria.",
          questions: [
            {
              id: "q-1",
              idx: 1,
              type: "MULTIPLE_CHOICE_SINGLE",
              skill: "LISTENING",
              difficulty: 1,
              promptMd: "Who answers the call?",
              options: [{ id: "o1", idx: 1, contentMd: "Maria" }],
            },
          ],
        },
      ],
    } as unknown as InternalDeliveryExam);

    const mockResult: AttemptResultData = {
      attemptId: "att-list-1",
      status: "SUBMITTED",
      totalQuestion: 1,
      correctCount: 1,
      ieltsBand: 7.0,
      paper,
      answers: [
        { questionId: "q-1", sectionId: "sec-1", idx: 1, isCorrect: true, selectedOptionIds: ["o1"] },
      ],
    };
    mocks.fetchAttemptResult.mockResolvedValue(mockResult);

    await renderEl(<AttemptReview attemptId="att-list-1" />);

    expect(container.textContent).toContain("Good morning, LanguageHub support, this is Maria.");
    expect(container.textContent).toContain("Part 1: Online Course — Transcript");
  });

  it("PassageView keeps existing highlights intact when clicked/double-clicked in Lookup mode (vocabulary)", async () => {
    await renderEl(
      <PassageView
        passage={{ title: "Coffee", content: "Coffee began in Ethiopia." }}
        activeMode="vocabulary"
        hideToolbar
        hideLocalControls
        disableVocabularyExtractor
      />
    );

    const article = container.querySelector("article")!;
    const p = article.querySelector("p")!;
    const mark = document.createElement("mark");
    mark.textContent = "Ethiopia";
    p.appendChild(mark);

    await act(async () => {
      mark.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, detail: 1 }));
      mark.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, detail: 2 }));
      mark.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
    });

    // Highlight MUST still exist after click & double-click in Lookup mode
    expect(article.querySelector("mark")?.textContent).toBe("Ethiopia");
  });
});
