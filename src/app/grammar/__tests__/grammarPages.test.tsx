import React from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  pushMock,
  replaceMock,
  paramsMock,
  getPublicExamsMock,
  getCoursesMock,
  getAttemptMock,
  getAttemptDetailMock,
  startAttemptMock,
  fetchAttemptResultMock,
  useExamSessionMock,
  apisAiPostMock,
  attemptStoreState,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  paramsMock: { attemptId: "att-1" },
  getPublicExamsMock: vi.fn(),
  getCoursesMock: vi.fn(),
  getAttemptMock: vi.fn(),
  getAttemptDetailMock: vi.fn(),
  startAttemptMock: vi.fn(),
  fetchAttemptResultMock: vi.fn(),
  useExamSessionMock: vi.fn(),
  apisAiPostMock: vi.fn(),
  attemptStoreState: {
    byId: {} as Record<string, unknown>,
    setAttempt: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, back: vi.fn() }),
  useParams: () => paramsMock,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [k: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/services/exams", () => ({
  getPublicExams: getPublicExamsMock,
}));

vi.mock("@/services/courses", () => ({
  getCourses: getCoursesMock,
}));

vi.mock("@/services/attempts", () => ({
  getAttempt: getAttemptMock,
  getAttemptDetail: getAttemptDetailMock,
  startAttempt: startAttemptMock,
}));

vi.mock("@/features/exam/resultApi", () => ({
  fetchAttemptResult: fetchAttemptResultMock,
}));

vi.mock("@/features/exam/useExamSession", () => ({
  useExamSession: useExamSessionMock,
}));

vi.mock("@/stores/useAttemptStore", () => ({
  useAttemptStore: (selector: (s: typeof attemptStoreState) => unknown) =>
    selector(attemptStoreState),
}));

vi.mock("@/utils/api.customize", () => ({
  apisAi: { post: apisAiPostMock },
}));

vi.mock("@/components/BookmarkButton", () => ({
  default: () => <span data-testid="bookmark-stub" />,
}));

vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: (_target, prop) => {
        const Tag = String(prop) as keyof React.JSX.IntrinsicElements;
        return function MotionShim({
          children,
          initial: _i,
          animate: _a,
          exit: _e,
          transition: _t,
          whileHover: _wh,
          whileTap: _wt,
          ...props
        }: Record<string, unknown>) {
          return React.createElement(Tag, props, children as React.ReactNode);
        };
      },
    }
  ),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
  useReducedMotion: () => false,
}));

import GrammarStudioPage from "../page";
import GrammarPracticePage from "../practice/[attemptId]/page";
import GrammarExplainerPage from "../explainer/page";
import { GRAMMAR_EXPLAIN_SEED_KEY } from "../_lib/grammarData";
import { GrammarBatchView } from "@/app/attempts/[attemptId]/components/grammar/GrammarBatchView";
import { useGrammarAnalysis } from "@/hooks/useGrammarAnalysis";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

async function mount(node: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await React.act(async () => {
    root.render(node);
  });
  await React.act(async () => {
    await Promise.resolve();
  });
}

function findButtonByText(text: string): HTMLButtonElement | undefined {
  return Array.from(document.body.querySelectorAll("button")).find((btn) =>
    btn.textContent?.includes(text)
  );
}

async function clickButton(text: string) {
  const button = findButtonByText(text);
  expect(button, `Button: ${text}`).toBeDefined();
  await React.act(async () => button!.click());
}

function grammarCards() {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-testid="grammar-explainer-card"]'));
}

