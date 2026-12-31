// @vitest-environment happy-dom
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminGeneratePage from "../page";
import * as api from "../generationApi";
import type { ExamReviewStatus, GenerationConfig, GenerationResult, GenerationRun, ImportedExam } from "../types";
import AdminLayout from "../../layout";
import ReadingPaperRedirect from "../../exams/reading-paper/page";

let currentQueryString = "";
const mockPush = vi.fn((url: string) => {
  const qIndex = url.indexOf("?");
  currentQueryString = qIndex >= 0 ? url.slice(qIndex) : "";
});

const mockReplace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => new URLSearchParams(currentQueryString),
  usePathname: () => "/admin/generate",
}));
vi.mock("../../_lib/adminAuth", () => ({
  useRequireAdmin: () => ({ isAuthorized: true, isLoading: false }),
  clearStoredAdminUser: vi.fn(),
}));

vi.mock("../generationApi", () => ({
  getGenerationConfig: vi.fn(),
  getGenerationEvidence: vi.fn(),
  listGenerationRuns: vi.fn(),
  getGenerationRun: vi.fn(),
  startGenerationRun: vi.fn(),
  cancelGenerationRun: vi.fn(),
  getGenerationResult: vi.fn(),
  subscribeGenerationProgress: vi.fn(),
  getGenerationArtifact: vi.fn(),
  importDraft: vi.fn(),
  getExamReview: vi.fn(),
  approveExamRevision: vi.fn(),
  publishExam: vi.fn(),
}));

const domainProfiles: GenerationConfig["domainProfiles"] = {
  reading: { label: "Reading", questionCount: 13 },
  grammar: { label: "Grammar", questionCount: 10 },
};

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const sampleRun: GenerationRun = {
  id: "gen-1730000000000-abc1234",
  domain: "reading",
  status: "running",
  createdAt: "2026-11-03T10:00:00Z",
  startedAt: "2026-11-03T10:00:01Z",
  configuration: {
    domain: "reading",
    topic: "The Urban Heat Island",
    questionCount: 13,
    provider: "default",
    model: "MiniMax-M2.7",
  },
  stats: {
    durationMs: 15000,
    tokens: { input: 12500, output: 4300, total: 16800 },
  },
};

