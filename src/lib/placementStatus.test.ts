import { describe, expect, it } from "vitest";
import { finalPlacementLevel, isProvisionalPlacementStatus } from "./placementStatus";

describe("provisional placement consumers", () => {
  it("never treats a timed-out GRADED assessment with pending grades as a final level", () => {
    const partial = { status: "GRADED", pendingSkills: ["WRITING"], level: "B1" };
    expect(isProvisionalPlacementStatus(partial)).toBe(true);
    expect(finalPlacementLevel(partial)).toBeNull();
    const revised = { status: "GRADED", pendingSkills: [], level: "B2" };
    expect(isProvisionalPlacementStatus(revised)).toBe(false);
    expect(finalPlacementLevel(revised)).toBe("B2");
  });
  it("handles an in-progress submission and compatible legacy final responses", () => {
    expect(finalPlacementLevel({ status: "SUBMITTED", level: "B1" })).toBeNull();
    expect(finalPlacementLevel({ status: "GRADED", level: "B2" })).toBe("B2");
    expect(finalPlacementLevel(null)).toBeNull();
  });
});