const essay = "Students chooses courses. She go to class. They improves since last year.";
const detectedEdits = [
  {
    edit_id: "edit-1",
    error_text: "chooses",
    context: "Students chooses courses.",
    correct_form: "choose",
    span_start: 9,
    span_end: 16,
  },
  {
    edit_id: "edit-2",
    error_text: "go",
    context: "She go to class.",
    correct_form: "goes",
    span_start: 30,
    span_end: 32,
  },
  {
    edit_id: "edit-3",
    error_text: "improves",
    context: "They improves since last year.",
    correct_form: "have improved",
    span_start: 48,
    span_end: 56,
  },
];
const firstExplanation = {
  category: "subject-verb",
  correct_form: "choose",
  rule_description: "Plural subjects take the base verb in the present simple.",
  explanation: "Use 'choose' with the plural subject 'students'.",
  examples: ["Students choose their courses online."],
  evidence_status: "grounded",
  citations: [
    {
      id: "rule-subject-verb",
      source: "grammar_rules",
      text: "With a plural subject, use the base form of the verb.",
      relevance: 0.92,
    },
  ],
};
const lastExplanation = {
  category: "tense",
  correct_form: "have improved",
  rule_description: "Use the present perfect with 'since' for a period that continues to now.",
  explanation: "Their improvement started last year and continues now.",
  examples: ["They have studied together since April."],
  evidence_status: "kb_unavailable",
  citations: [],
};
const partialBatch = {
  // Deliberately shuffle the rows. Only edit IDs should control alignment.
  items: [
    { edit_id: "edit-3", error_text: "improves", status: "ok", result: lastExplanation, error: null },
    { edit_id: "edit-1", error_text: "chooses", status: "ok", result: firstExplanation, error: null },
    { edit_id: "edit-2", error_text: "go", status: "failed", result: null, error: "Explanation unavailable." },
  ],
  results: [firstExplanation, lastExplanation],
  failed_count: 1,
  total_count: 3,
};

async function checkEssayInStudio() {
  sessionStorage.setItem(GRAMMAR_EXPLAIN_SEED_KEY, essay);
  await mount(<GrammarExplainerPage />);
  await clickButton("Check grammar");
}

function WritingGrammarAnalysis({ text = essay }: { text?: string }) {
  const { analysis, refetch } = useGrammarAnalysis(text, true);
  return <GrammarBatchView analysis={analysis} onRetry={refetch} />;
}

beforeEach(() => {
  vi.clearAllMocks();
  apisAiPostMock.mockReset();
  sessionStorage.clear();
  attemptStoreState.byId = {};

  getPublicExamsMock.mockResolvedValue({
    data: {
      data: [
        {
          id: "exam-g1",
          slug: "present-tenses-drill",
          title: "Present & Perfect Tenses Drill",
          descriptionMd: "Practice choosing present simple vs. present perfect.",
          category: "GRAMMAR",
          level: "B1",
          totalQuestions: 2,
          durationMin: 10,
        },
      ],
    },
  });
  getCoursesMock.mockResolvedValue({ data: { data: [] } });
  getAttemptMock.mockResolvedValue({ data: { data: [] } });
  startAttemptMock.mockResolvedValue({
    data: { data: { attemptId: "att-new-99", id: "att-new-99" } },
  });
});

afterEach(async () => {
  if (root) {
    await React.act(async () => {
      root.unmount();
    });
  }
  container?.remove();
});

