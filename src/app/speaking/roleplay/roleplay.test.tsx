import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RoleplayHistory } from "@/components/roleplay/RoleplayHistory";
import type { RoleplaySessionDetail } from "@/services/roleplay";
import RoleplayPage from "./page";

const api = vi.hoisted(() => ({
  getRoleplayScenarios: vi.fn(), startRoleplaySession: vi.fn(), sendRoleplayTurnWithSpeech: vi.fn(),
  sendRoleplayTurnAudio: vi.fn(), syncRoleplaySession: vi.fn(), completeRoleplaySession: vi.fn(),
  listRoleplaySessions: vi.fn(), getRoleplaySession: vi.fn(), deleteRoleplaySession: vi.fn(),
}));
vi.mock("@/services/roleplay", () => api);
vi.mock("@/services/pronunciation", () => ({ startPronunciation: vi.fn() }));
vi.mock("./AudioRecorderBar", () => ({ default: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const timestamp = "2026-12-01T20:00:00Z";
const report: RoleplaySessionDetail["report"] = {
  status: "completed", avgContentScore: .8, avgGrammarScore: 0, avgLexicalScore: null, avgFluencyScore: null,
  userTurnCount: 1, agentTurnCount: 2, offTopicCount: 0,
  focusAreas: [{ criterion: "Grammar", note: "Try a complete sentence", count: 2 }],
  scoreNote: "Roleplay coaching metrics only, not calibrated IELTS exam bands or acoustic phoneme scores.",
};
const row: RoleplaySessionDetail = {
  id: "db-1", externalSessionId: "ai-1", scenarioSlug: "cafe", scenarioTitle: "Café",
  startedAt: timestamp, updatedAt: timestamp, completedAt: timestamp, turnCount: 1,
  avgContentScore: .8, avgGrammarScore: 0, avgLexicalScore: null, avgFluencyScore: null,
  turns: [{ turnIndex: 1, speaker: "agent", text: "What would you like?", createdAt: timestamp }], report,
};
const opening = { turn_index: 1, speaker: "agent", text: "What would you like?", timestamp };
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.resetAllMocks();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  api.getRoleplayScenarios.mockResolvedValue({ data: { scenarios: [{
    id: "s1", slug: "cafe", title: "Café", difficulty: "BEGINNER", ielts_part: "SITUATIONAL", turn_count_target: 5,
  }] } });
  api.startRoleplaySession.mockResolvedValue({ data: { session_id: "ai-1", user_id: "jwt-user", agent_message: opening } });
  api.syncRoleplaySession.mockResolvedValue({ id: row.id });
  api.completeRoleplaySession.mockResolvedValue(row);
  api.listRoleplaySessions.mockResolvedValue([row]);
  api.getRoleplaySession.mockResolvedValue(row);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function button(text: string) {
  return Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim() === text)!;
}

it("keeps chatting after a failed save, retries the transcript, and renders the completed report", async () => {
  vi.stubGlobal("speechSynthesis", undefined);
  api.syncRoleplaySession.mockRejectedValueOnce(new Error("offline"));
  api.sendRoleplayTurnWithSpeech.mockResolvedValue({ data: {
    user_message: { ...opening, turn_index: 2, speaker: "user", text: "A tea, please" },
    agent_message: { ...opening, turn_index: 3, text: "Coming right up" },
    content_score: .8, grammar_score: 0, lexical_score: null,
    feedback: { grammar: "Try a complete sentence", pronunciation: "Not a saved coaching criterion" },
  } });
  await act(async () => root.render(<RoleplayPage />));
  expect(container.textContent).toContain("Text-to-speech is unavailable");
  await act(async () => button("Start session").click());
  expect(api.startRoleplaySession).toHaveBeenCalledWith({ scenario_slug: "cafe" });
  expect(container.textContent).toContain("History could not be saved yet");
  const input = container.querySelector<HTMLInputElement>('input[placeholder]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "A tea, please");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button("Send").click());
  expect(container.textContent).toContain("Coming right up");
  expect(container.textContent).not.toContain("History could not be saved yet");
  const saved = api.syncRoleplaySession.mock.lastCall?.[0];
  expect(saved.expectedUserId).toBe("jwt-user");
  expect(saved.turns.map((t: { turnIndex: number }) => t.turnIndex)).toEqual([1, 2, 3]);
  expect(saved.turns[1]).toMatchObject({ grammarScore: 0, lexicalScore: null, feedback: { grammar: "Try a complete sentence" } });
  expect(saved.turns[1].feedback).not.toHaveProperty("pronunciation");

  await act(async () => button("End Session & View Report").click());
  expect(api.completeRoleplaySession).toHaveBeenCalledWith("db-1");
  expect(container.textContent).toContain("Post-Session Report");
  expect(Array.from(container.querySelectorAll("dd"), (el) => el.textContent)).toEqual(["80%", "0%", "Not assessed", "Not assessed"]);
  expect(container.textContent).toContain("Try a complete sentence (2 turns)");
  expect(input.disabled).toBe(true);
  await act(async () => button("Start a new session").click());
  expect(api.startRoleplaySession).toHaveBeenCalledTimes(2);
});

it("auto-speaks new AI replies only when the learner enables it", async () => {
  const speak = vi.fn();
  const cancel = vi.fn();
  vi.stubGlobal("speechSynthesis", { speak, cancel });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  await act(async () => root.render(<RoleplayPage />));
  const toggle = container.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  expect(toggle.checked).toBe(false);
  await act(async () => toggle.click());
  await act(async () => button("Start session").click());
  expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: opening.text }));
  await act(async () => toggle.click());
  expect(toggle.checked).toBe(false);
  expect(cancel).toHaveBeenCalled();
});

it("shows saved sessions on history and opens a transcript with its report", async () => {
  await act(async () => root.render(<RoleplayHistory title="AI Roleplay Sessions" />));
  expect(container.textContent).toContain("AI Roleplay Sessions");
  expect(container.textContent).toContain("Café");
  expect(button("Delete")).toBeUndefined();
  await act(async () => button("Review").click());
  expect(api.getRoleplaySession).toHaveBeenCalledWith("db-1");
  expect(container.textContent).toContain("Post-Session Report");
  expect(container.textContent).toContain("What would you like?");
});

it("deletes a previous session from the roleplay list after confirmation", async () => {
  api.deleteRoleplaySession.mockResolvedValue(undefined);
  api.listRoleplaySessions.mockResolvedValueOnce([row]).mockResolvedValue([]);
  await act(async () => root.render(<RoleplayHistory title="Past Sessions" allowDelete />));
  await act(async () => button("Review").click());
  await act(async () => button("Delete").click());
  expect(api.deleteRoleplaySession).not.toHaveBeenCalled();
  await act(async () => button("Confirm delete").click());
  expect(api.deleteRoleplaySession).toHaveBeenCalledWith("db-1");
  expect(container.textContent).toContain("No saved roleplay sessions yet.");
  expect(container.textContent).not.toContain("What would you like?");
});
