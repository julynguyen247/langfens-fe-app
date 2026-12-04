import { describe, it, expect } from "vitest";
import { decodeAnswer } from "../contract";
import type { AttemptAnswerItem } from "../types";

const ans = (overrides: Partial<AttemptAnswerItem>): AttemptAnswerItem => ({
  idx: 0,
  isCorrect: false,
  selectedAnswerText: null,
  selectedOptionIds: null,
  textAnswer: null,
  ...overrides,
} as AttemptAnswerItem);

describe("decodeAnswer", () => {
  it("multiline: 2 lines → 1-indexed dict {1, 2}", () => {
    const out = decodeAnswer(ans({ textAnswer: "cortisol\nnucleus accumbens" }));
    expect(out).toEqual({ 1: "cortisol", 2: "nucleus accumbens" });
  });

  it("multiline: 3 lines → 1-indexed dict {1, 2, 3}", () => {
    const out = decodeAnswer(ans({ textAnswer: "a\nb\nc" }));
    expect(out).toEqual({ 1: "a", 2: "b", 3: "c" });
  });

  it("JSON object: preserved as 1-indexed dict", () => {
    const out = decodeAnswer(
      ans({ textAnswer: '{"1": "cortisol", "2": "nucleus accumbens"}' }),
    );
    expect(out).toEqual({ 1: "cortisol", 2: "nucleus accumbens" });
  });

  it("single-line plaintext: returned as-is", () => {
    const out = decodeAnswer(ans({ textAnswer: "cortisol" }));
    expect(out).toBe("cortisol");
  });

  it("empty textAnswer: empty string", () => {
    const out = decodeAnswer(ans({ textAnswer: "" }));
    expect(out).toBe("");
  });

  it("whitespace-only multiline: empty string (filter trims to nothing)", () => {
    const out = decodeAnswer(ans({ textAnswer: "  \n  \n  " }));
    expect(out).toBe("");
  });

  it("JSON array: preserved as string[]", () => {
    const out = decodeAnswer(ans({ textAnswer: '["a", "b"]' }));
    expect(out).toEqual(["a", "b"]);
  });

  it("selectedOptionIds wins over textAnswer", () => {
    const out = decodeAnswer(
      ans({ selectedOptionIds: ["opt-1"], textAnswer: "ignored" }),
    );
    expect(out).toEqual(["opt-1"]);
  });
});