describe("Grammar ecosystem pages", () => {
  it("renders drills on /grammar, switches to Core rules, and starts a grammar drill", async () => {
    await mount(<GrammarStudioPage />);

    expect(container.textContent).toContain("Present & Perfect Tenses Drill");
    expect(getPublicExamsMock).toHaveBeenCalledWith(1, 200, {
      category: "GRAMMAR",
    });

    const coreRulesBtn = findButtonByText("Core rules");
    expect(coreRulesBtn).toBeDefined();
    await React.act(async () => {
      coreRulesBtn!.click();
    });
    expect(container.textContent).toContain("Present perfect vs. past simple");

    const drillsBtn = findButtonByText("Practice drills");
    await React.act(async () => {
      drillsBtn!.click();
    });

    const startBtn = findButtonByText("Start drill");
    expect(startBtn).toBeDefined();
    await React.act(async () => {
      startBtn!.click();
    });

    expect(startAttemptMock).toHaveBeenCalledWith("exam-g1");
    expect(pushMock).toHaveBeenCalledWith("/grammar/practice/att-new-99");
  });

  it("renders focused grammar runner, steps questions, submits, and displays score review", async () => {
    const samplePaper = {
      id: "exam-g1",
      title: "Verb Agreement Practice",
      category: "GRAMMAR",
      level: "B1",
      sections: [
        {
          id: "sec-1",
          idx: 1,
          title: "Part 1",
          questions: [
            {
              id: "q1",
              sectionId: "sec-1",
              idx: 1,
              displayIdx: 1,
              type: "MULTIPLE_CHOICE_SINGLE",
              skill: "READING",
              promptMd: "1. The list of candidates ____ posted yesterday.",
              options: [
                { id: "opt-was", idx: 1, label: "A", contentMd: "was" },
                { id: "opt-were", idx: 2, label: "B", contentMd: "were" },
              ],
            },
            {
              id: "q2",
              sectionId: "sec-1",
              idx: 2,
              displayIdx: 2,
              type: "SHORT_ANSWER",
              skill: "READING",
              promptMd: "2. Fill in the auxiliary verb.",
              options: [],
            },
          ],
        },
      ],
    };

    const submitMock = vi.fn().mockResolvedValue(undefined);
    useExamSessionMock.mockReturnValue({
      ready: true,
      error: null,
      answers: { q1: '["opt-was"]' },
      changeAnswers: vi.fn(),
      submit: submitMock,
    });

    getAttemptDetailMock.mockResolvedValue({
      data: {
        data: {
          id: "att-1",
          examId: "exam-g1",
          status: "STARTED",
          paper: samplePaper,
        },
      },
    });

    fetchAttemptResultMock.mockResolvedValue({
      attemptId: "att-1",
      examId: "exam-g1",
      status: "SUBMITTED",
      correctCount: 1,
      totalQuestion: 2,
      ieltsBand: 0,
      paper: samplePaper,
      answers: [
        {
          questionId: "q1",
          sectionId: "sec-1",
          idx: 1,
          selectedOptionIds: ["opt-was"],
          isCorrect: true,
          correctAnswerText: "was",
        },
        {
          questionId: "q2",
          sectionId: "sec-1",
          idx: 2,
          textAnswer: "did",
          isCorrect: false,
          correctAnswerText: "has",
        },
      ],
    });

    await mount(<GrammarPracticePage />);

    expect(container.textContent).toContain("Verb Agreement Practice");
    expect(container.textContent).toContain("Question 1 of 2");
    expect(container.textContent).toContain("The list of candidates ____ posted yesterday.");

    const nextBtn = findButtonByText("Next question");
    expect(nextBtn).toBeDefined();
    await React.act(async () => {
      nextBtn!.click();
    });
    expect(container.textContent).toContain("Question 2 of 2");

    const finishBtn = findButtonByText("Finish & submit");
    expect(finishBtn).toBeDefined();
    await React.act(async () => {
      finishBtn!.click();
    });

    const confirmSubmitBtn = findButtonByText("Submit now");
    expect(confirmSubmitBtn).toBeDefined();
    await React.act(async () => {
      confirmSubmitBtn!.click();
    });

    expect(submitMock).toHaveBeenCalledTimes(1);
    expect(fetchAttemptResultMock).toHaveBeenCalledWith("att-1");
    expect(container.textContent).toContain("1 of 2 correct");
    expect(container.textContent).toContain("50%");
    expect(container.textContent).toContain("Explain rule with AI");
  });

  it("uses a complete legacy batch in order and accepts a clean detect response", async () => {
    apisAiPostMock
      .mockResolvedValueOnce({
        data: {
          errors: [
            {
              error_text: "chooses remote courses",
              context: "The number of students who chooses remote courses",
              correct_form: "choose remote courses",
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          failed_count: 0,
          total_count: 1,
          results: [
            {
              category: "subject-verb",
              correct_form: "choose courses remotely",
              rule_description: "Plural antecedent takes a plural verb in relative clauses.",
              explanation: "'Who' refers to plural 'students', so use 'choose'.",
              examples: ["Students who study daily improve faster."],
            },
          ],
        },
      });

    await mount(<GrammarExplainerPage />);

    const sampleBtn = findButtonByText("Subject-verb & tense");
    expect(sampleBtn).toBeDefined();
    await React.act(async () => {
      sampleBtn!.click();
    });

    const checkBtn = findButtonByText("Check grammar");
    expect(checkBtn).toBeDefined();
    await React.act(async () => {
      checkBtn!.click();
    });

    expect(apisAiPostMock.mock.calls[0].slice(0, 2)).toEqual([
      "/v1/grammar/detect",
      {
        essay:
          "The number of students who chooses remote courses have grown rapidly since last year.",
        max_errors: 15,
      },
    ]);
    expect(container.textContent).toContain("1 grammar issue found");
    expect(container.textContent).toContain(
      "Plural antecedent takes a plural verb in relative clauses."
    );

    // Clean check -> zero-error state
    apisAiPostMock.mockResolvedValueOnce({ data: { errors: [] } });
    await React.act(async () => {
      findButtonByText("Check grammar")!.click();
    });
    expect(container.textContent).toContain("No grammar issues detected");
  });

  it("keeps out-of-order successes and the failed middle edit on their own cards", async () => {
    apisAiPostMock
      .mockResolvedValueOnce({ data: { errors: detectedEdits } })
      .mockResolvedValueOnce({ data: partialBatch });

    await checkEssayInStudio();

    const cards = grammarCards();
    expect(cards).toHaveLength(3);
    expect(cards[0].textContent).toContain("chooses");
    expect(cards[0].textContent).toContain("Use 'choose' with the plural subject 'students'.");
    expect(cards[0].textContent).toContain("Rule reference");
    expect(cards[0].textContent).toContain("Grammar Reference");
    expect(cards[0].textContent).toContain("With a plural subject, use the base form of the verb.");
    expect(cards[1].textContent).toMatch(/^\s*go\s*Could not explain this issue\s*$/);

    await React.act(async () => cards[2].querySelector("button")!.click());
    const lastCard = grammarCards()[2];
    expect(lastCard.textContent).toContain("improves");
    expect(lastCard.textContent).toContain("Their improvement started last year and continues now.");
    expect(lastCard.textContent).toContain("AI explanation");
    expect(lastCard.textContent).toContain("Reference notes unavailable.");
    expect(lastCard.textContent).not.toContain("Rule reference");
  });

  it("keeps edits aligned in writing results and distinguishes insufficient evidence from an outage", async () => {
    const weakExplanation = { ...lastExplanation, evidence_status: "insufficient_evidence" };
    apisAiPostMock
      .mockResolvedValueOnce({ data: { errors: detectedEdits } })
      .mockResolvedValueOnce({ data: {
        ...partialBatch,
        items: partialBatch.items.map((item) => item.edit_id === "edit-3" ? { ...item, result: weakExplanation } : item),
        results: [firstExplanation, weakExplanation],
      } });

    await mount(<WritingGrammarAnalysis />);

    const cards = grammarCards();
    expect(cards).toHaveLength(3);
    expect(cards[0].textContent).toContain("chooses");
    expect(cards[0].textContent).toContain("Use 'choose' with the plural subject 'students'.");
    expect(cards[1].textContent).toMatch(/^\s*go\s*Could not explain this issue\s*$/);
    await React.act(async () => cards[2].querySelector("button")!.click());
    const lastCard = grammarCards()[2];
    expect(lastCard.textContent).toContain("improves");
    expect(lastCard.textContent).toContain("Their improvement started last year and continues now.");
    expect(lastCard.textContent).toContain("AI explanation");
    expect(lastCard.textContent).not.toContain("Reference notes unavailable");
  });

  it("does not show a late analysis from a previous writing essay", async () => {
    const { promise: pendingBatch, resolve: finishPrevious } = Promise.withResolvers<{ data: typeof partialBatch }>();
    apisAiPostMock
      .mockResolvedValueOnce({ data: { errors: detectedEdits } })
      .mockReturnValueOnce(pendingBatch)
      .mockResolvedValueOnce({ data: { errors: [] } });

    await mount(<WritingGrammarAnalysis />);
    await React.act(async () => root.render(<WritingGrammarAnalysis text="This essay has changed." />));
    await React.act(async () => finishPrevious({ data: partialBatch }));

    expect(container.textContent).toContain("No grammar issues detected");
    expect(container.textContent).not.toContain("chooses");
  });

  it("does not replace an empty items list with compact legacy results", async () => {
    apisAiPostMock
      .mockResolvedValueOnce({ data: { errors: [detectedEdits[0]] } })
      .mockResolvedValueOnce({
        data: { items: [], results: [firstExplanation], failed_count: 0, total_count: 1 },
      });

    await checkEssayInStudio();

    expect(grammarCards()[0]?.textContent).toMatch(/^\s*chooses\s*Could not explain this issue\s*$/);
    expect(container.textContent).not.toContain("Rule reference");
    expect(container.textContent).not.toContain("No grammar issues detected");
  });

  it("does not match an item by text or correction when its edit ID is unknown", async () => {
    apisAiPostMock
      .mockResolvedValueOnce({ data: { errors: [detectedEdits[0]] } })
      .mockResolvedValueOnce({
        data: {
          items: [{ ...partialBatch.items[1], edit_id: "edit-unknown" }],
          results: [firstExplanation],
          failed_count: 0,
          total_count: 1,
        },
      });

    await checkEssayInStudio();

    expect(grammarCards()[0]?.textContent).toMatch(/^\s*chooses\s*Could not explain this issue\s*$/);
  });

  it("only uses unique corrections to recover explanations from a partial legacy batch", async () => {
    const legacyErrors = [
      { error_text: "chooses", context: "Students chooses courses.", correct_form: "choose" },
      { error_text: "choosed", context: "Students choosed courses.", correct_form: "choose" },
      { error_text: "improves", context: "They improves since last year.", correct_form: "have improved" },
    ];
    apisAiPostMock
      .mockResolvedValueOnce({ data: { errors: legacyErrors } })
      .mockResolvedValueOnce({
        data: {
          results: [firstExplanation, { ...lastExplanation, evidence_status: "grounded" }],
          failed_count: 1,
          total_count: 3,
        },
      });

    await checkEssayInStudio();

    const [first, second, last] = grammarCards();
    expect(first.textContent).toMatch(/^\s*chooses\s*Could not explain this issue\s*$/);
    expect(second.textContent).toMatch(/^\s*choosed\s*Could not explain this issue\s*$/);
    expect(last.textContent).toContain("improves");
    expect(last.textContent).toContain("Their improvement started last year and continues now.");
    expect(last.textContent).toContain("AI explanation");
    expect(last.textContent).not.toContain("Rule reference");
  });

  it("shows a failed analysis after a detect parse error and allows a clean retry", async () => {
    apisAiPostMock.mockRejectedValueOnce({
      response: { status: 502, data: { detail: "Grammar analysis could not be parsed; please retry." } },
    });

    await checkEssayInStudio();

    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Analysis failed");
    expect(container.textContent).not.toContain("No grammar issues detected");

    apisAiPostMock.mockResolvedValueOnce({ data: { errors: [] } });
    await clickButton("Retry");

    expect(container.textContent).toContain("No grammar issues detected");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("does not treat a malformed detect success response as clean", async () => {
    apisAiPostMock.mockResolvedValueOnce({ data: {} });

    await checkEssayInStudio();

    expect(container.querySelector('[role="alert"]')?.textContent ?? "").toContain("Analysis failed");
    expect(container.textContent).not.toContain("No grammar issues detected");
  });

  it("supports interactive Quick Check in Core rules and Copy sentence to edit in Error Correction", async () => {
    await mount(<GrammarStudioPage />);
    await clickButton("Core rules");
    expect(container.textContent).toContain("Quick Check");

    await clickButton("have dropped");
    expect(container.textContent).toContain("Correct!");

    await React.act(async () => {
      root.unmount();
    });

    const changeAnswersMock = vi.fn();
    useExamSessionMock.mockReturnValue({
      ready: true,
      error: null,
      answers: {},
      changeAnswers: changeAnswersMock,
      submit: vi.fn(),
    });
    getAttemptDetailMock.mockResolvedValue({
      data: {
        data: {
          id: "att-1",
          examId: "exam-g1",
          status: "STARTED",
          paper: {
            id: "exam-g1",
            title: "Modal Hedging",
            category: "GRAMMAR",
            level: "B2",
            sections: [
              {
                id: "sec-1",
                idx: 1,
                title: "Part 1",
                questions: [
                  {
                    id: "q-err",
                    sectionId: "sec-1",
                    idx: 1,
                    displayIdx: 1,
                    type: "SHORT_ANSWER",
                    skill: "READING",
                    promptMd: "Correct the modal construction: These findings may to indicate a broader trend.",
                    options: [],
                  },
                ],
              },
            ],
          },
        },
      },
    });

    await mount(<GrammarPracticePage />);
    expect(container.textContent).toContain("Error Correction");
    await clickButton("Copy sentence to edit");
    expect(changeAnswersMock).toHaveBeenCalledWith({
      "q-err": "These findings may to indicate a broader trend.",
    });
  });

  it("shows annotated highlights and corrected text toggle in AI Grammar Explainer", async () => {
    apisAiPostMock
      .mockResolvedValueOnce({ data: { errors: detectedEdits } })
      .mockResolvedValueOnce({ data: partialBatch });

    await checkEssayInStudio();

    expect(container.textContent).toContain("Highlighted errors");
    expect(container.textContent).toContain("Corrected version");
    await clickButton("Corrected version");
    expect(container.textContent).toContain("Students choose courses.");
  });

  it("strips internal [1]: prefix for single-blank completion answers in review", async () => {
    const completionPaper = {
      id: "exam-g2",
      title: "Present Perfect Completion",
      category: "GRAMMAR",
      level: "B1",
      sections: [
        {
          id: "sec-1",
          idx: 1,
          title: "Part 1",
          questions: [
            {
              id: "q-comp",
              sectionId: "sec-1",
              idx: 1,
              displayIdx: 1,
              type: "SENTENCE_COMPLETION",
              skill: "READING",
              promptMd: "Emissions [1] since 2010.",
              blankAcceptTexts: { "1": ["have dropped"] },
              options: [],
            },
          ],
        },
      ],
    };

    useExamSessionMock.mockReturnValue({
      ready: true,
      error: null,
      answers: {},
      changeAnswers: vi.fn(),
      submit: vi.fn(),
    });
    getAttemptDetailMock.mockResolvedValue({
      data: {
        data: {
          id: "att-1",
          examId: "exam-g2",
          status: "SUBMITTED",
          paper: completionPaper,
        },
      },
    });
    fetchAttemptResultMock.mockResolvedValue({
      attemptId: "att-1",
      examId: "exam-g2",
      status: "SUBMITTED",
      correctCount: 0,
      totalQuestion: 1,
      ieltsBand: 0,
      paper: completionPaper,
      answers: [
        {
          questionId: "q-comp",
          sectionId: "sec-1",
          idx: 1,
          textAnswer: JSON.stringify({ "1": "dropped" }),
          isCorrect: false,
          correctAnswerText: "1: have dropped",
        },
      ],
    });

    await mount(<GrammarPracticePage />);

    expect(container.textContent).toContain("Your answer: dropped");
    expect(container.textContent).toContain("Correct answer: have dropped");
    expect(container.textContent).not.toContain("[1]:");
    expect(container.textContent).not.toContain("1: have dropped");
  });
});
