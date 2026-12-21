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
  it("shows the paper-wide number for a local blank inline without changing the answer key", async () => {
    const question = q("SUMMARY_COMPLETION", { idx: 6, displayIdx: 6, promptMd: "The ruler was [1]." });
    await render(<QuestionPanel attemptId="attempt" questions={[question]} initialAnswers={{ q: '{"1":"Ptolemy"}' }} />);
    const field = container.querySelector<HTMLInputElement>('input[aria-label="Blank [6]"]');
    expect(field?.value).toBe("Ptolemy");
    expect(container.textContent).toContain("The ruler was");
    expect(container.textContent).not.toContain("[1]");
    expect(field?.closest("p")?.textContent).toContain("The ruler was");
  });

  it("renders TABLE_COMPLETION blanks inline inside table cells without duplicating raw pipe labels", async () => {
    const tableQuestion = q("TABLE_COMPLETION", {
      idx: 7,
      displayIdx: 7,
      promptMd:
        "| Component | Functional Purpose |\n|---|---|\n| Sarooj mortar | Formed a waterproof [1] against seepage |",
      blankAcceptTexts: { "1": ["barrier"] },
    });
    const onChange = vi.fn();
    await render(<QuestionPanel attemptId="attempt" questions={[tableQuestion]} initialAnswers={{ q: '{"1":"barrier"}' }} onAnswersChange={onChange} />);

    const table = container.querySelector("table");
    expect(table).not.toBeNull();
    const field = table?.querySelector<HTMLInputElement>('input[aria-label="Blank [7]"]');
    expect(field).not.toBeNull();
    expect(field?.value).toBe("barrier");
    expect(field?.closest("td")?.textContent).toContain("Formed a waterproof");
    expect(container.querySelectorAll("input")).toHaveLength(1);
  });

  it("extracts word-limit badge for SENTENCE_COMPLETION and strips duplicated list boilerplate in MATCHING_HEADING", async () => {
    const sentQ = q("SENTENCE_COMPLETION", {
      id: "q-sent",
      idx: 19,
      displayIdx: 19,
      promptMd: "Write NO MORE THAN TWO WORDS. Aquatic animals rely on sound because [1] fades quickly.",
      blankAcceptTexts: { "1": ["sunlight"] },
    });
    const matchQ = q("MATCHING_HEADING", {
      id: "q-match",
      idx: 20,
      displayIdx: 20,
      promptMd:
        "Choose the correct heading for each paragraph.\n\nList of Headings:\ni. Ancient origins\nii. Modern engineering\n\n1. Paragraph A\n2. Paragraph B",
      matchPairs: { "1": [], "2": [] },
      options: [
        { id: "h1", idx: 1, contentMd: "i. Ancient origins" },
        { id: "h2", idx: 2, contentMd: "ii. Modern engineering" },
      ],
    });
    await render(<QuestionPanel attemptId="attempt" questions={[sentQ, matchQ]} />);

    expect(container.textContent).toContain("NO MORE THAN TWO WORDS");
    expect(container.querySelector('input[aria-label="Blank [19]"]')).not.toBeNull();
    // Heading text appears in the choice pool card (not duplicated in the intro prose above it)
    const introProse = Array.from(container.querySelectorAll(".prose")).map((el) => el.textContent ?? "").join(" ");
    expect(introProse).toContain("Choose the correct heading");
    expect(introProse).not.toContain("Ancient origins");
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

  it("renders grouped Paragraph A–F MCQs as a radio matrix binding each row to its own option UUID", async () => {
    const q14 = q("MULTIPLE_CHOICE_SINGLE", {
      id: "q-14",
      idx: 14,
      displayIdx: 14,
      promptMd: "14. Temporary halt in shipping",
      options: [
        { id: "14-a", idx: 1, contentMd: "A. Paragraph A" },
        { id: "14-b", idx: 2, contentMd: "B. Paragraph B" },
        { id: "14-c", idx: 3, contentMd: "C. Paragraph C" },
      ],
    });
    const q15 = q("MULTIPLE_CHOICE_SINGLE", {
      id: "q-15",
      idx: 15,
      displayIdx: 15,
      promptMd: "15. Decompression sickness symptoms",
      options: [
        { id: "15-a", idx: 1, contentMd: "A. Paragraph A" },
        { id: "15-b", idx: 2, contentMd: "B. Paragraph B" },
        { id: "15-c", idx: 3, contentMd: "C. Paragraph C" },
      ],
    });
    const onChange = vi.fn();
    await render(
      <QuestionPanel
        attemptId="attempt"
        skill="reading"
        questions={[q14, q15]}
        questionGroups={[{ id: "g1", idx: 1, startIdx: 14, endIdx: 15, instructionMd: "Match paragraphs A-C", questions: [q14, q15] }]}
        onAnswersChange={onChange}
      />
    );

    const row15Buttons = container.querySelectorAll<HTMLButtonElement>('#q-15 button[aria-pressed]');
    expect(row15Buttons).toHaveLength(3);
    await React.act(async () => row15Buttons[1].click());
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ "q-15": "15-b" }));
  });

  it("renders grouped named-pool MCQs with drop slots + shared chip bank and binds per-question UUIDs", async () => {
    const q37 = q("MULTIPLE_CHOICE_SINGLE", {
      id: "q-37",
      idx: 37,
      displayIdx: 37,
      promptMd: "37. Uncovered publication bias in journals.",
      options: [
        { id: "37-a", idx: 1, contentMd: "A. Ellen Bialystok" },
        { id: "37-b", idx: 2, contentMd: "B. Angela de Bruin" },
      ],
    });
    const q38 = q("MULTIPLE_CHOICE_SINGLE", {
      id: "q-38",
      idx: 38,
      displayIdx: 38,
      promptMd: "38. Documented delayed dementia onset.",
      options: [
        { id: "38-a", idx: 1, contentMd: "A. Ellen Bialystok" },
        { id: "38-b", idx: 2, contentMd: "B. Angela de Bruin" },
      ],
    });
    const onChange = vi.fn();
    await render(
      <QuestionPanel
        attemptId="attempt"
        skill="reading"
        questions={[q37, q38]}
        questionGroups={[{ id: "g2", idx: 1, startIdx: 37, endIdx: 38, instructionMd: "Match researchers", questions: [q37, q38] }]}
        onAnswersChange={onChange}
      />
    );

    const chip = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Angela de Bruin");
    expect(chip).toBeDefined();
    await React.act(async () => chip!.click());

    const slot38 = container.querySelector<HTMLElement>('#q-38 [role="button"]');
    expect(slot38).not.toBeNull();
    await React.act(async () => slot38!.click());
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ "q-38": "38-b" }));
  });

  it("merges consecutive single-row TABLE_COMPLETION questions with identical headers into one unified table", async () => {
    const q7 = q("TABLE_COMPLETION", {
      id: "q-7",
      idx: 7,
      displayIdx: 7,
      promptMd: "| Component | Purpose |\n|---|---|\n| Mortar | Formed a waterproof [1] |",
      blankAcceptTexts: { "1": ["barrier"] },
    });
    const q8 = q("TABLE_COMPLETION", {
      id: "q-8",
      idx: 8,
      displayIdx: 8,
      promptMd: "| Component | Purpose |\n|---|---|\n| Wall | Blocked solar [1] |",
      blankAcceptTexts: { "1": ["radiation"] },
    });
    const onChange = vi.fn();
    await render(
      <QuestionPanel
        attemptId="attempt"
        skill="reading"
        questions={[q7, q8]}
        questionGroups={[{ id: "g3", idx: 1, startIdx: 7, endIdx: 8, instructionMd: "ONE WORD ONLY", questions: [q7, q8] }]}
        onAnswersChange={onChange}
      />
    );

    expect(container.querySelectorAll("table")).toHaveLength(1);
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(container.querySelectorAll("fieldset")).toHaveLength(2);
    const input8 = container.querySelector<HTMLInputElement>('input[aria-label="Blank [8]"]');
    expect(input8).not.toBeNull();
    await React.act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input8, "radiation");
      input8!.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ "q-8": '{"1":"radiation"}' }));
  });
});
