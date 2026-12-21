// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const push = vi.fn();
  const replace = vi.fn();
  const back = vi.fn();
  return {
    push,
    replace,
    back,
    router: { push, replace, back },
    searchParams: new URLSearchParams(),
    params: { skill: "writing", examId: "exam-t2" } as Record<string, string>,
    getWritingExamById: vi.fn(),
    getWritingHistoryById: vi.fn(),
    getWritingJob: vi.fn(),
    gradeWritingAsync: vi.fn(),
    startWritingExam: vi.fn(),
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  useSearchParams: () => mocks.searchParams,
  useParams: () => mocks.params,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, initial: _i, animate: _a, exit: _e, transition: _t, ...props }: any) => <div {...props}>{children}</div>,
    button: ({ children, whileHover: _h, whileTap: _w, initial: _i, animate: _a, transition: _t, ...props }: any) => <button {...props}>{children}</button>,
    circle: ({ initial: _i, animate: _a, transition: _t, ...props }: any) => <circle {...props} />,
  },
}));

vi.mock("@/services/writing", () => ({
  getWritingExamById: mocks.getWritingExamById,
  getWritingHistoryById: mocks.getWritingHistoryById,
  getWritingJob: mocks.getWritingJob,
  gradeWritingAsync: mocks.gradeWritingAsync,
  startWritingExam: mocks.startWritingExam,
}));

vi.mock("@/services/attempts", () => ({
  autoSaveAttempt: vi.fn().mockResolvedValue({}),
  startAttempt: vi.fn(),
}));

vi.mock("@/services/exams", () => ({
  getPublicExams: vi.fn().mockResolvedValue({ data: { data: [] } }),
}));

vi.mock("@/services/speaking", () => ({
  startSpeakingExam: vi.fn(),
}));

import { WritingScreen } from "../WritingScreen";
import StartAttemptPage from "../../../start/[examId]/page";
import { useAttemptStore } from "@/stores/useAttemptStore";
import { useLoadingStore } from "@/stores/loading";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

async function renderEl(el: React.ReactNode) {
  await act(async () => {
    root.render(el);
    await tick(30);
  });
}

