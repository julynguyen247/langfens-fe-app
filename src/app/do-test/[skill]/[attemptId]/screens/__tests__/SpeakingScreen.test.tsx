import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { row } from "@/components/result/__tests__/pronunciationFixtures";

const mocks = vi.hoisted(() => ({
  exam: vi.fn(), grade: vi.fn(), start: vi.fn(), get: vi.fn(), audio: vi.fn(), remove: vi.fn(),
  push: vi.fn(), replace: vi.fn(), params: new URLSearchParams(),
  recorder: { status: "idle", mediaBlobUrl: undefined as string | undefined }, startRecording: vi.fn(), stopRecording: vi.fn(), clearBlobUrl: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }), useSearchParams: () => mocks.params,
  usePathname: () => "/do-test/speaking/attempt-1",
}));
vi.mock("next/link", () => ({ default: ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props}>{children}</a> }));
vi.mock("@/stores/useAttemptStore", () => ({ useAttemptStore: (select: (state: unknown) => unknown) => select({ byId: { "attempt-1": { paper: { id: "exam-1" } } } }) }));
vi.mock("react-media-recorder", () => ({ useReactMediaRecorder: () => ({ ...mocks.recorder, startRecording: mocks.startRecording, stopRecording: mocks.stopRecording, clearBlobUrl: mocks.clearBlobUrl }) }));
vi.mock("@/components/VoiceWaveAnimation", () => ({ default: () => <div>Recording waveform</div> }));
vi.mock("@/components/Modal", () => ({ default: ({ open, children, footer }: { open: boolean; children: React.ReactNode; footer: React.ReactNode }) => open ? <div role="dialog">{children}{footer}</div> : null }));
vi.mock("@/services/speaking", () => ({ getSpeakingExamsById: mocks.exam, gradeSpeaking: mocks.grade }));
vi.mock("@/services/pronunciation", () => ({ startPronunciation: mocks.start, getPronunciation: mocks.get, getPronunciationAudio: mocks.audio, deletePronunciation: mocks.remove }));

import { SpeakingScreen } from "../SpeakingScreen";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let container: HTMLDivElement;
const file = () => new File(["my own audio"], "my-answer.webm", { type: "audio/webm" });
function button(text: string) { return Array.from(container.querySelectorAll("button")).find(b => b.textContent?.trim() === text)!; }
async function render() { await act(async () => root.render(<SpeakingScreen attemptId="attempt-1" />)); }
async function select(audio = file()) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [audio], configurable: true });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  return audio;
}
async function submit(label = "Submit recording") {
  await act(async () => button(label).click());
  expect(container.querySelector('[role="dialog"]')).toBeTruthy();
  await act(async () => button("Submit").click());
}
const bandResponse = () => ({ data: { data: { id: "submission-1", res: { overallBand: 6.5 } } } });

beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks(); mocks.params = new URLSearchParams();
  mocks.recorder.status = "idle"; mocks.recorder.mediaBlobUrl = undefined;
  mocks.exam.mockResolvedValue({ data: { data: { id: "exam-1", title: "Describe a book", taskText: "Describe a book you enjoyed." } } });
  mocks.grade.mockResolvedValue(bandResponse()); mocks.start.mockResolvedValue(row("queued"));
  mocks.get.mockResolvedValue(row()); mocks.audio.mockResolvedValue(new Blob(["saved recording"])); mocks.remove.mockResolvedValue({});
  if (!URL.createObjectURL) URL.createObjectURL = () => "";
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:preview");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Speaking test inline pronunciation flow", () => {
  it("previews an uploaded file, then one submission shows findings on the test page without navigation", async () => {
    await render(); const audio = await select();
    expect(container.textContent).toContain("Selected recording: my-answer.webm");
    expect(container.querySelector('audio[aria-label="Preview your speaking recording"]')).toBeTruthy();
    expect(mocks.grade).not.toHaveBeenCalled(); expect(mocks.start).not.toHaveBeenCalled();
    await submit();
    expect(mocks.grade).toHaveBeenCalledOnce();
    expect(mocks.grade).toHaveBeenCalledWith({ examId: "exam-1", timeSpentSeconds: 0, speech: audio });
    expect(mocks.start).toHaveBeenCalledOnce();
    expect(mocks.start).toHaveBeenCalledWith(audio, "free_speech", "", expect.any(String));
    expect(container.textContent).toContain("Possible missing sound /ŋ/ in “sing”");
    expect(container.textContent).toContain("Raise the back of the tongue");
    expect(container.textContent).toContain("Estimated band: 6.5");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.replace.mock.calls.every(([url]) => url.startsWith("/do-test/speaking/attempt-1"))).toBe(true);
    const lastUrl = new URL(mocks.replace.mock.lastCall![0], "http://localhost");
    expect(lastUrl.searchParams.get("speakingSubmissionId")).toBe("submission-1");
    expect(lastUrl.searchParams.get("pronunciationId")).toBe("analysis-1");
    expect(container.querySelector('a[href*="read-aloud"]')).toBeNull();
    expect(container.querySelector('a[href^="/attempts/submission-1"]')).toBeTruthy();
  });

  it("handles recorded audio through the same submit button instead of requiring a second upload", async () => {
    mocks.recorder.status = "stopped"; mocks.recorder.mediaBlobUrl = "blob:mic-recording";
    const recording = new Blob(["microphone audio"], { type: "audio/webm" });
    vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, blob: async () => recording } as Response);
    await render(); await submit();
    expect(fetch).toHaveBeenCalledOnce();
    expect(mocks.grade.mock.calls[0][0].speech).toBe(recording);
    expect(mocks.start.mock.calls[0][0]).toBe(recording);
    expect(container.textContent).toContain("Possible missing sound");
  });

  it("shows pronunciation while band grading is still running and ignores double submission", async () => {
    let completeBand!: (value: ReturnType<typeof bandResponse>) => void;
    mocks.grade.mockImplementation(() => new Promise(resolve => { completeBand = resolve; }));
    await render(); await select();
    await act(async () => button("Submit recording").click());
    const confirm = button("Submit");
    await act(async () => { confirm.click(); confirm.click(); });
    expect(mocks.grade).toHaveBeenCalledOnce(); expect(mocks.start).toHaveBeenCalledOnce();
    expect(container.textContent).toContain("band grading is in progress");
    expect(container.textContent).toContain("Possible missing sound");
    await act(async () => completeBand(bandResponse()));
    expect(container.textContent).toContain("Estimated band: 6.5");
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("does not hide acoustic findings or invent a band when the transcript grader fails", async () => {
    mocks.grade.mockRejectedValue(new Error("grader down"));
    await render(); await select(); await submit();
    expect(container.textContent).toContain("Band grading is unavailable");
    expect(container.textContent).toContain("Possible missing sound");
    expect(container.textContent).not.toContain("Estimated band:");
    expect(container.querySelector('a[href^="/attempts/"]')).toBeNull();
    mocks.grade.mockResolvedValue(bandResponse());
    await submit("Retry unavailable feedback");
    expect(mocks.start).toHaveBeenCalledOnce(); // Never resubmit the successful analysis.
    expect(mocks.grade).toHaveBeenCalledTimes(2);
  });

  it("retains successful grading when pronunciation submission fails and reuses its request ID on retry", async () => {
    mocks.start.mockRejectedValueOnce(new Error("worker unavailable")).mockResolvedValue(row("queued"));
    await render(); await select(); await submit();
    expect(container.textContent).toContain("No sound-level diagnosis was produced");
    expect(container.textContent).toContain("Estimated band: 6.5");
    await submit("Retry unavailable feedback");
    expect(mocks.grade).toHaveBeenCalledOnce();
    expect(mocks.start).toHaveBeenCalledTimes(2);
    expect(mocks.start.mock.calls[1][3]).toBe(mocks.start.mock.calls[0][3]);
    expect(container.textContent).toContain("Possible missing sound");
  });

  it("restores saved analysis IDs on reload without re-uploading or grading again", async () => {
    mocks.params = new URLSearchParams("speakingSubmissionId=submission-1&pronunciationId=analysis-1");
    await render();
    expect(container.textContent).toContain("Possible missing sound");
    expect(mocks.start).not.toHaveBeenCalled(); expect(mocks.grade).not.toHaveBeenCalled();
    expect(container.querySelector('a[href^="/attempts/submission-1"]')).toBeTruthy();
  });

  it("resets prior findings when starting a new recording and releases playback URLs", async () => {
    await render(); await select(); await submit();
    expect(container.textContent).toContain("Possible missing sound");
    await act(async () => button("Reset audio & try again").click());
    expect(container.textContent).not.toContain("Possible missing sound");
    expect(container.textContent).not.toContain("Estimated band: 6.5");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
    const url = new URL(mocks.replace.mock.lastCall![0], "http://localhost");
    expect(url.searchParams.has("pronunciationId")).toBe(false);
    expect(url.searchParams.has("speakingSubmissionId")).toBe(false);
  });

  it("stops microphone recording at the supported three-minute limit", async () => {
    mocks.recorder.status = "recording";
    await render();
    await act(async () => { await vi.advanceTimersByTimeAsync(180000); });
    expect(mocks.stopRecording).toHaveBeenCalledOnce();
    expect(mocks.start).not.toHaveBeenCalled(); expect(mocks.grade).not.toHaveBeenCalled();
  });

  it("rejects invalid audio before either backend request", async () => {
    await render(); await select(new File([], "empty.wav"));
    expect(container.textContent).toContain("non-empty recording up to 25 MiB");
    expect(mocks.start).not.toHaveBeenCalled(); expect(mocks.grade).not.toHaveBeenCalled();
    expect(button("Submit recording").disabled).toBe(true);
  });

  it("does not let late submission responses navigate or overwrite a different page", async () => {
    let completeAnalysis!: (value: ReturnType<typeof row>) => void;
    mocks.start.mockImplementation(() => new Promise(resolve => { completeAnalysis = resolve; }));
    await render(); await select(); await submit();
    const replaces = mocks.replace.mock.calls.length;
    await act(async () => root.unmount());
    await act(async () => completeAnalysis(row()));
    expect(mocks.replace).toHaveBeenCalledTimes(replaces);
    expect(mocks.push).not.toHaveBeenCalled();
    root = createRoot(container);
  });
});