const sampleResult: GenerationResult = {
  runId: sampleRun.id,
  artifactRef: `/api-generation/jobs/${sampleRun.id}/artifact`,
  overallStatus: "UNVERIFIED",
  publicationReady: false,
  publicationIntegration: "NOT_IMPLEMENTED",
  publicationNotes: "Automated generation output requires verified reviewer evidence before publication.",
  questionCount: 13,
  answerSlotCount: 13,
  axes: {
    structure: "PASS",
    semantic: "UNVERIFIED",
    ieltsExamination: "UNVERIFIED",
    backendFixtureParity: "PASS",
    backendRuntimeEvidence: "UNVERIFIED",
    reviewProvenance: "UNVERIFIED",
  },
  checks: [
    { id: "QUESTION_COUNT_13", status: "PASS", message: "Exactly 13 questions verified" },
    { id: "SINGLE_PASSAGE", status: "PASS", message: "Passage contains 850 words" },
  ],
  diagnostics: [
    { code: "PUBLICATION_NOT_IMPLEMENTED", status: "UNVERIFIED", message: "Staged publication integration is not implemented." },
  ],
  studentPreview: {
    id: "exam-1",
    title: "IELTS Academic Reading: The Urban Heat Island",
    slug: "ielts-reading-urban-heat-island",
    category: "IELTS",
    level: "B2_C1",
    durationMin: 60,
    sections: [
      {
        id: "sec-1",
        idx: 1,
        title: "The Urban Heat Island",
        instructionsMd: "Read the passage and answer questions 1-13.",
        passageMd: "Urban heat islands occur when cities replace natural land cover with dense concentrations of pavement, buildings, and other surfaces that absorb and retain heat.",
        questions: [],
        questionGroups: [
          {
            id: "grp-1",
            idx: 1,
            startIdx: 1,
            endIdx: 2,
            instructionMd: "Do the following statements agree with the information?",
            questions: [
              {
                id: "q-1",
                idx: 1,
                displayIdx: 1,
                type: "TRUE_FALSE_NOT_GIVEN",
                skill: "READING",
                difficulty: 2,
                promptMd: "Pavement and buildings absorb heat.",
                options: [
                  { id: "opt-1", idx: 1, contentMd: "True" },
                  { id: "opt-2", idx: 2, contentMd: "False" },
                  { id: "opt-3", idx: 3, contentMd: "Not Given" },
                ],
              },
              {
                id: "q-2",
                idx: 2,
                displayIdx: 2,
                type: "TRUE_FALSE_NOT_GIVEN",
                skill: "READING",
                difficulty: 2,
                promptMd: "Cities cool down faster than rural areas.",
                options: [
                  { id: "opt-4", idx: 1, contentMd: "True" },
                  { id: "opt-5", idx: 2, contentMd: "False" },
                  { id: "opt-6", idx: 3, contentMd: "Not Given" },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  adminInspection: {
    title: "IELTS Academic Reading: The Urban Heat Island",
    passageMd: "Urban heat islands occur when cities replace natural land cover...",
    questions: [
      {
        id: "q-1",
        idx: 1,
        type: "TRUE_FALSE_NOT_GIVEN",
        promptMd: "Pavement and buildings absorb heat.",
        explanationMd: "Paragraph 1 explicitly mentions surfaces absorbing heat.",
        options: [
          { id: "opt-1", idx: 1, contentMd: "True", isCorrect: true },
          { id: "opt-2", idx: 2, contentMd: "False", isCorrect: false },
          { id: "opt-3", idx: 3, contentMd: "Not Given", isCorrect: false },
        ],
      },
      {
        id: "q-2",
        idx: 2,
        type: "TRUE_FALSE_NOT_GIVEN",
        promptMd: "Cities cool down faster than rural areas.",
        explanationMd: "Paragraph 1 states rural areas cool faster.",
        options: [
          { id: "opt-4", idx: 1, contentMd: "True", isCorrect: false },
          { id: "opt-5", idx: 2, contentMd: "False", isCorrect: true },
          { id: "opt-6", idx: 3, contentMd: "Not Given", isCorrect: false },
        ],
      },
    ],
  },
};

describe("Admin AI Exam Generation Page", () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    currentQueryString = "";
    vi.mocked(api.getGenerationConfig).mockResolvedValue({
      mode: "native",
      supportedDomains: ["reading", "grammar"],
      domainProfiles,
      defaultDomain: "reading",
      defaultQuestionCount: 13,
      allowedProviders: [
        { id: "default", label: "Default (MiniMax-M2.7 Native Profile)" },
        { id: "minimax", label: "MiniMax", models: ["MiniMax-M2.7"] },
      ],
    });
    vi.mocked(api.getGenerationEvidence).mockRejectedValue(new Error("No local run"));
    vi.mocked(api.listGenerationRuns).mockResolvedValue([]);
    vi.mocked(api.getGenerationRun).mockResolvedValue(sampleRun);
    vi.mocked(api.startGenerationRun).mockResolvedValue(sampleRun);
    vi.mocked(api.cancelGenerationRun).mockResolvedValue({ success: true, message: "Cancelled" });
    vi.mocked(api.getGenerationResult).mockResolvedValue(sampleResult);
    vi.mocked(api.subscribeGenerationProgress).mockImplementation((_id, onProgress) => {
      onProgress({
        runId: sampleRun.id,
        status: "running",
        phase: "authoring_questions",
        message: "Authoring questions with canonical builders...",
        elapsedMs: 5000,
        milestones: [
          { id: "INITIALIZATION", name: "Agent & Reading tools initialization", status: "completed" },
          { id: "PASSAGE_AUTHORING", name: "Academic passage generation", status: "completed" },
          { id: "QUESTION_AUTHORING", name: "Authoring 13 canonical questions", status: "running" },
          { id: "STRUCTURAL_VALIDATION", name: "Contract & schema validation", status: "pending" },
          { id: "SEMANTIC_REVIEW", name: "Specialist semantic review", status: "pending" },
          { id: "EXAMINER_REVIEW", name: "IELTS examiner evaluation", status: "pending" },
          { id: "COMPLETION_GATE", name: "6-axis completion gate verification", status: "pending" },
        ],
        timestamp: new Date().toISOString(),
      });
      return () => {};
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await React.act(async () => root.unmount());
    container.remove();
    vi.resetAllMocks();
  });

  it("renders page header and initial generation form", async () => {
    await React.act(async () => {
      root.render(<AdminGeneratePage />);
    });

    expect(container.textContent).toContain("AI Exam Generation");
    expect(container.textContent).toContain("Launch IELTS Content Generation");
    expect(container.textContent).toContain("13 Questions / 13 Marks");
    expect(container.querySelector("input#topic-input")).toBeTruthy();
  });

  it("keeps historical evidence visible without enabling new generation", async () => {
    vi.mocked(api.getGenerationConfig).mockResolvedValue({
      mode: "evidence", supportedDomains: ["reading"], defaultDomain: "reading",
      defaultQuestionCount: 13, domainProfiles, allowedProviders: [],
    });
    vi.mocked(api.getGenerationEvidence).mockResolvedValue({
      mode: "OFFLINE_REPLAY_OF_HISTORICAL_LIVE_RUN", run_id: "recorded-run", model: "historic-model",
      publication_ready: false, historical_rules_pass: { all_n_per_arm: 60, all: { A: 27, B: 25, C: 54 } },
      examples: [{
        jobId: "recorded-job-c", domain: "grammar", topic: "Topic", title: "Generated exam example", created: "2026-11-18",
        wall_ms: 100, model_calls: 3, subagent_calls: 2, gates: { rules: "PASS" },
        artifact_sha256: "artifact-hash", receipt_sha256: "receipt-hash",
        revisions: [{ index: 0, verdict: "FAIL", score: 70, codes: [] }, { index: 1, verdict: "PASS", score: 100, codes: [] }],
        preview: { questions: [{ number: 1, type: "MCQ", prompt: "Preview question", options: [] }] },
      }],
    });
    await React.act(async () => root.render(<AdminGeneratePage />));
    expect(container.textContent).toContain("Evidence-only mode");
    expect(container.textContent).toContain("70 → 100");
    expect(container.textContent).toContain("Preview question");
    expect(container.querySelector("form")).toBeNull();
  });

  it("populates topic input when a suggestion chip is clicked", async () => {
    await React.act(async () => {
      root.render(<AdminGeneratePage />);
    });

    const suggestionBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("The Urban Heat Island")
    );
    expect(suggestionBtn).toBeTruthy();

    await React.act(async () => {
      suggestionBtn!.click();
    });

    const input = container.querySelector("input#topic-input") as HTMLInputElement;
    expect(input.value).toBe("The Urban Heat Island");
  });

  it("submits generation request and displays live monitor with milestones", async () => {
    await React.act(async () => {
      root.render(<AdminGeneratePage />);
    });

    const input = container.querySelector("input#topic-input") as HTMLInputElement;
    await React.act(async () => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      nativeSetter?.call(input, "Deep Sea Hydrothermal Vents");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const form = container.querySelector("form");
    expect(form).toBeTruthy();

    await React.act(async () => {
      form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(api.startGenerationRun).toHaveBeenCalledWith({
      domain: "reading",
      topic: "Deep Sea Hydrothermal Vents",
      questionCount: 13,
    });

    // Monitor should appear with Run ID and milestones
    expect(container.textContent).toContain(sampleRun.id);
    expect(container.textContent).toContain("Academic passage generation");
    expect(container.textContent).toContain("Authoring 13 canonical questions");
    expect(container.textContent).toContain("Cancel Run");
  });

  it("requests Grammar with exactly 10 questions", async () => {
    await React.act(async () => root.render(<AdminGeneratePage />));
    const select = container.querySelector<HTMLSelectElement>("#generation-domain")!;
    await React.act(async () => {
      select.value = "grammar";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.textContent).toContain("10 Questions / 10 Marks");
    await React.act(async () => {
      Array.from(container.querySelectorAll("button")).find(button => button.textContent === "Academic hedging")!.click();
    });
    await React.act(async () => {
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(api.startGenerationRun).toHaveBeenCalledWith({ domain: "grammar", questionCount: 10, topic: "Academic hedging" });
  });

  it("imports Grammar as a Draft, requires revision approval and rechecks a stale Publish", async () => {
    const run: GenerationRun = { ...sampleRun, domain: "grammar", status: "completed",
      configuration: { ...sampleRun.configuration, domain: "grammar", questionCount: 10 } };
    const draft: ImportedExam = { id: "exam-grammar", title: "Grammar exam", category: "GRAMMAR",
      status: "DRAFT", level: "B2", durationMin: 15, descriptionMd: null, imageUrl: null };
    const pending: ExamReviewStatus = { exam: draft, examId: draft.id, status: "DRAFT", sourceRunId: run.id, artifactSha256: "artifact-hash",
      approvedRevisionSha256: null, currentRevisionSha256: "revision-1", isApproved: false };
    const approved: ExamReviewStatus = { ...pending, approvedRevisionSha256: "revision-1", isApproved: true };
    vi.mocked(api.getGenerationRun).mockResolvedValue(run);
    vi.mocked(api.getGenerationResult).mockResolvedValue({ ...sampleResult, questionCount: 10, artifactSha256: "artifact-hash" });
    vi.mocked(api.importDraft).mockResolvedValue({ exam: draft, alreadyImported: false, importedRevisionSha256: "revision-1" });
    vi.mocked(api.getExamReview).mockResolvedValueOnce(pending)
      .mockResolvedValueOnce({ ...pending, currentRevisionSha256: "revision-2" })
      .mockResolvedValueOnce({ ...approved, status: "PUBLISHED", exam: { ...draft, status: "PUBLISHED" } });
    vi.mocked(api.approveExamRevision).mockResolvedValue(approved);
    vi.mocked(api.publishExam).mockRejectedValueOnce(new Error("Approve the current revision.")).mockResolvedValueOnce(undefined);
    currentQueryString = `?runId=${run.id}`;
    await React.act(async () => root.render(<AdminGeneratePage />));
    const button = (name: string) => Array.from(container.querySelectorAll("button")).find(el => el.textContent === name)!;
    const click = async (name: string) => React.act(async () => button(name).click());
    await click("Import Draft to Exam Bank");
    expect(api.importDraft).toHaveBeenCalledWith({ domain: "grammar", kind: "jobs", jobId: run.id, artifactSha256: "artifact-hash" });
    expect(container.textContent).toContain("Imported Draft");
    expect(button("Publish").disabled).toBe(true);
    await click("Approve Revision");
    expect(api.approveExamRevision).toHaveBeenCalledWith(draft.id, pending.currentRevisionSha256);
    expect(button("Publish").disabled).toBe(false);
    await click("Publish");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Approve the current revision");
    expect(button("Publish").disabled).toBe(true);
    expect(button("Approve Revision").disabled).toBe(true);
    expect(container.textContent).toContain("must be reviewed in Exam Bank");
    expect(api.approveExamRevision).toHaveBeenCalledTimes(1);
    // An independent editor actually reviews the changed revision, then the
    // generation page refresh sees the approved state and can publish it.
    vi.mocked(api.getExamReview).mockReset()
      .mockResolvedValueOnce({ ...approved, currentRevisionSha256: "revision-2", approvedRevisionSha256: "revision-2" })
      .mockResolvedValueOnce({ ...approved, status: "PUBLISHED", exam: { ...draft, status: "PUBLISHED" } });
    await click("Refresh status");
    await click("Publish");
    expect(api.publishExam).toHaveBeenCalledWith(draft);
    expect(container.textContent).toContain("Published");
    expect(button("Publish")).toBeUndefined();
  });

  it("redirects the legacy Reading Paper page and hides its sidebar link", async () => {
    await React.act(async () => root.render(<AdminLayout><ReadingPaperRedirect /></AdminLayout>));
    expect(mockReplace).toHaveBeenCalledWith("/admin/generate");
    expect(container.querySelector('aside a[href="/admin/exams/reading-paper"]')).toBeNull();
    expect(container.querySelector('aside a[href="/admin/generate"]')).not.toBeNull();
  });

  it("reconnects to existing run when loaded with ?runId in URL query", async () => {
    currentQueryString = `?runId=${sampleRun.id}`;

    await React.act(async () => {
      root.render(<AdminGeneratePage />);
    });

    expect(api.getGenerationRun).toHaveBeenCalledWith(sampleRun.id);
    expect(container.textContent).toContain(sampleRun.id);
    expect(container.textContent).toContain("Live Harness Status");
  });

  it("calls cancelGenerationRun when Cancel Run button is clicked", async () => {
    currentQueryString = `?runId=${sampleRun.id}`;

    await React.act(async () => {
      root.render(<AdminGeneratePage />);
    });

    const cancelBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("Cancel Run")
    );
    expect(cancelBtn).toBeTruthy();

    await React.act(async () => {
      cancelBtn!.click();
    });

    expect(api.cancelGenerationRun).toHaveBeenCalledWith(sampleRun.id);
  });

  it("renders verified result preview when run completes without leaking private keys", async () => {
    const completedRun: GenerationRun = {
      ...sampleRun,
      status: "completed",
    };
    vi.mocked(api.getGenerationRun).mockResolvedValue(completedRun);
    currentQueryString = `?runId=${completedRun.id}`;

    await React.act(async () => {
      root.render(<AdminGeneratePage />);
    });

    expect(api.getGenerationResult).toHaveBeenCalledWith(completedRun.id);

    // Header summary
    expect(container.textContent).toContain("Generated IELTS Reading Content");
    expect(container.textContent).toContain("13 Questions");
    expect(container.textContent).toContain("Import Draft to Exam Bank");
    expect(Array.from(container.querySelectorAll("button")).some(el => el.textContent === "Publish")).toBe(false);
    expect(container.textContent).not.toContain("Paragraph 1 explicitly mentions");

    // Student preview passage
    expect(container.textContent).toContain("The Urban Heat Island");
    expect(container.textContent).toContain("Urban heat islands occur when cities");

    // Questions rendered
    expect(container.textContent).toContain("Question 1");
    expect(container.textContent).toContain("Question 2");

    // Check tabs
    const adminTab = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent === "Admin Answer Key"
    );
    expect(adminTab).toBeTruthy();

    await React.act(async () => {
      adminTab!.click();
    });

    // Admin view should show explanation
    expect(container.textContent).toContain("Author's Explanation");
    expect(container.textContent).toContain("Paragraph 1 explicitly mentions");

    // Gate tab
    const gateTab = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent === "Completion Gate"
    );
    expect(gateTab).toBeTruthy();

    await React.act(async () => {
      gateTab!.click();
    });

    expect(container.textContent).toContain("6-Axis Completion Gate");
    expect(container.textContent).toContain("structure");
    expect(container.textContent).toContain("semantic");
    expect(container.textContent).toContain("ielts Examination");
  });

  it("renders the agent terminal console with live logs, tags, and controls", async () => {
    const runWithLogs: GenerationRun = {
      ...sampleRun,
      logs: [
        { timestamp: "2026-11-03T10:00:00Z", level: "info", source: "runtime", message: "Harness runtime initialized" },
        { timestamp: "2026-11-03T10:00:01Z", level: "agent", source: "passage-author", message: "Authoring academic passage" },
        { timestamp: "2026-11-03T10:00:02Z", level: "tool", source: "question-author", message: "create_completion tool executed" },
      ],
    };
    vi.mocked(api.getGenerationRun).mockResolvedValue(runWithLogs);
    currentQueryString = `?runId=${runWithLogs.id}`;

    await React.act(async () => {
      root.render(<AdminGeneratePage />);
    });

    expect(container.textContent).toContain("Harness Agent Terminal");
    expect(container.textContent).toContain("Harness runtime initialized");
    expect(container.textContent).toContain("@passage-author");
    expect(container.textContent).toContain("@question-author");
    expect(container.textContent).toContain("Scroll: ON");

    // Check filter selector
    const select = container.querySelector("select") as HTMLSelectElement;
    expect(select).toBeTruthy();
  });
});
