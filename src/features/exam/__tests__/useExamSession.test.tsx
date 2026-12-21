import React from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const { detail, submitAttempt, saveNow, run, cancel } = vi.hoisted(() => ({ detail: vi.fn(), submitAttempt: vi.fn(), saveNow: vi.fn(), run: vi.fn(), cancel: vi.fn() }));
vi.mock("@/services/attempts", () => ({ getAttemptDetail: detail, submitAttempt }));
vi.mock("@/hooks/useDebouncedAutoSave", () => ({ useDebouncedAutoSave: () => ({ saveNow, run, cancel }) }));
import { useExamSession } from "../useExamSession";
import type { InternalDeliveryQuestion } from "../types";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let session: ReturnType<typeof useExamSession>;
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const questions = ["s1", "s2"].map((sectionId, i) => ({ id: `q${i + 1}`, sectionId, idx: i + 1, type: "SENTENCE_COMPLETION", promptMd: "[5]", options: [] } as unknown as InternalDeliveryQuestion));
function Harness() { session = useExamSession("attempt", questions); return <span>{session.ready ? "Ready" : session.error ?? "Loading"}</span>; }
async function mount() { container = document.createElement("div"); root = createRoot(container); await React.act(async () => root.render(<Harness />)); }
beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); detail.mockResolvedValue({ data: { data: { status: "STARTED", answers: [{ questionId: "q1", textAnswer: '{"5":"saved"}' }] } } }); saveNow.mockResolvedValue(undefined); submitAttempt.mockResolvedValue(undefined); });
afterEach(async () => { await React.act(async () => root?.unmount()); container?.remove(); });

describe("one exam answer session", () => {
  it("hydrates server answers plus the latest local draft before allowing submit", async () => {
    sessionStorage.setItem("attempt-answers:attempt", JSON.stringify({ q2: '{"5":"draft"}', unknown: "discard" }));
    await mount();
    expect(session.ready).toBe(true);
    expect(session.answers).toEqual({ q1: '{"5":"saved"}', q2: '{"5":"draft"}' });
    await React.act(async () => session.changeAnswers({ q2: '{"5":"latest"}' }));
    await session.submit();
    const [answers, resolveSection] = saveNow.mock.calls[0];
    expect(answers).toEqual({ q2: '{"5":"latest"}' });
    expect(resolveSection("q1")).toBe("s1");
    expect(resolveSection("q2")).toBe("s2");
    expect(sessionStorage.getItem("attempt-answers:attempt")).toBeNull();
    await session.submit();
    expect(submitAttempt).toHaveBeenCalledTimes(1);
  });
  it("retains draft and blocks submit after a failed final save, then permits retry", async () => {
    await mount();
    await React.act(async () => session.changeAnswers({ q1: '{"5":"new"}' }));
    saveNow.mockRejectedValueOnce(new Error("offline"));
    await expect(session.submit()).rejects.toThrow("offline");
    expect(submitAttempt).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("attempt-answers:attempt")).toContain("new");
    await session.submit();
    expect(submitAttempt).toHaveBeenCalledTimes(1);
  });
  it("does not write unchanged answers, and accumulates edits including an explicit clear", async () => {
    await mount();
    await React.act(async () => session.changeAnswers({ q1: '{"5":"saved"}' }));
    expect(run).not.toHaveBeenCalled();
    await React.act(async () => session.changeAnswers({ q2: '{"5":"new"}' }));
    expect(run.mock.calls.at(-1)?.[0]).toEqual({ q2: '{"5":"new"}' });
    await React.act(async () => session.changeAnswers({ q1: '', q2: '{"5":"new"}' }));
    expect(run.mock.calls.at(-1)?.[0]).toEqual({ q2: '{"5":"new"}', q1: '' });
    await session.submit();
    expect(saveNow.mock.calls[0][0]).toEqual({ q2: '{"5":"new"}', q1: '' });
  });
  it("does not let an older acknowledgement drop an ABA edit", async () => {
    await mount();
    for (const value of ['{"5":"first"}','{"5":"second"}','{"5":"first"}']) {
      await React.act(async () => session.changeAnswers({ q1: value }));
    }
    run.mock.calls[0][3]();
    run.mock.calls[1][3]();
    expect(JSON.parse(sessionStorage.getItem("attempt-answers:attempt")!)).toEqual({ q1: '{"5":"first"}' });
    run.mock.calls[2][3]();
    expect(sessionStorage.getItem("attempt-answers:attempt")).toBeNull();
    await session.submit();
    expect(saveNow).not.toHaveBeenCalled();
    expect(submitAttempt).toHaveBeenCalledWith("attempt");
  });
  it("keeps a pending edit across unmount and reschedules on reopen without the loaded snapshot", async () => {
    await mount();
    await React.act(async () => session.changeAnswers({ q1: '{"5":"saved"}', q2: '{"5":"unacked"}' }));
    const late = run.mock.calls[0][3];
    await React.act(async () => root.unmount());
    late();
    expect(JSON.parse(sessionStorage.getItem("attempt-answers:attempt")!)).toEqual({ q2: '{"5":"unacked"}' });
    run.mockClear();
    await mount();
    expect(session.answers).toEqual({ q1: '{"5":"saved"}', q2: '{"5":"unacked"}' });
    expect(run.mock.calls[0][0]).toEqual({ q2: '{"5":"unacked"}' });
    run.mock.calls[0][3]();
    expect(sessionStorage.getItem("attempt-answers:attempt")).toBeNull();
  });
  it("does not replay a restored draft that already matches the server", async () => {
    sessionStorage.setItem("attempt-answers:attempt", JSON.stringify({ q1: '{"5":"saved"}' }));
    await mount();
    expect(run).not.toHaveBeenCalled();
    await session.submit();
    expect(saveNow).not.toHaveBeenCalled();
    expect(submitAttempt).toHaveBeenCalledWith("attempt");
  });
  it("fails closed when restoring saved answers fails", async () => {
    detail.mockRejectedValue(new Error("offline"));
    await mount();
    expect(session.ready).toBe(false);
    expect(session.error).toBeTruthy();
    await expect(session.submit()).rejects.toThrow("Answers have not loaded yet");
    expect(submitAttempt).not.toHaveBeenCalled();
  });
  it("preserves exact error message when attempt is already submitted", async () => {
    detail.mockResolvedValueOnce({ data: { isSuccess: true, data: { status: "SUBMITTED", answers: [] } } });
    await mount();
    expect(session.ready).toBe(false);
    expect(session.error).toBe("This attempt has already been submitted. Open it from history.");
  });
  it.each([
    Object.assign(new Error("conflict"), { response: { status: 409, data: { message: "Attempt is already submitted" } } }),
    new Error("expired connection"),
  ])("retains the draft and blocks submit for a non-expiry final-save error: %s", async saveError => {
    await mount();
    await React.act(async () => session.changeAnswers({ q1: '{"5":"latest"}' }));
    saveNow.mockRejectedValueOnce(saveError);
    await expect(session.submit()).rejects.toBe(saveError);
    expect(submitAttempt).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("attempt-answers:attempt")).toContain("latest");
  });
  it("proceeds to submit when final save fails specifically with 409 Expired", async () => {
    await mount();
    const expiredError = Object.assign(new Error("Attempt is expired"), {
      response: { status: 409, data: { message: "Expired" } },
    });
    await React.act(async () => session.changeAnswers({ q1: '{"5":"latest"}' }));
    saveNow.mockRejectedValueOnce(expiredError);
    await session.submit();
    expect(submitAttempt).toHaveBeenCalledWith("attempt");
  });
});
