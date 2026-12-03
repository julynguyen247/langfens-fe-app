import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { QuestionRenderer } from "../components/QuestionRenderer";
import QuestionPanel from "../components/QuestionPanel";
import { QuestionType, type InternalDeliveryQuestion } from "../types";

vi.mock("@/components/BookmarkButton", () => ({ default: () => null }));
vi.mock("@/components/rag/RagFeedbackCard", () => ({ RagFeedbackCard: () => null }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
let container: HTMLDivElement;
afterEach(async () => { await React.act(async () => root?.unmount()); container?.remove(); });
async function render(element: React.ReactNode) {
  container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
  await React.act(async () => root!.render(element));
}
const optionA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const optionB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const q = (type: string, extra: Partial<InternalDeliveryQuestion> = {}): InternalDeliveryQuestion => ({ id: "q", idx: 1, type, skill: "READING", difficulty: 1, promptMd: "Complete [3], [4], [5]", options: [{ id: optionA, idx: 1, contentMd: "A. CAT" }, { id: optionB, idx: 2, contentMd: "B. CATS" }], matchPairs: { "5": [] }, flowChartNodes: [{ key: "b", label: "Second" }, { key: "a", label: "First" }], ...extra });

describe("shared question renderer", () => {
  it.each(Object.values(QuestionType))("supports backend type %s without a parallel review renderer", async type => {
    await render(<QuestionRenderer question={q(type)} onChange={() => undefined} />);
    expect(container.textContent).not.toContain("Unsupported question type");
    expect(container.querySelector("input,textarea,select,button")).not.toBeNull();
  });
  it("renders blank [5] with the persisted [5] answer and server correctness only", async () => {
    await render(<QuestionPanel attemptId="attempt" questions={[q("SENTENCE_COMPLETION")]} initialAnswers={{ q: '{"3":"","4":"","5":"twenty"}' }} isReviewMode reviewData={[{ questionId: "q", isCorrect: true, correctAnswer: "20" }]} />);
    expect(container.querySelector<HTMLInputElement>('input[aria-label="Blank [5]"]')?.value).toBe("twenty");
    expect(container.querySelector<HTMLInputElement>('input[aria-label="Blank [3]"]')?.value).toBe("");
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Correct");
    expect(container.querySelector("fieldset")?.disabled).toBe(true);
    expect(container.textContent).not.toContain("Wrong");
  });
  it("shows the paper-wide number for a local blank without changing the answer key", async () => {
    const question = q("SUMMARY_COMPLETION", { idx: 6, displayIdx: 6, promptMd: "The ruler was [1]." });
    await render(<QuestionPanel attemptId="attempt" questions={[question]} initialAnswers={{ q: '{"1":"Ptolemy"}' }} />);
    const field = container.querySelector<HTMLInputElement>('input[aria-label="Blank [6]"]');
    expect(field?.value).toBe("Ptolemy");
    expect(container.textContent).toContain("The ruler was ______.");
    expect(container.textContent).not.toContain("[1]");
  });
  it.each(["TRUE_FALSE_NOT_GIVEN", "YES_NO_NOT_GIVEN"])("emits option IDs for %s and hydrates selected IDs", async type => {
    const change = vi.fn();
    await render(<QuestionRenderer question={q(type, { options: [{ id: optionA, idx: 1, contentMd: type.startsWith("TRUE") ? "True" : "Yes" }] })} value={[optionA]} onChange={change} />);
    const button = container.querySelector("button")!;
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await React.act(async () => button.click());
    expect(change).toHaveBeenCalledWith(optionA);
  });
  it.each(["TRUE_FALSE_NOT_GIVEN", "YES_NO_NOT_GIVEN"])("restores case-insensitive UUID selections for %s", async type => {
    await render(<QuestionRenderer question={q(type, { options: [{ id: optionA, idx: 1, contentMd: type.startsWith("TRUE") ? "True" : "Yes" }] })} value={[optionA.toUpperCase()]} />);
    expect(container.querySelector("button")?.getAttribute("aria-pressed")).toBe("true");
  });
  it("does not use fuzzy prefix matching to select MCQ options", async () => {
    await render(<QuestionRenderer question={q("MULTIPLE_CHOICE_SINGLE")} value={optionB} />);
    expect([...container.querySelectorAll('button[aria-pressed="true"]')].map(b => b.textContent)).toEqual(["B. CATS"]);
  });
  it("classification uses real 1-based matching keys and prompt categories", async () => {
    const change = vi.fn();
    await render(<QuestionRenderer question={q("CLASSIFICATION", { promptMd: "1. Statement\nA. Group alpha\nB. Group beta", matchPairs: { "1": [] }, options: [] })} onChange={change} />);
    const select = container.querySelector("select")!;
    await React.act(async () => { select.value = "B"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(change).toHaveBeenCalledWith({ "1": "B" });
    expect(container.querySelectorAll("option")).toHaveLength(3);
  });
  it("uses structured wordList without requiring markdown markers", async () => {
    const change = vi.fn();
    await render(<QuestionRenderer question={q("MATCHING_INFORMATION", { promptMd: "Choose [5]", matchPairs: { "5": [] }, options: [], wordList: ["A. alpha", "B. beta"] })} onChange={change} />);
    const select = container.querySelector("select")!;
    await React.act(async () => { select.value = "B"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(change).toHaveBeenCalledWith({ "5": "B" });
  });
  it("renders question-level imageUrl for MULTIPLE_CHOICE_SINGLE_IMAGE", async () => {
    await render(
      <QuestionRenderer
        question={q("MULTIPLE_CHOICE_SINGLE_IMAGE", {
          imageUrl: "https://example.com/diagram.png",
          options: [{ id: optionA, idx: 1, contentMd: "A. Plan A" }],
        })}
      />
    );
    const img = container.querySelector<HTMLImageElement>('img[alt="Question illustration"]');
    expect(img).not.toBeNull();
    expect(img?.src).toBe("https://example.com/diagram.png");
  });
  it("resolves option text case-insensitively in review mode", async () => {
    const uppercaseUuid = optionA.toUpperCase();
    await render(
      <QuestionPanel
        attemptId="attempt"
        questions={[q("MULTIPLE_CHOICE_SINGLE")]}
        initialAnswers={{ q: uppercaseUuid }}
        isReviewMode
        reviewData={[{ questionId: "q", isCorrect: true, correctAnswer: "A. CAT" }]}
      />
    );
    expect(container.textContent).toContain("Your answer: A. CAT");
    expect(container.textContent).not.toContain(uppercaseUuid);
  });
  it("does not duplicate multiple-choice options in stem and rendered option bank for Q27-Q31", async () => {
    const q27: InternalDeliveryQuestion = {
      id: "01928000-0000-7000-8000-000000000027",
      idx: 27,
      type: "MULTIPLE_CHOICE_SINGLE",
      skill: "READING",
      difficulty: 4,
      promptMd: "27. In Paragraph A, Ellen Bialystok argued that managing two languages:",
      options: [
        { id: "opt-1", idx: 1, contentMd: "A. completely shields individuals from childhood cognitive disorders." },
        { id: "opt-2", idx: 2, contentMd: "B. improves general executive function by exercising inhibitory control." },
        { id: "opt-3", idx: 3, contentMd: "C. causes noticeable speech delay during formative linguistic development." },
        { id: "opt-4", idx: 4, contentMd: "D. replaces the need for working memory during verbal communication." },
      ],
    };

    await render(
      <QuestionPanel
        attemptId="attempt"
        questions={[q27]}
        initialAnswers={{}}
      />
    );

    const buttons = container.querySelectorAll("button");
    expect(buttons).toHaveLength(4);

    // Each option text appears exactly once in the entire container (in the button, not duplicated in the prose stem)
    for (const opt of q27.options!) {
      const occurrences = container.textContent?.split(opt.contentMd).length! - 1;
      expect(occurrences).toBe(1);
    }

    // Question stem prose container does not contain any option labels (A., B., C., D.)
    const stemEl = container.querySelector(".prose");
    expect(stemEl?.textContent?.trim()).toBe("In Paragraph A, Ellen Bialystok argued that managing two languages:");
    expect(stemEl?.querySelector("ol")).toBeNull();
    expect(stemEl?.textContent).not.toContain("completely shields");
  });
});
