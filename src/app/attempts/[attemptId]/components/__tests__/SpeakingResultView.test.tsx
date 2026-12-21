import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { row } from "@/components/result/__tests__/pronunciationFixtures";
import type { AttemptResult, SpeakingDetail } from "../../types";

const mocks = vi.hoisted(() => ({ params: new URLSearchParams(), get: vi.fn(), audio: vi.fn(), remove: vi.fn() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => mocks.params, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/services/pronunciation", () => ({ getPronunciation: mocks.get, getPronunciationAudio: mocks.audio, deletePronunciation: mocks.remove }));
vi.mock("../ConfettiTrigger", () => ({ ConfettiTrigger: () => null }));
vi.mock("@/components/ui/ScoreCounter", () => ({ ScoreCounter: ({ value }: { value: number }) => <span>{value}</span> }));
import { SpeakingResultView } from "../SpeakingResultView";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const attempt: AttemptResult = { attemptId: "submission-1", status: "GRADED", finishedAt: "2026-11-30T00:00:00Z", timeUsedSec: 30,
  correctCount: 0, totalPoints: 0, awardedTotal: 0, needsManualReview: 0, questions: [], totalTime: "00:30" };
let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.clearAllMocks(); mocks.params = new URLSearchParams(); mocks.get.mockResolvedValue(row()); mocks.audio.mockResolvedValue(new Blob(["saved audio"]));
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  if (!URL.createObjectURL) URL.createObjectURL = () => "";
  if (!URL.revokeObjectURL) URL.revokeObjectURL = () => {};
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:result-recording"); vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); });
async function render(speakingDetail: SpeakingDetail | null = null) {
  await act(async () => root.render(<SpeakingResultView attemptData={attempt} speakingDetail={speakingDetail} overallBand={6.5} headerTitle="Speaking Result" />));
}

it("shows the acoustic report and playback directly on the Speaking result instead of linking to a separate page", async () => {
  mocks.params.set("pronunciationId", "analysis-1"); await render();
  expect(container.textContent).toContain("Possible missing sound /ŋ/ in “sing”");
  expect(container.textContent).toContain("Audio Pronunciation Diagnostics");
  expect(container.textContent).not.toContain("from transcript");
  expect(container.querySelector('audio[aria-label="Your analyzed recording"]')).toBeTruthy();
  expect(container.querySelector('a[href*="read-aloud"]')).toBeNull();
});

it("uses red/amber styling for low bands (< 4.5) and audio-assisted pronunciation label when linked", async () => {
  mocks.params.set("pronunciationId", "analysis-1");
  await act(async () =>
    root.render(
      <SpeakingResultView
        attemptData={attempt}
        speakingDetail={{
          submissionId: "submission-1",
          pronunciationAnalysisId: "analysis-1",
          fluencyAndCoherence: { band: 0.5, comment: "Very limited output." },
          pronunciation: { band: 4.0, comment: "Frequent sound omissions." },
        }}
        overallBand={2.5}
        headerTitle="Speaking Result"
      />
    )
  );
  const pills = Array.from(container.querySelectorAll("span")).filter((el) =>
    el.textContent?.startsWith("Band ")
  );
  const band05 = pills.find((el) => el.textContent?.includes("Band 0.5"))!;
  const band40 = pills.find((el) => el.textContent?.includes("Band 4.0"))!;
  expect(band05.className).toContain("bg-[#FFF1F2]");
  expect(band05.className).not.toContain("bg-[#F0FDF4]");
  expect(band40.className).toContain("bg-[#FFFBEB]");
  expect(band40.className).not.toContain("bg-[#F0FDF4]");
  expect(container.textContent).toContain("Pronunciation (Audio-Assisted)");
  expect(container.textContent).not.toContain("Pronunciation (from transcript)");
});

it("shows the full pronunciation report from speakingDetail when opened from history without query params", async () => {
  await render({ submissionId: "submission-1", pronunciationAnalysisId: "analysis-1", pronunciationStatus: "partial" });
  expect(mocks.get).toHaveBeenCalledWith("analysis-1", expect.any(AbortSignal));
  expect(mocks.audio).toHaveBeenCalledWith("analysis-1", expect.any(AbortSignal));
  expect(container.textContent).toContain("Possible missing sound /ŋ/ in “sing”");
  expect(container.querySelector('audio[aria-label="Your analyzed recording"]')).toBeTruthy();
  expect(container.textContent).not.toContain("No audio analysis is linked to this older result");
});

it("does not invent an acoustic report for older unlinked results", async () => {
  await render(); expect(container.textContent).toContain("No audio analysis is linked to this older result");
  expect(mocks.get).not.toHaveBeenCalled(); expect(mocks.audio).not.toHaveBeenCalled();
});

it("keeps the band result readable when acoustic analysis could not start", async () => {
  mocks.params.set("pronunciationId", "unavailable"); await render();
  expect(container.textContent).toContain("No sound-level diagnosis was produced");
  expect(container.textContent).toContain("6.5"); expect(mocks.get).not.toHaveBeenCalled();
});
