"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getAttemptDetail, submitAttempt } from "@/services/attempts";
import { useDebouncedAutoSave } from "@/hooks/useDebouncedAutoSave";
import { decodeAnswer, encodeAnswer, OPTION_ANSWER_TYPES } from "./contract";
import type { AnswerMap, InternalDeliveryQuestion, AttemptAnswerItem } from "./types";

const ALREADY_SUBMITTED_MSG =
  "This attempt has already been submitted. Open it from history.";

type Edit = { value: string; sequence: number };
type PendingEdits = Record<string, Edit>;

function editValues(pending: PendingEdits): AnswerMap {
  return Object.fromEntries(Object.entries(pending).map(([id, edit]) => [id, edit.value]));
}

function writeDraft(key: string, pending: PendingEdits) {
  try {
    if (!Object.keys(pending).length) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(editValues(pending)));
  } catch { /* Server autosave still works. */ }
}

function readDraft(key: string): AnswerMap {
  try { const draft = JSON.parse(sessionStorage.getItem(key) ?? "{}"); return Object.fromEntries(Object.entries(draft).filter((entry): entry is [string, string] => typeof entry[1] === "string")); }
  catch { return {}; }
}

/** One question-ID keyed answer state, shared by render, autosave and final submit. */
export function useExamSession(attemptId: string, questions: InternalDeliveryQuestion[], enabled = true) {
  const draftKey = `attempt-answers:${attemptId}`;
  const [answers, setAnswers] = useState<AnswerMap>({});
  const answersRef = useRef<AnswerMap>({});
  const pendingRef = useRef<PendingEdits>({});
  const sequence = useRef(0);
  const epoch = useRef(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const questionRef = useRef(questions);
  questionRef.current = questions;
  const submitting = useRef<Promise<void> | null>(null);
  const { run, saveNow, cancel } = useDebouncedAutoSave(undefined, attemptId);
  const sectionId = useCallback((id: string) => questionRef.current.find(q => q.id === id)?.sectionId, []);
  const textAnswer = useCallback((id: string, value: string) => OPTION_ANSWER_TYPES.has(questionRef.current.find(q => q.id === id)?.type ?? "") ? undefined : value, []);
  const markSaved = useCallback((sent: PendingEdits, forEpoch: number) => {
    if (epoch.current !== forEpoch) return;
    const pending = { ...pendingRef.current };
    for (const [id, edit] of Object.entries(sent)) {
      if (pending[id]?.sequence === edit.sequence) delete pending[id];
    }
    pendingRef.current = pending;
    writeDraft(draftKey, pending);
  }, [draftKey]);
  const scheduleSave = useCallback((pending: PendingEdits) => {
    if (!Object.keys(pending).length) return;
    const forEpoch = epoch.current;
    run(editValues(pending), sectionId, textAnswer, () => markSaved(pending, forEpoch));
  }, [run, sectionId, textAnswer, markSaved]);
  useEffect(() => {
    if (!enabled) return;
    ++epoch.current;
    pendingRef.current = {};
    let cancelled = false;
    setReady(false); setError(null);
    getAttemptDetail(attemptId).then(response => {
      if (cancelled) return;
      const data = response.data?.data;
      if (!data || response.data?.isSuccess === false) throw new Error("Unable to restore answers");
      if (["SUBMITTED", "GRADED"].includes(String(data.status).toUpperCase())) throw new Error(ALREADY_SUBMITTED_MSG);
      const saved: AnswerMap = {};
      for (const answer of (data.answers ?? []) as AttemptAnswerItem[]) {
        const q = questionRef.current.find(q => q.id === answer.questionId);
        if (q?.id) saved[q.id] = encodeAnswer(decodeAnswer(answer, q));
      }
      const valid = new Set(questionRef.current.map(q => q.id));
      const draft = Object.fromEntries(Object.entries(readDraft(draftKey)).filter(([id]) => valid.has(id)));
      const next = { ...saved, ...draft };
      // A restored local edit which already equals the server is not pending.
      const pending = Object.fromEntries(Object.entries(draft)
        .filter(([id, value]) => (saved[id] ?? "") !== value)
        .map(([id, value]) => [id, { value, sequence: ++sequence.current }]));
      pendingRef.current = pending;
      answersRef.current = next; setAnswers(next); setReady(true);
      scheduleSave(pending);
    }).catch((err: unknown) => {
      if (!cancelled) {
        const message =
          err instanceof Error && err.message === ALREADY_SUBMITTED_MSG
            ? ALREADY_SUBMITTED_MSG
            : "Could not restore your saved answers. Reload before continuing.";
        setError(message);
      }
    });
    return () => { cancelled = true; ++epoch.current; cancel(); };
  }, [attemptId, draftKey, enabled, cancel, scheduleSave]);

  const changeAnswers = useCallback((next: AnswerMap) => {
    if (!ready || submitting.current) return;
    // The panel may contain only the current passage; retain the other passages.
    const previous = answersRef.current;
    const edits = Object.entries(next).filter(([id, value]) => (previous[id] ?? "") !== value);
    if (!edits.length) return;
    const merged = { ...previous, ...next };
    const pending = { ...pendingRef.current };
    for (const [id, value] of edits) pending[id] = { value, sequence: ++sequence.current };
    pendingRef.current = pending;
    answersRef.current = merged; setAnswers(merged);
    writeDraft(draftKey, pending);
    scheduleSave(pending);
  }, [ready, draftKey, scheduleSave]);

  const submit = useCallback((): Promise<void> => {
    if (submitting.current) return submitting.current;
    if (!ready) return Promise.reject(new Error("Answers have not loaded yet"));
    cancel();
    const pending = pendingRef.current;
    const forEpoch = epoch.current;
    const task = (async () => {
      try {
        if (Object.keys(pending).length) {
          await saveNow(editValues(pending), sectionId, textAnswer);
          markSaved(pending, forEpoch);
        }
      } catch (err: unknown) {
        // If autosave fails specifically with 409 Expired, the attempt time has expired on server.
        // Backend /submit explicitly handles expired attempts, so proceed directly to submit.
        const response = err && typeof err === "object" && "response" in err
          ? (err as { response?: { status?: unknown; data?: { message?: unknown } } }).response
          : undefined;
        const isExpired = response?.status === 409 && response.data?.message === "Expired";
        if (!isExpired) throw err;
      }
      await submitAttempt(attemptId);
      if (epoch.current === forEpoch) writeDraft(draftKey, {});
    })();
    submitting.current = task;
    // Keep the successful promise: repeated clicks must not submit twice.
    void task.catch(() => { submitting.current = null; });
    return task;
  }, [ready, cancel, saveNow, sectionId, textAnswer, attemptId, draftKey, markSaved]);
  return { answers, changeAnswers, submit, ready: !enabled || ready, error };
}
