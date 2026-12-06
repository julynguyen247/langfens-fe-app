import { describe, expect, it } from "vitest";
import { formatNotificationMessage } from "./notifications";

describe("formatNotificationMessage", () => {
  it("formats legacy pronunciation decimal (Score: 0.9) as percentage", () => {
    expect(
      formatNotificationMessage({
        title: "Pronunciation Practice Completed!",
        message: "You earned +30 XP for completing Pronunciation practice (Score: 0.9).",
        data: JSON.stringify({ xp: 30, skill: "PRONUNCIATION" }),
      })
    ).toBe("You earned +30 XP for completing Pronunciation practice (Score: 90%).");
  });

  it("keeps already-formatted pronunciation percentage idempotent", () => {
    expect(
      formatNotificationMessage({
        title: "Pronunciation Practice Completed!",
        message: "You earned +30 XP for completing Pronunciation practice (Score: 91%).",
        data: JSON.stringify({ xp: 30, skill: "PRONUNCIATION" }),
      })
    ).toBe("You earned +30 XP for completing Pronunciation practice (Score: 91%).");
  });

  it("leaves non-pronunciation IELTS band scores untouched", () => {
    expect(
      formatNotificationMessage({
        title: "Writing Practice Completed!",
        message: "You earned +50 XP for completing Writing practice (Score: 6.5).",
        data: JSON.stringify({ xp: 50, skill: "WRITING" }),
      })
    ).toBe("You earned +50 XP for completing Writing practice (Score: 6.5).");
  });
});
