// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRoleplayScenarios: vi.fn(),
  startRoleplaySession: vi.fn(),
  listRoleplaySessions: vi.fn(),
  getSpeakingExams: vi.fn(),
  gradeSpeakingAsync: vi.fn(),
  getSpeakingJob: vi.fn(),
  listSpeakingJobs: vi.fn(),
  listPronunciationSummaries: vi.fn(),
  listPronunciation: vi.fn(),
  getPronunciation: vi.fn(),
  getPronunciationAudio: vi.fn(),
  sendAssistantMessage: vi.fn(),
  confirmAssistantAction: vi.fn(),
  searchParams: new URLSearchParams(),
  pathname: "/analytics",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => mocks.pathname,
  useSearchParams: () => mocks.searchParams,
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

vi.mock("@/services/roleplay", () => ({
  getRoleplayScenarios: mocks.getRoleplayScenarios,
  startRoleplaySession: mocks.startRoleplaySession,
  listRoleplaySessions: mocks.listRoleplaySessions,
  sendRoleplayTurn: vi.fn(),
  sendRoleplayTurnWithSpeech: vi.fn(),
  sendRoleplayTurnAudio: vi.fn(),
  syncRoleplaySession: vi.fn(),
  completeRoleplaySession: vi.fn(),
  getRoleplaySession: vi.fn(),
  deleteRoleplaySession: vi.fn(),
}));

vi.mock("@/services/speaking", async () => {
  const actual = await vi.importActual<typeof import("@/services/speaking")>("@/services/speaking");
  return {
    ...actual,
    getSpeakingExams: mocks.getSpeakingExams,
    gradeSpeakingAsync: mocks.gradeSpeakingAsync,
    getSpeakingJob: mocks.getSpeakingJob,
    listSpeakingJobs: mocks.listSpeakingJobs,
  };
});

vi.mock("@/services/pronunciation", () => ({
  listPronunciationSummaries: mocks.listPronunciationSummaries,
  listPronunciation: mocks.listPronunciation,
  getPronunciation: mocks.getPronunciation,
  getPronunciationAudio: mocks.getPronunciationAudio,
  startPronunciation: vi.fn(),
  deletePronunciation: vi.fn(),
}));

vi.mock("@/services/assistant", async () => {
  const actual = await vi.importActual<typeof import("@/services/assistant")>("@/services/assistant");
  return {
    ...actual,
    sendAssistantMessage: mocks.sendAssistantMessage,
    confirmAssistantAction: mocks.confirmAssistantAction,
  };
});

vi.mock("@/app/speaking/roleplay/AudioRecorderBar", () => ({
  default: () => <div data-testid="recorder" />,
}));

