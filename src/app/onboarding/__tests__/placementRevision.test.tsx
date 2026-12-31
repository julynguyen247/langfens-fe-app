// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  getPlacementStatus: vi.fn(),
  updateMeProfile: vi.fn().mockResolvedValue(undefined),
  createStudyGoal: vi.fn().mockResolvedValue(undefined),
  getActiveStudyGoal: vi.fn().mockResolvedValue({ data: null }),
  fetchUser: vi.fn().mockResolvedValue({ currentLevel: "C1" }),
  user: { currentLevel: "C1" },
}));
vi.mock("@/services/attempts", () => ({ getPlacementStatus: fixture.getPlacementStatus }));
vi.mock("@/services/auth", () => ({ updateMeProfile: fixture.updateMeProfile }));
vi.mock("@/services/studyPlan", () => ({ createStudyGoal: fixture.createStudyGoal, getActiveStudyGoal: fixture.getActiveStudyGoal }));
vi.mock("@/stores/userStore", () => ({ useUserStore: (selector: (state: typeof fixture) => unknown) => selector(fixture) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
import OnboardingPage from "../page";

const partial = { data: { data: { completed: true, status: "GRADED", pendingSkills: ["WRITING"], level: "B1", band: 5, attemptId: "offline" } } };
const revised = { data: { data: { completed: true, status: "GRADED", pendingSkills: [], level: "B2", band: 6.5, attemptId: "offline" } } };

describe("onboarding and revised placement results", () => {
  let root: Root, container: HTMLDivElement;
  beforeEach(() => {
    fixture.getPlacementStatus.mockReset();
    fixture.updateMeProfile.mockClear();
    fixture.createStudyGoal.mockClear();
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
  });
  const click = async (name: string) => {
    const button = [...container.querySelectorAll("button")].find(b => b.textContent?.trim() === name);
    expect(button).toBeTruthy();
    await act(async () => button!.click());
  };

  it.each([
    ["provisional remains", partial, "C1"],
    ["late grade finalizes", revised, "B2"],
  ])("does not persist provisional profile inference when %s", async (_, latest, expected) => {
    fixture.getPlacementStatus.mockResolvedValueOnce(partial).mockResolvedValueOnce(latest);
    await act(async () => root.render(<OnboardingPage />));
    await click("Continue");
    expect(container.textContent).toContain("Provisional (Band 5)");
    expect(container.textContent).toContain("provisional level is not saved as final");
    await click("Continue");
    await click("Complete Setup");
    expect(fixture.getPlacementStatus).toHaveBeenCalledTimes(2);
    expect(fixture.updateMeProfile).toHaveBeenCalledWith(expect.objectContaining({ currentLevel: expected, onboardingCompleted: true }));
    expect(fixture.createStudyGoal).toHaveBeenCalledTimes(1);
  });
});