function setTextareaValue(ta: HTMLTextAreaElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(ta, value);
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  useAttemptStore.setState({ byId: {}, answeredIdsByAttempt: {}, submitHandlers: {}, isSubmitting: false });
  useLoadingStore.setState({ isLoading: false });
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

describe("WritingScreen & Writing StartScreen regressions", () => {
  it("handles SUCCEEDED async grading job status, clears loading overlay, and redirects", async () => {
    mocks.getWritingExamById.mockResolvedValue({
      data: {
        data: {
          id: "exam-t2",
          title: "Children and Screen Time",
          slug: "task2-opinion-children-screen-time",
          taskText: "Write at least 250 words.",
          examType: 2,
          minWords: 250,
          durationMin: 40,
          imageUrl: "",
        },
      },
    });
    mocks.gradeWritingAsync.mockResolvedValue({
      data: { data: { jobId: "job-1", status: "PENDING" } },
    });
    mocks.getWritingJob.mockResolvedValue({
      data: { data: { jobId: "job-1", status: "SUCCEEDED", submissionId: "sub-999" } },
    });

    await renderEl(<WritingScreen attemptId="exam-t2" />);

    expect(container.textContent).toContain("Target: 250 words");
    expect(container.textContent).toContain("40:00");
    expect(container.querySelector("img")).toBeNull();

    const ta = container.querySelector("textarea")!;
    await act(async () => {
      setTextareaValue(ta, "Children spend too much time on screens today.");
    });

    const openSubmitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Submit Answer")
    )!;
    await act(async () => {
      openSubmitBtn.click();
    });

    const confirmBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Submit"
    )!;
    await act(async () => {
      confirmBtn.click();
      await tick(30);
    });

    expect(mocks.getWritingJob).toHaveBeenCalledWith("job-1");
    expect(mocks.push).toHaveBeenCalledWith("/attempts/sub-999?source=writing");
    expect(useLoadingStore.getState().isLoading).toBe(false);
  });

  it("handles FAILED async grading job status cleanly without sticking loading overlay", async () => {
    mocks.getWritingExamById.mockResolvedValue({
      data: {
        data: {
          id: "exam-t1",
          title: "Population by Age Group — Bar Chart",
          slug: "task1-academic-bar-chart-population-by-age",
          taskText: "Summarise the chart. Write at least 150 words.",
          examType: 1,
          minWords: 150,
          durationMin: 20,
          imageUrl: "/media/writing/task1-bar-chart.svg",
        },
      },
    });
    mocks.gradeWritingAsync.mockResolvedValue({
      data: { data: { jobId: "job-fail", status: "PENDING" } },
    });
    mocks.getWritingJob.mockResolvedValue({
      data: { data: { jobId: "job-fail", status: "FAILED", error: "Upstream timeout" } },
    });

    await renderEl(<WritingScreen attemptId="exam-t1" />);

    expect(container.textContent).toContain("Target: 150 words");
    expect(container.textContent).toContain("20:00");
    expect(container.textContent).toContain("overview");
    expect(container.textContent).not.toContain("intro, body, conclusion");
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "/media/writing/task1-bar-chart.svg"
    );

    const ta = container.querySelector("textarea")!;
    await act(async () => {
      setTextareaValue(ta, "The chart compares age demographics across UK, Japan, and India.");
    });

    const openSubmitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Submit Answer")
    )!;
    await act(async () => {
      openSubmitBtn.click();
    });
    const confirmBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Submit"
    )!;
    await act(async () => {
      confirmBtn.click();
      await tick(30);
    });

    expect(useLoadingStore.getState().isLoading).toBe(false);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Upstream timeout");
  });

  it("displays Back to Practice Hub and real title/duration/word target on Writing start screen", async () => {
    mocks.params = { skill: "writing", examId: "exam-t2" };
    mocks.getWritingExamById.mockResolvedValue({
      data: {
        data: {
          id: "exam-t2",
          title: "Children and Screen Time",
          slug: "task2-opinion-children-screen-time",
          examType: 2,
          minWords: 250,
          durationMin: 40,
          unitLabel: "Task 2",
        },
      },
    });

    await renderEl(<StartAttemptPage />);

    const backLink = container.querySelector('a[href="/practice"]');
    expect(backLink?.textContent).toContain("Back to Practice Hub");
    expect(container.textContent).toContain("Children and Screen Time");
    expect(container.textContent).toContain("40 min");
    expect(container.textContent).toContain("250+ words");
  });

  it("discards stale expired empty draft from localStorage and starts a fresh full timer", async () => {
    window.localStorage.setItem(
      "writing-draft:exam-t2",
      JSON.stringify({
        answer: "   ",
        deadlineMs: Date.now() - 60_000,
        durationSec: 2400,
      })
    );
    mocks.getWritingExamById.mockResolvedValue({
      data: {
        data: {
          id: "exam-t2",
          title: "Children and Screen Time",
          slug: "task2-opinion-children-screen-time",
          taskText: "Write at least 250 words.",
          examType: 2,
          minWords: 250,
          durationMin: 40,
        },
      },
    });

    await renderEl(<WritingScreen attemptId="exam-t2" />);

    expect(container.textContent).toContain("40:00");
    expect(container.textContent).not.toContain("00:00");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    const persisted = JSON.parse(window.localStorage.getItem("writing-draft:exam-t2") || "{}");
    expect(persisted.deadlineMs).toBeGreaterThan(Date.now());
    expect(persisted.answer).toBe("");
  });

  it("preserves an expired non-empty draft without auto-submitting and offers Reset timer", async () => {
    window.localStorage.setItem(
      "writing-draft:exam-t1",
      JSON.stringify({
        answer: "My in-progress essay about the chart.",
        deadlineMs: Date.now() - 120_000,
        durationSec: 1200,
      })
    );
    mocks.getWritingExamById.mockResolvedValue({
      data: {
        data: {
          id: "exam-t1",
          title: "Population by Age Group",
          slug: "task1-bar-chart",
          taskText: "Summarise the chart. Write at least 150 words.",
          examType: 1,
          minWords: 150,
          durationMin: 20,
        },
      },
    });

    await renderEl(<WritingScreen attemptId="exam-t1" />);

    expect(mocks.gradeWritingAsync).not.toHaveBeenCalled();
    expect(container.querySelector("textarea")?.value).toBe(
      "My in-progress essay about the chart."
    );
    expect(container.textContent).toContain("00:00");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Time expired");

    const resetBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Reset timer"
    );
    expect(resetBtn).toBeDefined();

    await act(async () => {
      resetBtn!.click();
      await tick(20);
    });

    expect(container.textContent).toContain("20:00");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    const persisted = JSON.parse(window.localStorage.getItem("writing-draft:exam-t1") || "{}");
    expect(persisted.deadlineMs).toBeGreaterThan(Date.now());
    expect(persisted.answer).toBe("My in-progress essay about the chart.");
  });

  it("clears stale expired empty writing draft when clicking Begin Test on Start screen", async () => {
    mocks.params = { skill: "writing", examId: "exam-t2" };
    window.localStorage.setItem(
      "writing-draft:exam-t2",
      JSON.stringify({
        answer: "",
        deadlineMs: Date.now() - 30_000,
        durationSec: 2400,
      })
    );
    mocks.getWritingExamById.mockResolvedValue({
      data: {
        data: {
          id: "exam-t2",
          title: "Children and Screen Time",
          examType: 2,
          minWords: 250,
          durationMin: 40,
        },
      },
    });
    mocks.startWritingExam.mockResolvedValue({
      data: { data: { id: "exam-t2", title: "Children and Screen Time" } },
    });

    await renderEl(<StartAttemptPage />);

    const beginBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Begin Test")
    )!;
    await act(async () => {
      beginBtn.click();
      await tick(30);
    });

    expect(window.localStorage.getItem("writing-draft:exam-t2")).toBeNull();
    expect(mocks.replace).toHaveBeenCalledWith("/do-test/writing/exam-t2");
  });
});
