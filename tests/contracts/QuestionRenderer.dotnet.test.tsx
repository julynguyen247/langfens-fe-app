import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QuestionPanel from "@/features/exam/components/QuestionPanel";
import { normalizeExamPaper, sectionQuestions } from "@/features/exam/contract";
import { useExamSession } from "@/features/exam/useExamSession";
import type { InternalDeliveryExam, InternalDeliveryQuestion } from "@/features/exam/types";
import { buildAnswerPayload } from "@/lib/answerPayload";
import { backendRoot, graderDll } from "./buildGrader";

// Only the HTTP transport is replaced: renderer, session, debounce, payload builder,
// service and save queue are production code. Never import the credentialed client.
const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/utils/api.customize", () => ({ apisAttempt: { get, post } }));
vi.mock("@/components/BookmarkButton", () => ({ default: () => null }));
vi.mock("@/components/rag/RagFeedbackCard", () => ({ RagFeedbackCard: () => null }));

const harness = path.join(backendRoot, "services/generation-harness");
function dotnet(input: unknown, args: string[] = []): unknown {
  return JSON.parse(execFileSync("dotnet", [graderDll, ...args], {
    input: JSON.stringify(input), encoding: "utf8", timeout: 20_000,
    env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: "1", GENERATION_HARNESS_OFFLINE: "1" },
  }));
}
const fixtureUrl = pathToFileURL(path.join(harness, ".generation/fixtures/canonical-v1.mjs")).href;
const canonical: InternalDeliveryExam = process.env.LANGFENS_CANONICAL_EXAM
  ? JSON.parse(readFileSync(process.env.LANGFENS_CANONICAL_EXAM, "utf8"))
  : JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e",
    `const { canonicalPilot } = await import(${JSON.stringify(fixtureUrl)}); console.log(JSON.stringify(canonicalPilot()));`,
  ], { encoding: "utf8", timeout: 10_000 }));
const privateQuestions = canonical.sections.flatMap(sectionQuestions);
const sectionId = "11111111-0000-0000-0000-000000000001"; // Pure .NET adapter's section fixture.
const attemptId = "22222222-0000-0000-0000-000000000001";
const studentPaperMode = process.env.LANGFENS_STUDENT_PAPER === "1";

// Approved keyless adaptation only. This does NOT exercise the HTTP sanitizer.
function keylessFixture(exam: InternalDeliveryExam): InternalDeliveryExam {
  return { ...exam, sections: exam.sections.map(s => ({ ...s, questionGroups: s.questionGroups?.map(g => ({
    ...g, questions: g.questions.map(q => ({
      id: q.id, idx: q.idx, type: q.type, skill: q.skill, difficulty: q.difficulty,
      promptMd: q.promptMd, options: q.options.map(o => ({ id: o.id, idx: o.idx, contentMd: o.contentMd })),
    })),
  })) })) };
}
const student = (studentPaperMode ? dotnet(canonical, ["--student-paper"]) : keylessFixture(canonical)) as InternalDeliveryExam;
const paper = normalizeExamPaper({ ...student, sections: student.sections.map(s => ({ ...s, id: sectionId })) });
const questions = paper.sections.flatMap(sectionQuestions);
type Payload = ReturnType<typeof buildAnswerPayload>;
type WireAnswer = Payload["answers"][number];
type Grade = { id: string; validation: string | null; awardedPoints: number; isCorrect: boolean };

function grade(payload: Payload, wrongIds: string[] = []) {
  expect(payload.answers).toHaveLength(13);
  const results = dotnet(payload.answers.map(answer => ({
    id: answer.questionId,
    question: privateQuestions.find(q => q.id === answer.questionId), answer,
  }))) as Grade[];
  for (const result of results) {
    expect(result.validation, result.id).toBeNull();
    expect(result.isCorrect, result.id).toBe(!wrongIds.includes(result.id));
    expect(result.awardedPoints, result.id).toBe(wrongIds.includes(result.id) ? 0 : 1);
  }
  expect(results.reduce((score, r) => score + r.awardedPoints, 0)).toBe(13 - wrongIds.length);
}

