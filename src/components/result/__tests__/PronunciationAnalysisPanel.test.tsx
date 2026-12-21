import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { row } from "./pronunciationFixtures";

const mocks = vi.hoisted(() => ({ get: vi.fn(), audio: vi.fn(), remove: vi.fn() }));
vi.mock("@/services/pronunciation", () => ({ getPronunciation: mocks.get, getPronunciationAudio: mocks.audio, deletePronunciation: mocks.remove }));
import { PronunciationAnalysisPanel } from "../PronunciationAnalysisPanel";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let container: HTMLDivElement;
async function render(id = "analysis-1", onDeleted?: () => void) {
  await act(async () => root.render(<PronunciationAnalysisPanel key={id} analysisId={id} onDeleted={onDeleted} />));
}
async function advance(ms: number) { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); }
function button(text: string) { return Array.from(container.querySelectorAll("button")).find(b => b.textContent?.includes(text))!; }

beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks();
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  mocks.get.mockResolvedValue(row()); mocks.audio.mockResolvedValue(new Blob(["owned-recording"])); mocks.remove.mockResolvedValue({});
  if (!URL.createObjectURL) URL.createObjectURL = () => "";
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:owned-recording");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("inline pronunciation analysis", () => {
  it("polls queued/processing jobs, then shows full report inline and stops polling", async () => {
    mocks.get.mockResolvedValueOnce(row("queued")).mockResolvedValueOnce(row("processing")).mockResolvedValue(row());
    await render(); expect(container.textContent).toContain("queued for pronunciation analysis");
    await advance(1500); expect(container.textContent).toContain("Analyzing the words and sounds");
    await advance(1500);
    expect(container.textContent).toContain("Possible missing sound /ŋ/ in “sing”");
    expect(container.textContent).toContain("Unassessed does not mean correct");
    expect(container.querySelector('audio[aria-label="Your analyzed recording"]')?.getAttribute("src")).toBe("blob:owned-recording");
    expect(container.querySelector('a[href*="read-aloud"]')).toBeNull();
    await advance(5000); expect(mocks.get).toHaveBeenCalledTimes(3);
  });

  it("retries a transient status failure without restarting analysis", async () => {
    mocks.get.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(row());
    await render(); expect(container.textContent).toContain("no successful result has been assumed");
    await advance(2500); expect(container.textContent).toContain("Possible missing sound");
    expect(container.textContent).not.toContain("Could not refresh");
  });

  it("treats missing/foreign/expired analysis as unavailable, not a correct recording", async () => {
    mocks.get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
    await render(); await advance(10000);
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("expired or not accessible");
    expect(container.querySelector('[aria-label="Whole-recording pronunciation report"]')).toBeNull();
  });

  it("keeps the written report if private audio playback fails", async () => {
    mocks.audio.mockRejectedValue(new Error("missing audio"));
    await render();
    expect(container.textContent).toContain("Recording playback is unavailable");
    expect(container.textContent).toContain("Possible missing sound");
    expect(button("Listen to this region").disabled).toBe(true);
  });

  it("displays failure without inventing an error-free report", async () => {
    mocks.get.mockResolvedValue({ ...row("failed"), result: null, error: "Model unavailable; no result produced." });
    await render();
    expect(container.textContent).toContain("Model unavailable");
    expect(container.textContent).not.toContain("No findings were returned");
    expect(container.querySelector('[aria-label="Whole-recording pronunciation report"]')).toBeNull();
  });

  it("cancels/deletes on this page and aborts polling and private playback", async () => {
    mocks.get.mockResolvedValue(row("processing")); const deleted = vi.fn();
    await render("analysis-1", deleted);
    const pollSignal = mocks.get.mock.calls[0][1] as AbortSignal;
    const audioSignal = mocks.audio.mock.calls[0][1] as AbortSignal;
    await act(async () => button("Cancel and delete").click());
    expect(mocks.remove).toHaveBeenCalledWith("analysis-1"); expect(deleted).toHaveBeenCalledOnce();
    expect(pollSignal.aborted).toBe(true); expect(audioSignal.aborted).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:owned-recording");
    await advance(10000); expect(mocks.get).toHaveBeenCalledOnce();
  });

  it("does not clear a new recording when deletion of a previous analysis finishes late", async () => {
    let finishDelete!: () => void;
    mocks.remove.mockImplementationOnce(() => new Promise<void>(resolve => { finishDelete = resolve; }));
    const deleted = vi.fn();
    await render("analysis-1", deleted);
    await act(async () => button("Delete private audio and pronunciation analysis").click());
    mocks.get.mockResolvedValue({ ...row("processing"), id: "analysis-2" });
    await render("analysis-2", deleted);
    await act(async () => finishDelete());
    expect(deleted).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Analyzing the words and sounds");
  });

  it("never displays a previous recording after switching analysis IDs", async () => {
    let finishOld!: (value: ReturnType<typeof row>) => void;
    mocks.get.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockResolvedValue({ ...row("processing"), id: "analysis-2" });
    await render(); const oldSignal = mocks.get.mock.calls[0][1] as AbortSignal;
    await render("analysis-2");
    await act(async () => finishOld(row()));
    expect(oldSignal.aborted).toBe(true);
    expect(container.textContent).not.toContain("Possible missing sound");
    expect(container.textContent).toContain("Analyzing the words and sounds");
  });
});
