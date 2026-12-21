// @vitest-environment happy-dom
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeAttemptItem, parseExplicitSkill } from "../components/utils";
import { buildAttemptUrl } from "../attemptNavigation";
import { StreakCalendar } from "../components/StreakCalendar";
import { StatsRow } from "../components/StatsRow";
import { HeroDashboard } from "../components/HeroDashboard";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@/components/PenguinLottie", () => ({
  default: () => <div data-testid="penguin-mock" />,
}));

describe("Home P1 regression checks", () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await React.act(async () => root.unmount());
    container.remove();
  });

  it("resolves Listening from attempt.skill or examSkillById fallback before title heuristic", () => {
    expect(parseExplicitSkill("IELTS_LISTENING")).toBe("Listening");

    const fromAttemptSkill = normalizeAttemptItem({
      attemptId: "att-1",
      examId: "ex-1",
      title: "University Library Orientation",
      skill: "LISTENING",
      status: "IN_PROGRESS",
    });
    expect(fromAttemptSkill.skill).toBe("Listening");
    expect(buildAttemptUrl({ ...fromAttemptSkill, status: "IN_PROGRESS" })).toBe(
      "/do-test/listening/att-1"
    );

    const fromExamMap = normalizeAttemptItem(
      {
        attemptId: "att-2",
        examId: "ex-listening-1",
        title: "University Library Orientation",
        status: "IN_PROGRESS",
      },
      { "ex-listening-1": "Listening" }
    );
    expect(fromExamMap.skill).toBe("Listening");
    expect(buildAttemptUrl({ ...fromExamMap, status: "IN_PROGRESS" })).toBe(
      "/do-test/listening/att-2"
    );
  });

  it("aligns every StreakCalendar cell with its true Monday-first weekday column", async () => {
    await React.act(async () => {
      root.render(<StreakCalendar days={[]} streak={3} />);
    });

    const grid = container.querySelector("div.grid.w-full.grid-cols-7");
    expect(grid).not.toBeNull();
    const cells = Array.from(grid!.children);
    expect(cells.length).toBeGreaterThanOrEqual(35);

    cells.forEach((el, idx) => {
      const dateStr = el.getAttribute("data-date");
      if (!dateStr) return; // leading padding cell
      const expectedCol = (new Date(`${dateStr}T12:00:00`).getDay() + 6) % 7;
      expect(idx % 7).toBe(expectedCol);
    });
  });

  it("renders real StatsRow numbers immediately without starting at 0 before scroll", async () => {
    await React.act(async () => {
      root.render(
        <StatsRow totalAttempts={14} avgScore={78} totalStudyTimeMin={135} streak={5} />
      );
    });

    expect(container.textContent).toContain("14");
    expect(container.textContent).toContain("78%");
    expect(container.textContent).toContain("2h 15m");
    expect(container.textContent).toContain("5d");
  });

  it("distinguishes Daily Goal XP from XP to next level in HeroDashboard", async () => {
    await React.act(async () => {
      root.render(
        <HeroDashboard
          userName="Learner"
          streak={2}
          level={3}
          currentXP={20}
          dailyTarget={50}
          totalXP={180}
          nextLevelXP={500}
        />
      );
    });

    expect(container.textContent).toContain("20");
    expect(container.textContent).toContain("/ 50 XP");
    expect(container.textContent).toContain("Daily Goal");
    expect(container.textContent).toContain("320 XP");
    expect(container.textContent).toContain("to next level");
  });
});
