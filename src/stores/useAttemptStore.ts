"use client";
import { create } from "zustand";

export type AttemptOption = {
  id: string;
  idx: number;
  contentMd: string;
};

export type FlowChartNode = {
  key: string;
  label: string;
};

export type AttemptQuestion = {
  id: string;
  idx: number;
  type: string;
  skill: "READING" | "LISTENING" | "WRITING" | "SPEAKING";
  difficulty: number;
  promptMd: string;
  explanationMd?: string;
  options?: AttemptOption[];
  flowChartNodes?: FlowChartNode[];
};

export type AttemptQuestionGroup = {
  id: string;
  idx: number;
  startIdx: number;
  endIdx: number;
  instructionMd: string;
  questions: AttemptQuestion[];
};

export type AttemptSection = {
  id: string;
  idx: number;
  title: string;
  instructionsMd: string;
  passageMd: string;
  audioUrl?: string;
  transcriptMd?: string;
  questionGroups: AttemptQuestionGroup[];
};

export type AttemptStartData = {
  attemptId: string;
  paper: {
    id: string;
    slug: string;
    title: string;
    descriptionMd: string;
    category: string;
    level: string;
    durationMin: number;
    imageUrl?: string;
    sections: AttemptSection[];
  };
  startedAt: string;
  durationSec: number;
  timeLeft: number;
};

type State = {
  byId: Record<string, AttemptStartData>;
  hydrated: boolean;
  isSubmitting: boolean;
  hydrate: () => void;
  setAttempt: (data: AttemptStartData) => void;
  setIsSubmitting: (submitting: boolean) => void;
  getAttempt: (id: string) => AttemptStartData | undefined;
  clear: (id?: string) => void;
  submitHandlers: Record<string, (() => Promise<void>) | undefined>;
  setSubmitHandler: (
    id: string,
    handler: (() => Promise<void>) | undefined
  ) => void;
  answeredIdsByAttempt: Record<string, string[]>;
  setAnsweredIds: (id: string, ids: string[]) => void;
};

function loadAllFromSession(): Record<string, AttemptStartData> {
  if (typeof window === "undefined") return {};
  const out: Record<string, AttemptStartData> = {};

  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k || !k.startsWith("attempt:")) continue;

      const raw = sessionStorage.getItem(k);
      if (!raw) continue;

      try {
        const data = JSON.parse(raw) as AttemptStartData;
        if (data?.attemptId) out[data.attemptId] = data;
      } catch {}
    }
  } catch {}

  return out;
}

function readOneFromSession(id: string): AttemptStartData | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(`attempt:${id}`);
    if (!raw) return undefined;
    const data = JSON.parse(raw) as AttemptStartData;
    if (!data?.attemptId) return undefined;
    return data;
  } catch {
    return undefined;
  }
}

export const useAttemptStore = create<State>((set, get) => ({
  // Start empty during SSR and first client render to avoid hydration mismatch.
  byId: {},
  hydrated: false,
  isSubmitting: false,
  submitHandlers: {},
  answeredIdsByAttempt: {},

  hydrate: () => {
    if (typeof window === "undefined" || get().hydrated) return;
    const fromSession = loadAllFromSession();
    set((s) => ({
      byId: { ...fromSession, ...s.byId },
      hydrated: true,
    }));
  },

  setIsSubmitting: (submitting) => set({ isSubmitting: submitting }),

  setAnsweredIds: (id, ids) =>
    set((s) => {
      if (!id) return s;
      const prev = s.answeredIdsByAttempt[id];
      if (
        prev &&
        prev.length === ids.length &&
        prev.every((v, i) => v === ids[i])
      ) {
        return s;
      }
      return {
        answeredIdsByAttempt: { ...s.answeredIdsByAttempt, [id]: ids },
      };
    }),

  setSubmitHandler: (id, handler) =>
    set((s) => {
      if (!id) return s;
      const next = { ...s.submitHandlers };
      if (handler) next[id] = handler;
      else delete next[id];
      return { submitHandlers: next };
    }),

  setAttempt: (data) =>
    set((s) => {
      const attemptId = data?.attemptId;
      if (!attemptId) return s;

      const next = { ...s.byId, [attemptId]: data };

      if (typeof window !== "undefined") {
        try {
          sessionStorage.setItem(`attempt:${attemptId}`, JSON.stringify(data));
        } catch {}
      }

      return { byId: next, hydrated: true };
    }),

  getAttempt: (id) => {
    const inMem = get().byId[id];
    if (inMem) return inMem;

    const fromSession = readOneFromSession(id);
    if (!fromSession) return undefined;

    set((s) => ({ byId: { ...s.byId, [fromSession.attemptId]: fromSession }, hydrated: true }));
    return fromSession;
  },

  clear: (id) =>
    set((s) => {
      if (!id) {
        if (typeof window !== "undefined") {
          try {
            const keys: string[] = [];
            for (let i = 0; i < sessionStorage.length; i++) {
              const k = sessionStorage.key(i);
              if (k && k.startsWith("attempt:")) keys.push(k);
            }
            for (const k of keys) sessionStorage.removeItem(k);
          } catch {}
        }
        return {
          byId: {},
          hydrated: false,
          isSubmitting: false,
          submitHandlers: {},
          answeredIdsByAttempt: {},
        };
      }

      const next = { ...s.byId };
      delete next[id];

      const nextHandlers = { ...s.submitHandlers };
      delete nextHandlers[id];

      const nextAnswered = { ...s.answeredIdsByAttempt };
      delete nextAnswered[id];

      if (typeof window !== "undefined") {
        try {
          sessionStorage.removeItem(`attempt:${id}`);
        } catch {}
      }

      return {
        byId: next,
        submitHandlers: nextHandlers,
        answeredIdsByAttempt: nextAnswered,
      };
    }),
}));
