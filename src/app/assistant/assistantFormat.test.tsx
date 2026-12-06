// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanCitationExcerpt,
  formatStudyReference,
  formatToolLabel,
  inferCitationCategory,
} from "./assistantFormat";

const mocks = vi.hoisted(() => ({
  sendAssistantMessage: vi.fn(),
  confirmAssistantAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/services/assistant", async () => {
  const actual = await vi.importActual<typeof import("@/services/assistant")>(
    "@/services/assistant"
  );
  return {
    ...actual,
    sendAssistantMessage: mocks.sendAssistantMessage,
    confirmAssistantAction: mocks.confirmAssistantAction,
  };
});

import AssistantPage from "./page";
import { useUserStore } from "@/stores/userStore";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("assistantFormat helpers", () => {
  it("maps RAG chunk ID prefixes to friendly study categories", () => {
    expect(inferCitationCategory("gram-art-01")).toBe("Grammar");
    expect(inferCitationCategory("speak-02")).toBe("Speaking");
    expect(inferCitationCategory("writ-task2-01")).toBe("Writing");
    expect(inferCitationCategory("wrt-t1-01-intro")).toBe("Writing");
    expect(inferCitationCategory("k1-t2-ta-b7")).toBe("Writing");
    expect(inferCitationCategory("read-04")).toBe("Reading");
    expect(inferCitationCategory("list-03")).toBe("Listening");
    expect(inferCitationCategory("listen-02")).toBe("Listening");
    expect(inferCitationCategory("unknown-99")).toBe("Study Guide");
    expect(inferCitationCategory(1, "[speak-09] (61%) Fluency tip.")).toBe(
      "Speaking"
    );
  });

  it("strips internal chunk IDs and raw scores and trims broken trailing fragments cleanly", () => {
    expect(
      formatStudyReference({
        id: "gram-art-01",
        excerpt:
          "[gram-art-01] (54%) Rule: Choose 'a' or 'an' based on the opening sound of the following word, not the spelling.",
      })
    ).toEqual({
      category: "Grammar",
      excerpt:
        "Rule: Choose 'a' or 'an' based on the opening sound of the following word, not the spelling.",
    });

    // Backend hard-truncated trailing 1-char orphan fragment
    expect(
      cleanCitationExcerpt(
        "[gram-wo-01] (50%) Rule: Keep subject-verb order. Error: The study examines why d"
      )
    ).toBe("Rule: Keep subject-verb order. Error: The study examines why…");

    // Backend hard-truncated inside an opening quote
    expect(
      cleanCitationExcerpt(
        "Rule: Do not use 'about' after 'discuss' / 'mention' / 'e"
      )
    ).toBe("Rule: Do not use 'about' after 'discuss' / 'mention'…");

    // Trailing dangling arrow + orphan char snaps cleanly to the finished sentence
    expect(
      cleanCitationExcerpt("Rule: Use singular verbs with 'the number of'. → C")
    ).toBe("Rule: Use singular verbs with 'the number of'.");

    // Long snippet without sentence boundary truncates at word boundary (never mid-word)
    const longNoPeriod =
      "Rule: Maintain clear logical progression between your main topic sentence and supporting evidence when developing an academic argument across paragraphs in IELTS Task 2 writing";
    const trimmed = cleanCitationExcerpt(longNoPeriod, 90);
    expect(trimmed.length).toBeLessThanOrEqual(91);
    expect(trimmed.endsWith("…")).toBe(true);
    expect(trimmed).not.toMatch(/\b[a-z]{1,2}…$/);

    // Contractions are preserved intact
    expect(
      cleanCitationExcerpt(
        "Rule: Don't omit the linking verb before a predicative adjective."
      )
    ).toBe("Rule: Don't omit the linking verb before a predicative adjective.");
  });

  it("humanizes known snake_case tool names and falls back cleanly", () => {
    expect(formatToolLabel("get_learner_weaknesses")).toBe(
      "Reviewed your weak areas"
    );
    expect(formatToolLabel("get_study_plan")).toBe("Checked your study plan");
    expect(formatToolLabel("update_study_plan")).toBe("Updated your study plan");
    expect(formatToolLabel("create_study_plan")).toBe("Created your study plan");
    expect(formatToolLabel("get_recent_attempts")).toBe("Reviewed recent tests");
    expect(formatToolLabel("save_vocabulary")).toBe("Saved vocabulary");
    expect(formatToolLabel("add_flashcard")).toBe("Saved vocabulary");
    expect(formatToolLabel("custom_score_check")).toBe("Custom score check");
  });
});

describe("AssistantPage UI polish", () => {
  let container: HTMLDivElement;
  let root: Root;

  const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    useUserStore.setState({
      user: { id: "u-polish-1", email: "p@test.com", emailConfirmed: true },
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("renders untruncated mode cards, 4 starter chips, collapsed study references, and humanized tool badges", async () => {
    mocks.sendAssistantMessage.mockResolvedValue({
      session_id: "sess-polish-1",
      mode: "tutor",
      reply: "Focus on articles and word order this week.",
      abstained: false,
      citations: [
        {
          id: "gram-art-01",
          score: 0.54,
          excerpt:
            "Rule: Choose 'a' or 'an' based on the opening sound of the following word, not the spelling. Use 'an' before a vowel sound and 'a' before a consonant sound. Error: The editor requested an uniform format",
        },
        {
          id: "gram-wo-01",
          score: 0.5,
          excerpt:
            "Rule: Keep normal subject-verb order in indirect questions. Error: The study examines why d",
        },
      ],
      tool_results: [
        { tool_name: "get_learner_weaknesses", result: { count: 3 } },
        { tool_name: "create_sm2_flashcard", error: "Deck not found" },
      ],
      pending_action: null,
      memory_facts_count: 1,
    });

    await act(async () => {
      root.render(<AssistantPage />);
      await tick(25);
    });

    // Mode tabs have no line-clamp truncation
    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
    expect(tabs).toHaveLength(4);
    for (const tab of tabs) {
      expect(tab.innerHTML).not.toContain("line-clamp");
    }

    // 4 clickable starter prompt chips in empty state
    const starterBtn = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Review my recent weaknesses"
    )!;
    expect(starterBtn).toBeTruthy();
    expect(container.textContent).toContain("Give me a Band 7+ Task 2 outline");
    expect(container.textContent).toContain("Practice Part 2 cue card");
    expect(container.textContent).toContain("Drill /θ/ vs /s/ sounds");

    // Clicking starter chip sends prompt
    await act(async () => {
      starterBtn.click();
      await tick(40);
    });

    // Study references rendered in collapsed <details> without raw IDs, percentages, or mid-word chops
    const details = container.querySelector("details");
    expect(details).toBeTruthy();
    expect(details?.open).toBe(false);
    expect(details?.querySelector("summary")?.textContent).toContain(
      "Study references (2)"
    );
    expect(details?.textContent).toContain("Grammar");
    expect(details?.textContent).not.toContain("[gram-art-01]");
    expect(details?.textContent).not.toContain("(54%)");
    expect(details?.textContent).not.toContain("why d");

    // Humanized succeeded tool badge + intact amber failed tool notice
    expect(container.textContent).toContain("Reviewed your weak areas");
    expect(container.textContent).not.toContain("get_learner_weaknesses");
    expect(container.textContent).toContain("Action could not be completed");
    expect(container.textContent).toContain("Deck not found");
  });
});