import SpeakingHubPage from "../page";
import RoleplayPage from "../roleplay/page";
import AssistantPage from "@/app/assistant/page";
import { CopilotDrawer } from "@/components/copilot/CopilotDrawer";
import {
  extractSpeakingJobOverallBand,
  extractSpeakingJobSubmissionId,
} from "@/services/speaking";
import { useUserStore } from "@/stores/userStore";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function render(el: React.ReactNode) {
  await act(async () => {
    root.render(el);
    await tick(30);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
  mocks.searchParams = new URLSearchParams();
  mocks.pathname = "/analytics";
  Element.prototype.scrollIntoView = vi.fn();
  useUserStore.setState({ user: { id: "u-test-1", email: "t@test.com", emailConfirmed: true } });

  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);

  mocks.getRoleplayScenarios.mockResolvedValue({
    data: {
      scenarios: [
        { id: "sc-hotel", slug: "hotel-check-in", title: "Hotel Check-In", difficulty: "BEGINNER", ielts_part: "SITUATIONAL", context: "Check in", turn_count_target: 6 },
        { id: "sc-airport", slug: "airport-help-desk", title: "Airport Help Desk", difficulty: "INTERMEDIATE", ielts_part: "SITUATIONAL", context: "Lost bag", turn_count_target: 6 },
      ],
    },
  });
  mocks.listRoleplaySessions.mockResolvedValue([]);
  mocks.getSpeakingExams.mockResolvedValue({ data: { data: [{ id: "exam-1", title: "Part 2 Topic" }] } });
  mocks.listSpeakingJobs.mockResolvedValue([]);
  mocks.listPronunciationSummaries.mockResolvedValue([]);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("Worker 2 Speaking, Roleplay, Assistant & Copilot fixes", () => {
  it("extracts overallBand from compact ob field and submissionId from speaking job", () => {
    const job = {
      id: "job-1",
      submissionId: "sub-99",
      mode: "free_speech",
      accent: "us",
      status: "completed" as const,
      createdAt: "2026-12-05T00:00:00Z",
      updatedAt: "2026-12-05T00:00:05Z",
      result: { id: "sub-99", res: { response: { ob: 3 } } },
    };
    expect(extractSpeakingJobOverallBand(job)).toBe(3);
    expect(extractSpeakingJobSubmissionId(job)).toBe("sub-99");
  });

  it("/speaking wires ?scenario=<id>, removes jargon, shows Band 3.0 + full report link, and refreshes recent jobs without aborting", async () => {
    mocks.gradeSpeakingAsync.mockResolvedValue({ jobId: "job-1", status: "queued", pollUrl: "/speaking/jobs/job-1", createdAt: "2026-12-05T00:00:00Z" });
    mocks.getSpeakingJob.mockResolvedValue({
      id: "job-1",
      submissionId: "sub-123",
      mode: "free_speech",
      accent: "us",
      status: "completed",
      createdAt: "2026-12-05T00:00:00Z",
      updatedAt: "2026-12-05T00:00:02Z",
      result: { id: "sub-123", transcript: "Hello examiner.", res: { response: { ob: 3 } } },
    });
    mocks.listSpeakingJobs.mockResolvedValue([
      { id: "job-1", submissionId: "sub-123", status: "completed", createdAt: "2026-12-05T00:00:00Z" },
    ]);

    await render(<SpeakingHubPage />);
    expect(container.textContent).not.toContain("Groq");
    expect(container.textContent).not.toContain("Cascade Qdrant Wipe");

    const airportLink = container.querySelector('a[href="/speaking/roleplay?scenario=sc-airport"]');
    expect(airportLink).toBeTruthy();

    const tab3 = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("3. IELTS Mock")
    )!;
    await act(async () => {
      tab3.click();
      await tick(30);
    });
    expect(container.textContent).not.toContain("202 Accepted");

    const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(fileInput, "files", {
      value: [new File(["RIFFwav"], "sample.wav", { type: "audio/wav" })],
    });
    await act(async () => fileInput.dispatchEvent(new Event("change", { bubbles: true })));

    const submitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Submit for Grading")
    )!;
    await act(async () => {
      submitBtn.click();
      await tick(40);
    });

    expect(container.textContent).toContain("Overall Band: 3.0");
    const reportLink = container.querySelector('a[href="/attempts/sub-123?source=speaking"]');
    expect(reportLink?.textContent).toContain("View full speaking report");
    expect(container.textContent).not.toContain("No recent jobs.");
    // Verify listSpeakingJobs was called without an aborted signal on refresh
    const lastJobsCallSignal = mocks.listSpeakingJobs.mock.calls.at(-1)?.[0] as AbortSignal | undefined;
    expect(lastJobsCallSignal?.aborted ?? false).toBe(false);
  });

  it("/speaking/roleplay pre-selects scenario from ?scenario=<id>", async () => {
    window.history.replaceState({}, "", "/speaking/roleplay?scenario=sc-airport");
    await render(<RoleplayPage />);
    const pressedBtn = container.querySelector('button[aria-pressed="true"]');
    expect(pressedBtn?.textContent).toContain("Airport Help Desk");
    expect(container.textContent).not.toContain("Groq");
  });

  it("/assistant renders Markdown, hides green badge on failed tool_results, persists to localStorage, and clears on New chat", async () => {
    mocks.sendAssistantMessage.mockResolvedValue({
      session_id: "sess-persist-1",
      mode: "tutor",
      reply: "**Key rule:**\n\n- Use past simple for finished actions",
      abstained: false,
      citations: [],
      tool_results: [{ tool_name: "", error: "Unknown tool: call_tool" }],
      pending_action: null,
      memory_facts_count: 2,
    });

    await render(<AssistantPage />);
    expect(container.textContent).not.toContain("HMAC-confirmed");
    expect(container.textContent).not.toContain("11 tools");

    const input = container.querySelector<HTMLInputElement>("input[placeholder]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Explain past simple");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const form = container.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await tick(40);
    });

    // Markdown rendered cleanly (not raw **asterisks**)
    expect(container.querySelector("strong")?.textContent).toBe("Key rule:");
    expect(container.querySelector("li")?.textContent).toContain("Use past simple");
    expect(container.textContent).not.toContain("**Key rule:**");
    // No green "Tool executed:" badge for failed tool_results
    expect(container.textContent).not.toContain("Tool executed:");
    expect(container.textContent).toContain("Action could not be completed");

    // Rehydrate on remount
    await act(async () => root.unmount());
    root = createRoot(container);
    await render(<AssistantPage />);
    expect(container.textContent).toContain("Explain past simple");
    expect(container.querySelector("strong")?.textContent).toBe("Key rule:");

    // New chat clears persisted conversation
    const newChatBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "New chat"
    )!;
    await act(async () => {
      newChatBtn.click();
      await tick(20);
    });
    expect(container.textContent).not.toContain("Explain past simple");
    expect(window.localStorage.getItem("langfens:assistant:session:u-test-1")).toBeNull();
  });

  it("CopilotDrawer uses compact icon-only mobile FAB and renders Markdown + non-green failed tool badge", async () => {
    await render(<CopilotDrawer />);
    const fab = container.querySelector('button[aria-label="Open AI Copilot Drawer"]')!;
    expect(fab.className).toContain("bottom-4");
    expect(fab.className).toContain("right-4");
    const labelSpan = fab.querySelector("span")!;
    expect(labelSpan.className).toContain("hidden");
    expect(labelSpan.className).toContain("sm:inline");

    mocks.sendAssistantMessage.mockResolvedValue({
      session_id: "s2",
      mode: "tutor",
      reply: "**Tip:** Focus on linking words.",
      abstained: false,
      citations: [],
      tool_results: [{ tool_name: "create_sm2_flashcard", result: { created: false, error: "deck_id required" } }],
      pending_action: null,
      memory_facts_count: 0,
    });
    await act(async () => (fab as HTMLElement).click());
    const input = container.querySelector<HTMLInputElement>("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Help");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await tick(30);
    });
    expect(container.querySelector("strong")?.textContent).toBe("Tip:");
    expect(container.textContent).not.toContain("Action applied:");
    expect(container.textContent).toContain("Action could not be completed");
  });
});
