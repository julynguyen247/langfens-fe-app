// @vitest-environment happy-dom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RagFeedbackCard } from "@/components/rag/RagFeedbackCard";
import {
  clearAllRoleplayOutboxes,
  enqueueRoleplayOutbox,
  listRoleplayOutbox,
  removeRoleplayOutboxSession,
  ROLEPLAY_OUTBOX_TTL_MS,
} from "@/utils/roleplayOutbox";
import { wipeAllClientAuthAndStorage } from "@/services/auth";
import type { RoleplaySessionSync } from "@/services/roleplay";

function makeSnapshot(overrides: Partial<RoleplaySessionSync> = {}): RoleplaySessionSync {
  return {
    externalSessionId: "sess-1",
    expectedUserId: "user-A",
    scenarioSlug: "hotel-check-in",
    scenarioTitle: "Hotel Check-In",
    turns: [
      { turnIndex: 1, speaker: "agent", text: "Hello!", createdAt: "2026-12-24T10:00:00Z" },
      { turnIndex: 2, speaker: "user", text: "I have a reservation.", createdAt: "2026-12-24T10:00:10Z" },
    ],
    ...overrides,
  };
}

describe("D07: Privacy-safe per-user Roleplay localStorage outbox", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("isolates snapshots strictly per userId and refuses snapshots without expectedUserId", () => {
    expect(enqueueRoleplayOutbox(makeSnapshot({ expectedUserId: undefined }))).toBe(false);
    expect(enqueueRoleplayOutbox(makeSnapshot({ expectedUserId: "user-A", externalSessionId: "sA" }))).toBe(true);
    expect(enqueueRoleplayOutbox(makeSnapshot({ expectedUserId: "user-B", externalSessionId: "sB" }))).toBe(true);

    expect(listRoleplayOutbox("user-A").map((s) => s.externalSessionId)).toEqual(["sA"]);
    expect(listRoleplayOutbox("user-B").map((s) => s.externalSessionId)).toEqual(["sB"]);
  });

  it("prunes expired snapshots after 24h TTL and avoids turn-count regression", () => {
    const t0 = 1_700_000_000_000;
    const larger = makeSnapshot({
      turns: [
        { turnIndex: 1, speaker: "agent", text: "Hi", createdAt: "2026-12-24T10:00:00Z" },
        { turnIndex: 2, speaker: "user", text: "Turn 2", createdAt: "2026-12-24T10:00:10Z" },
        { turnIndex: 3, speaker: "agent", text: "Turn 3", createdAt: "2026-12-24T10:00:15Z" },
      ],
    });
    expect(enqueueRoleplayOutbox(larger, t0)).toBe(true);
    expect(enqueueRoleplayOutbox(makeSnapshot(), t0 + 1000)).toBe(false);
    expect(listRoleplayOutbox("user-A", t0 + 2000)[0].turns).toHaveLength(3);

    expect(listRoleplayOutbox("user-A", t0 + ROLEPLAY_OUTBOX_TTL_MS + 1)).toEqual([]);
  });

  it("clears outbox entries on remove, clearAllRoleplayOutboxes, and wipeAllClientAuthAndStorage", () => {
    enqueueRoleplayOutbox(makeSnapshot({ expectedUserId: "user-A", externalSessionId: "s1" }));
    enqueueRoleplayOutbox(makeSnapshot({ expectedUserId: "user-A", externalSessionId: "s2" }));
    removeRoleplayOutboxSession("user-A", "s1");
    expect(listRoleplayOutbox("user-A").map((s) => s.externalSessionId)).toEqual(["s2"]);

    clearAllRoleplayOutboxes();
    expect(listRoleplayOutbox("user-A")).toEqual([]);

    enqueueRoleplayOutbox(makeSnapshot({ expectedUserId: "user-A", externalSessionId: "s3" }));
    wipeAllClientAuthAndStorage();
    expect(listRoleplayOutbox("user-A")).toEqual([]);
  });
});

describe("D01: RagFeedbackCard renders writing per-criterion citations and honest empty states", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it("shows cited source pills per criterion and supporting evidence list", () => {
    act(() => {
      root.render(
        <RagFeedbackCard
          envelope={{
            item_id: "sub-1",
            domain: "writing",
            overall_band: 7.0,
            criteria: [
              { name: "task_response", band: 7.0, comment: "Clear argument.", evidence_ids: ["ws-01"] },
              { name: "lexical_resource", band: 6.5, comment: "Adequate range.", evidence_ids: [] },
            ],
            evidence: [
              { id: "ws-01", text: "Model band 7 introduction example.", source: "writing_samples", relevance: 0.88 },
            ],
            suggestions: [{ text: "Add a counter-argument.", target: "writing" }],
            evidence_status: "grounded",
          }}
        />
      );
    });

    const text = container.textContent ?? "";
    expect(text).toContain("Writing Feedback");
    expect(text).toContain("Cited sources:");
    expect(text).toContain("#ws-01");
    expect(text).toContain("No knowledge-base source cited for this criterion.");
    expect(text).toContain("Model band 7 introduction example.");
  });

  it("renders honest notice when evidence_status is insufficient_evidence", () => {
    act(() => {
      root.render(
        <RagFeedbackCard
          envelope={{
            item_id: "sub-2",
            domain: "writing",
            overall_band: 6.0,
            criteria: [{ name: "task_response", band: 6.0, comment: "Addresses prompt.", evidence_ids: [] }],
            evidence: [],
            suggestions: [],
            evidence_status: "insufficient_evidence",
          }}
        />
      );
    });

    expect(container.textContent ?? "").toContain("Insufficient knowledge-base evidence");
  });
});