let root: Root | undefined;
let container: HTMLDivElement;
let session: ReturnType<typeof useExamSession>;
let saved: WireAnswer[];
let status: string;
const writes: Payload[] = [];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function Harness() {
  session = useExamSession(attemptId, questions);
  return session.ready ? <QuestionPanel attemptId={attemptId} questions={questions}
    questionGroups={paper.sections[0].questionGroups} answers={session.answers} onAnswersChange={session.changeAnswers} /> : null;
}
async function mount() {
  container = document.createElement("div"); document.body.appendChild(container);
  root = createRoot(container);
  await React.act(async () => root!.render(<Harness />));
  expect(session.ready).toBe(true);
}
async function unmount() {
  await React.act(async () => root?.unmount()); root = undefined; container?.remove();
}
async function typeBlank(key: string, text: string) {
  const input = container.querySelector<HTMLInputElement>(`input[aria-label="Blank [${key}]"]`);
  expect(input, `blank ${key}`).not.toBeNull();
  await React.act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(input!.value).toBe(text);
}
async function choose(q: InternalDeliveryQuestion, optionId: string) {
  const index = q.options.findIndex(o => o.id === optionId);
  const button = container.querySelector(`#q-${q.displayIdx}`)!.querySelectorAll("button[aria-pressed]")[index] as HTMLButtonElement;
  expect(button).toBeDefined();
  await React.act(async () => button.click());
  expect(button.getAttribute("aria-pressed")).toBe("true");
}
async function fillCorrect() {
  for (const q of questions) {
    const key = privateQuestions.find(k => k.id === q.id)!;
    if (q.type === "SUMMARY_COMPLETION") {
      for (const [blank, accepts] of Object.entries(key.blankAcceptTexts!)) await typeBlank(blank, accepts![0]);
    } else await choose(q, key.options.find(o => o.isCorrect)!.id);
  }
}
async function autosave() {
  await React.act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  return writes.at(-1)!;
}
beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); sessionStorage.clear(); writes.length = 0; saved = []; status = "STARTED";
  get.mockImplementation(async () => ({ data: { isSuccess: true, data: { status, answers: structuredClone(saved) } } }));
  post.mockImplementation(async (url: string, payload: Payload) => {
    if (url === `/attempt/autosave/${attemptId}`) {
      writes.push(structuredClone(payload)); saved = structuredClone(payload.answers);
    } else if (url === `/attempt/submit/${attemptId}`) status = "SUBMITTED";
    else throw new Error(`Unexpected HTTP boundary: ${url}`);
    return { data: { isSuccess: true } };
  });
});
afterEach(async () => { await unmount(); vi.useRealTimers(); sessionStorage.clear(); });

