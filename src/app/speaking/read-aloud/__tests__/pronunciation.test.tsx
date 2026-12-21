import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { report, row } from "@/components/result/__tests__/pronunciationFixtures";

const mocks = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), remove: vi.fn(), replace: vi.fn(), params: new URLSearchParams() }));
vi.mock("@/utils/api.customize", () => ({ apisSpeaking: { post: mocks.post, get: mocks.get, delete: mocks.remove } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }), useSearchParams: () => mocks.params }));
vi.mock("next/link", () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a href={href} {...props}>{children}</a> }));
vi.mock("../../roleplay/AudioRecorderBar", () => ({ default: () => <div>Recorder</div> }));

import { startPronunciation, getPronunciationAudio } from "@/services/pronunciation";
import { PronunciationReportView } from "@/components/result/PronunciationReportView";
import Page from "../page";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let container: HTMLDivElement;
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
async function render(element: React.ReactNode) { await act(async () => { root.render(element); await tick(); }); }
async function click(element: Element | null) { expect(element).toBeTruthy(); await act(async () => { (element as HTMLElement).click(); await tick(); }); }
function button(text: string) { return Array.from(container.querySelectorAll("button")).find(b => b.textContent?.includes(text))!; }

beforeEach(() => {
  vi.clearAllMocks(); mocks.params = new URLSearchParams();
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  mocks.get.mockImplementation((path: string) => path.endsWith("/audio") ? Promise.resolve({ data: new Blob(["wav"]) })
    : Promise.resolve({ data: { data: path.endsWith("analysis-1") ? row() : [] } }));
  if (!URL.createObjectURL) URL.createObjectURL = () => "";
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-recording");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); });

describe("whole-recording API client", () => {
  it("uploads actual audio, full text and request ID without a client user ID", async () => {
    mocks.post.mockResolvedValue({ data: { data: row("queued") } });
    const audio = new File(["new-audio"], "a-new-user-file.webm", { type: "audio/webm" });
    await startPronunciation(audio, "read_aloud", "A completely new passage.", "request-1");
    const [path, body, options] = mocks.post.mock.calls[0];
    expect(path).toBe("/speaking/pronunciation"); expect(body.get("audio").size).toBe(audio.size);
    expect(body.get("audio").name).toBe(audio.name); expect(body.get("reference")).toBe("A completely new passage.");
    expect(body.get("requestId")).toBe("request-1"); expect(body.has("user_id")).toBe(false);
    expect(options.headers["Content-Type"]).toBeUndefined();
  });
  it("does not send a fictitious reference for free speech", async () => {
    mocks.post.mockResolvedValue({ data: { data: row("queued") } });
    await startPronunciation(new File(["audio"], "own.wav"), "free_speech", "not an intended text", "request-2");
    expect(mocks.post.mock.calls[0][1].get("reference")).toBe("");
    await getPronunciationAudio("owned-id"); expect(mocks.get.mock.calls[0][0]).toBe("/speaking/pronunciation/owned-id/audio");
  });
});

describe("whole-recording findings", () => {
  it("renders the whole text and an error at its last word, not one fixed focus", async () => {
    await render(<PronunciationReportView report={report()} audioUrl="blob:recording" />);
    expect(container.querySelector('[aria-label="Cats: no flag"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="Birds: not fully assessed"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="sing: possible issue"]')).toBeTruthy();
    expect(container.textContent).toContain("Possible missing sound");
    expect(container.textContent).toContain("Raise the back of the tongue");
    expect(container.textContent).toContain("Unassessed does not mean correct");
    await click(container.querySelector('[aria-label="sing: possible issue"]'));
    expect(container.textContent).toContain("Word 4: sing");
  });
  it("replays the server-provided region in the user's recording", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    await render(<PronunciationReportView report={report()} audioUrl="blob:recording" />);
    await click(button("Listen to this region"));
    const audio = container.querySelector("audio")!;
    expect(audio.currentTime).toBe(5.8);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
    audio.currentTime = 7.3;
    await act(async () => audio.dispatchEvent(new Event("timeupdate", { bubbles: true })));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledOnce();
  });
  it("does not describe an ASR mismatch as a confirmed missing word", async () => {
    const data = report(); data.issues[0] = { ...data.issues[0], kind: "word_omission", source: "asr_text_alignment", expected_phone: null };
    await render(<PronunciationReportView report={data} audioUrl="" />);
    expect(container.textContent).toContain("Word not found by ASR in “sing”");
    expect(container.textContent).toContain("not proof of a missing word");
    expect(button("Listen to this region").disabled).toBe(true);
  });
  it("does not turn empty findings into a guarantee of correctness", async () => {
    const data = report(); data.issues = [];
    await render(<PronunciationReportView report={data} audioUrl="" />);
    expect(container.textContent).toContain("not proof the whole recording is correct");
    expect(container.textContent).toContain(
      "Practice estimate from your audio recording — not an official human IELTS rating."
    );
  });
  it("shows suspected heard sound, signal score, and word IPA highlight for substitutions", async () => {
    const data = report();
    data.words[3].phones = [
      { index: 1, phone: "S", ipa: "s", call: "C", status: "analyzed", reason: null, signal: 0.05 },
      { index: 2, phone: "IH", ipa: "ɪ", call: "S", heard_phone: "i", p_s: 0.81, p_o: 0.04, status: "analyzed", reason: null, signal: 0.85 },
      { index: 3, phone: "NG", ipa: "ŋ", call: "C", status: "analyzed", reason: null, signal: 0.02 },
    ];
    data.issues = [{
      id: "sub-1", kind: "phone_substitution", word_index: 3, phone_index: 2, word: "sing",
      expected_phone: "ɪ", heard_phone: "i", heard_text: null, evidence: "suspected", source: "ens3",
      signal: 0.85, p_s: 0.81, p_o: 0.04, start: 5.8, end: 7.2,
      advice: "Use a relaxed, short front vowel, as in sit.",
    }];
    await render(<PronunciationReportView report={data} audioUrl="blob:recording" />);
    expect(container.textContent).toContain("Substitution (S)");
    expect(container.textContent).toContain("Signal 85%");
    expect(container.textContent).not.toContain("/i/ (top-1 model candidate)");
    expect(container.textContent).toContain("Diverged from target sound");
    expect(container.textContent).toContain("S 81% / O 4%");
    expect(container.textContent).toContain("Word IPA:");
    expect(container.textContent).toContain("Practice tip");
    expect(container.textContent).toContain("Use a relaxed, short front vowel, as in sit.");
  });
  it("renders Word IPA highlight for Wave P2-B acoustic sources and hides it for ASR alignment issues", async () => {
    for (const source of ["p2b_prod_conformer", "p2b_e2e_u16"] as const) {
      const data = report();
      data.words[3].phones = [
        { index: 1, phone: "S", ipa: "s", call: "C", status: "analyzed", reason: null, signal: 0.05 },
        { index: 2, phone: "IH", ipa: "ɪ", call: "S", p_s: 0.81, p_o: 0.04, status: "analyzed", reason: null, signal: 0.85 },
      ];
      data.issues = [{
        ...data.issues[0],
        kind: "phone_substitution",
        phone_index: 2,
        expected_phone: "ɪ",
        source,
      }];
      await render(<PronunciationReportView report={data} audioUrl="blob:recording" />);
      expect(container.textContent).toContain("Word IPA:");
    }
    const asrData = report();
    asrData.words[3].phones = [
      { index: 1, phone: "S", ipa: "s", call: "C", status: "analyzed", reason: null, signal: 0.05 },
    ];
    asrData.issues = [{
      ...asrData.issues[0],
      kind: "word_omission",
      source: "asr_text_alignment",
      expected_phone: null,
    }];
    await render(<PronunciationReportView report={asrData} audioUrl="" />);
    expect(container.textContent).not.toContain("Word IPA:");
  });
});

describe("recording submission page", () => {
  it("starts without a hardcoded text and requires intended text only in reading mode", async () => {
    await render(<Page />);
    expect(container.querySelector<HTMLInputElement>('[value="free_speech"]')!.checked).toBe(true);
    expect(container.textContent).not.toContain("Please wait.");
    await click(container.querySelector('[value="read_aloud"]'));
    const input = container.querySelector("textarea")!;
    expect(input.value).toBe(""); expect(button("Analyze my recording").disabled).toBe(true);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "A new multi-sentence passage.");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const fileInput = container.querySelector<HTMLInputElement>('[type="file"]')!;
    Object.defineProperty(fileInput, "files", { value: [new File(["audio"], "actual-user-recording.wav", { type: "audio/wav" })] });
    await act(async () => fileInput.dispatchEvent(new Event("change", { bubbles: true })));
    mocks.post.mockResolvedValue({ data: { data: row("queued") } });
    await click(button("Analyze my recording"));
    expect(mocks.replace).toHaveBeenCalledWith("/speaking/read-aloud?analysisId=analysis-1");
    expect(mocks.post.mock.calls[0][1].get("reference")).toBe("A new multi-sentence passage.");
  });
  it("lets the learner correct an inferred transcript and explicitly submit a new revision on the same audio", async () => {
    mocks.params = new URLSearchParams("analysisId=analysis-1");
    const owned = { ...row(), mode: "free_speech", result: { ...report(), mode: "free_speech", reference_source: "asr_inferred" } };
    mocks.get.mockImplementation((path: string) => path.endsWith("/audio") ? Promise.resolve({ data: new Blob(["saved-wav"], { type: "audio/wav" }) })
      : Promise.resolve({ data: { data: path.endsWith("analysis-1") ? owned : [] } }));
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    await render(<Page />);
    await click(button("Review transcript and reanalyze this recording"));
    expect(container.querySelector("textarea")!.value).toBe(owned.result.transcript);
    expect(container.textContent).toContain("Selected recording: previous-recording.wav");
    expect(mocks.post).not.toHaveBeenCalled(); // Review is not silently treated as verified input.
    mocks.post.mockResolvedValue({ data: { data: { ...row("queued"), id: "analysis-2" } } });
    await click(button("Analyze my recording"));
    expect(mocks.post.mock.calls[0][1].get("audio").name).toBe("previous-recording.wav");
    expect(mocks.replace).toHaveBeenCalledWith("/speaking/read-aloud?analysisId=analysis-2");
  });
  it("loads an owned analysis after navigation and allows deletion", async () => {
    mocks.params = new URLSearchParams("analysisId=analysis-1"); mocks.remove.mockResolvedValue({});
    await render(<Page />);
    expect(container.textContent).toContain("Possible missing sound");
    expect(URL.createObjectURL).toHaveBeenCalled();
    await click(button("Delete recording and analysis"));
    expect(mocks.remove).toHaveBeenCalledWith("/speaking/pronunciation/analysis-1");
    expect(mocks.replace).toHaveBeenCalledWith("/speaking/read-aloud");
  });
  it("stacks upload controls on mobile and clears stale uploaded audio on Practice this word", async () => {
    mocks.params = new URLSearchParams("analysisId=analysis-1");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    await render(<Page />);
    const uploadForm = container.querySelector("form")!;
    expect(uploadForm.className).toContain("flex-col");
    expect(uploadForm.className).toContain("sm:flex-row");

    const fileInput = container.querySelector<HTMLInputElement>('[type="file"]')!;
    Object.defineProperty(fileInput, "files", {
      value: [new File(["audio"], "old-recording.wav", { type: "audio/wav" })],
    });
    await act(async () => fileInput.dispatchEvent(new Event("change", { bubbles: true })));
    expect(container.textContent).toContain("Selected recording: old-recording.wav");

    await click(container.querySelector('[aria-label="sing: possible issue"]'));
    await click(button("Practice this word"));
    expect(container.querySelector("textarea")!.value).toBe("sing");
    expect(container.textContent).not.toContain("Selected recording: old-recording.wav");
    expect(button("Analyze my recording").disabled).toBe(true);
  });
});
