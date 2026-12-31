// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getResult = vi.hoisted(() => vi.fn());
vi.mock("@/services/attempts", () => ({ getAttemptResultRaw: getResult }));
vi.mock("next/navigation", () => ({ useParams: () => ({ attemptId: "synthetic-placement" }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
import PlacementResultPage from "../page";

const base = {
  attemptId: "synthetic-placement",
  status: "GRADED",
  placementBand: 5,
  placementLevel: "B1",
  readingCorrect: 4,
  listeningCorrect: 4,
  correct: 8,
  total: 20,
  writingBand: null,
  speakingBand: null,
  placementPendingSkills: ["WRITING"],
};
function response(data: Record<string, unknown>) {
  return { data: { isSuccess: true, data } };
}
describe("C11 late placement result revision", () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    getResult.mockReset();
    vi.useFakeTimers();
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.useRealTimers();
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("continues polling a GRADED provisional response, renders late Writing, and stops after final result", async () => {
    getResult.mockResolvedValueOnce(response(base)).mockResolvedValueOnce(response({
      ...base, placementBand: 6.5, writingBand: 9, placementPendingSkills: [], placementResultUpdatedAt: "2026-12-25T04:00:05Z",
    }));
    await act(async () => root.render(<PlacementResultPage />));
    expect(container.textContent).toContain("Provisional Overall Band");
    expect(container.textContent).toContain("5.0");
    expect(container.textContent).toContain("Grading...");
    expect(getResult).toHaveBeenCalledTimes(1);

    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(container.textContent).not.toContain("Provisional Overall Band");
    expect(container.textContent).toContain("6.5");
    expect(container.textContent).toContain("9.0");
    expect(getResult).toHaveBeenCalledTimes(2);

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(getResult).toHaveBeenCalledTimes(2);
  });

  it("stops bounded polling with a provisional label and lets the learner refresh when late grade arrives", async () => {
    getResult.mockResolvedValue(response(base));
    await act(async () => root.render(<PlacementResultPage />));
    await act(async () => vi.advanceTimersByTimeAsync(135_000));
    expect(container.textContent).toContain("AI grading is taking longer than expected");
    expect(container.textContent).toContain("Provisional Overall Band");
    const calls = getResult.mock.calls.length;
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(getResult).toHaveBeenCalledTimes(calls);
    getResult.mockResolvedValue(response({ ...base, placementBand: 6.5, writingBand: 9, placementPendingSkills: [] }));
    const refresh = [...container.querySelectorAll("button")].find(b => b.textContent === "Refresh Result");
    expect(refresh).toBeTruthy();
    await act(async () => refresh!.click());
    expect(container.textContent).toContain("6.5");
    expect(container.textContent).not.toContain("Provisional Overall Band");
    expect(container.textContent).not.toContain("AI grading is taking longer than expected");
  });

  it("does not poll a valid result with omitted optional skills", async () => {
    getResult.mockResolvedValue(response({ ...base, placementPendingSkills: [] }));
    await act(async () => root.render(<PlacementResultPage />));
    expect(container.textContent).not.toContain("Provisional Overall Band");
    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(getResult).toHaveBeenCalledTimes(1);
  });
});