describe(`QuestionRenderer -> wire -> actual .NET graders (${studentPaperMode ? "production sanitizer adapter" : "keyless fixture only"})`, () => {
  it("renders all 13 keyless pilot questions without private keys or explanations", async () => {
    expect(questions.map(q => q.type)).toEqual([
      ...Array(5).fill("TRUE_FALSE_NOT_GIVEN"), ...Array(4).fill("SUMMARY_COMPLETION"), ...Array(4).fill("MULTIPLE_CHOICE_SINGLE"),
    ]);
    for (const q of questions) {
      expect(q.explanationMd ?? "").toBe("");
      expect(q.modelAnswers ?? []).toEqual([]);
      expect(Object.values(q.blankAcceptTexts ?? {}).flat()).toEqual([]);
      expect(Object.values(q.blankAcceptRegex ?? {}).flat()).toEqual([]);
      expect(q.options.some(o => o.isCorrect)).toBe(false);
    }
    await mount();
    // 5 TFNG + 1 shared grouped SUMMARY_COMPLETION prose fieldset + 4 MCQ = 10 fieldsets
    expect(container.querySelectorAll("fieldset")).toHaveLength(10);
    expect(container.querySelectorAll("input")).toHaveLength(4);
    expect(container.querySelectorAll("button[aria-pressed]")).toHaveLength(31);
    expect(container.textContent).not.toContain("Correct answer:");
    for (const q of privateQuestions) expect(container.textContent).not.toContain(q.explanationMd!);
    expect(post).not.toHaveBeenCalled();
  });

  it("types/clicks, autosaves, clears, restores server/draft state and flushes latest answers before submit", async () => {
    await mount(); await fillCorrect();
    expect(post).not.toHaveBeenCalled(); // Real two-second debounce.
    const correct = await autosave();
    for (const answer of correct.answers) {
      const q = questions.find(q => q.id === answer.questionId)!;
      expect(answer.sectionId).toBe(sectionId);
      if (q.type === "SUMMARY_COMPLETION") {
        expect(answer.selectedOptionIds).toEqual([]);
        expect(Object.keys(JSON.parse(answer.textAnswer))).toEqual([String(q.idx)]);
      } else {
        expect(answer.selectedOptionIds).toEqual([privateQuestions.find(k => k.id === q.id)!.options.find(o => o.isCorrect)!.id]);
        expect(answer.textAnswer).toBe("");
      }
    }
    grade(correct);
    await typeBlank("9", "paid"); // The pilot accepts either free or paid.
    grade(await autosave());

    // Wrong controls in each family must receive exactly zero from production graders.
    const tf = questions[0], mcq = questions[9];
    await choose(tf, privateQuestions[0].options.find(o => !o.isCorrect)!.id);
    await choose(mcq, privateQuestions[9].options.find(o => !o.isCorrect)!.id);
    await typeBlank("6", "not-the-answer");
    grade(await autosave(), [tf.id!, mcq.id!, questions[5].id!]);
    await fillCorrect(); await autosave();

    await typeBlank("6", "");
    const cleared = await autosave();
    expect(cleared.answers.find(a => a.questionId === questions[5].id)?.textAnswer).toBe('{"6":""}');
    grade(cleared, [questions[5].id!]);
    await unmount(); sessionStorage.clear(); await mount(); // Server-only restore, not draft camouflage.
    expect(container.querySelector<HTMLInputElement>('input[aria-label="Blank [6]"]')!.value).toBe("");
    expect(container.querySelector<HTMLInputElement>('input[aria-label="Blank [7]"]')!.value).toBe("gears");
    expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(9);

    await typeBlank("7", ""); // Unsent clear must override older server answer on reload.
    const savedBeforeReload = writes.length;
    await unmount(); await mount();
    expect(writes).toHaveLength(savedBeforeReload);
    expect(container.querySelector<HTMLInputElement>('input[aria-label="Blank [7]"]')!.value).toBe("");
    await fillCorrect();
    const beforeSubmit = post.mock.calls.length;
    await React.act(async () => session.submit()); // Do not advance debounce: final save must flush.
    expect(post.mock.calls.slice(beforeSubmit).map(call => call[0])).toEqual([
      `/attempt/autosave/${attemptId}`, `/attempt/submit/${attemptId}`,
    ]);
    expect(post.mock.calls.at(-1)![1]).toEqual({});
    grade(writes.at(-1)!);
    expect(sessionStorage.getItem(`attempt-answers:${attemptId}`)).toBeNull();
    await session.submit();
    await vi.advanceTimersByTimeAsync(2000);
    expect(post.mock.calls.slice(beforeSubmit)).toHaveLength(2);
  });

  it("retains the latest draft after a failed real final-save path and permits retry", async () => {
    await mount(); await fillCorrect();
    post.mockRejectedValueOnce(Object.assign(new Error("conflict"), {
      response: { status: 409, data: { message: "Unrelated conflict" } },
    }));
    await React.act(async () => { await expect(session.submit()).rejects.toThrow("conflict"); });
    expect(post.mock.calls.map(call => call[0])).toEqual([`/attempt/autosave/${attemptId}`]);
    expect(JSON.parse(sessionStorage.getItem(`attempt-answers:${attemptId}`)!)).toEqual(session.answers);
    expect(status).toBe("STARTED");
    await React.act(async () => session.submit());
    grade(writes.at(-1)!);
    expect(status).toBe("SUBMITTED");
    expect(sessionStorage.getItem(`attempt-answers:${attemptId}`)).toBeNull();
  });

  it("uses the actual .NET normalizer, alternatives, regex, and all-or-nothing multi-blank grading", async () => {
    const source = privateQuestions.find(q => q.type === "SUMMARY_COMPLETION")!;
    const keyed = { ...source, promptMd: "Source [3], count [5], code [10]",
      blankAcceptTexts: { "3": ["café", "coffee"], "5": ["two", "2"] }, blankAcceptRegex: { "10": ["[A-Z]{2}\\d{2}"] } };
    const publicQuestion = { ...keyed, blankAcceptTexts: undefined, blankAcceptRegex: undefined };
    let value: Record<string, string> = {};
    function MultiBlankHarness() {
      const [answers, setAnswers] = React.useState({});
      return <QuestionPanel attemptId={attemptId} questions={[publicQuestion]} answers={answers} onAnswersChange={next => {
        setAnswers(next); value = JSON.parse(next[source.id!]);
      }} />;
    }
    container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
    await React.act(async () => root!.render(<MultiBlankHarness />));
    await typeBlank("3", "  CAFE  "); await typeBlank("5", "2"); await typeBlank("10", "ab12");
    const check = (expected: boolean) => {
      const payload = buildAnswerPayload({ [source.id!]: JSON.stringify(value) }, () => sectionId, (_, text) => text);
      expect(JSON.parse(payload.answers[0].textAnswer)).toEqual(value);
      const [result] = dotnet([{ id: "multi-blank", question: keyed, answer: payload.answers[0] }]) as Grade[];
      expect(result.validation).toBeNull(); expect(result.isCorrect).toBe(expected); expect(result.awardedPoints).toBe(expected ? 1 : 0);
    };
    check(true);
    await typeBlank("5", ""); check(false);
    await typeBlank("5", "TWO"); check(true);
    await typeBlank("3", "coffee"); check(true);
    await typeBlank("10", "ab12 extra"); check(false);
  });
});
