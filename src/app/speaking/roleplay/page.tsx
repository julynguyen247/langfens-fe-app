"use client";

import { isAxiosError } from "axios";
import {
  getRoleplayScenarios,
  startRoleplaySession,
  sendRoleplayTurn,
  sendRoleplayTurnWithSpeech,
  sendRoleplayTurnAudio,
  syncRoleplaySession,
  completeRoleplaySession,
  type RoleplayMode,
  type RoleplayScenario,
  type RoleplayStartResponse,
  type RoleplayTurnMessage,
  type RoleplayTurnResponse,
  type RoleplayTurnWithSpeechResponse,
  type RoleplaySessionSync,
  type RoleplayReport as Report,
  type SavedRoleplayTurn,
} from "@/services/roleplay";
import { RoleplayReport } from "@/components/roleplay/RoleplayReport";
import { RoleplayHistory } from "@/components/roleplay/RoleplayHistory";
import { MicPreflightCheck } from "@/components/roleplay/MicPreflightCheck";
import { speakWord } from "@/lib/speech";
import { useUserStore } from "@/stores/userStore";
import {
  enqueueRoleplayOutbox,
  listRoleplayOutbox,
  removeRoleplayOutboxSession,
} from "@/utils/roleplayOutbox";
import Link from "next/link";
import { FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import AudioRecorderBar from "./AudioRecorderBar";

const difficultyClass: Record<RoleplayScenario["difficulty"], string> = {
  BEGINNER: "border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D]",
  INTERMEDIATE: "border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]",
  ADVANCED: "border-2 border-[#C4B5FD] bg-[#F5F3FF] text-[#7C3AED]",
};

const difficultyLabel: Record<string, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

const ieltsPartLabel: Record<string, string> = {
  PART_1: "Part 1",
  PART_2: "Part 2",
  PART_3: "Part 3",
  SITUATIONAL: "Situational",
};

const difficultyOrder: Record<string, number> = {
  BEGINNER: 0,
  INTERMEDIATE: 1,
  ADVANCED: 2,
};

type DifficultyFilter = "ALL" | RoleplayScenario["difficulty"];

const DIFFICULTY_FILTERS: { value: DifficultyFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "BEGINNER", label: "Beginner" },
  { value: "INTERMEDIATE", label: "Intermediate" },
  { value: "ADVANCED", label: "Advanced" },
];

const MODE_LABELS: { value: RoleplayMode; label: string; hint: string }[] = [
  {
    value: "roleplay",
    label: "Roleplay",
    hint: "Real-world dialogue with instant grammar, vocabulary, and fluency coaching.",
  },
  {
    value: "socratic",
    label: "Socratic Coach",
    hint: "Guided 3-tier hints and scaffolding to help you expand your answers.",
  },
  {
    value: "ielts_mock",
    label: "IELTS Mock",
    hint: "Structured examiner flow moving from Part 1 to Part 2 and Part 3.",
  },
];

function formatDifficulty(value: string): string {
  return (
    difficultyLabel[value.toUpperCase()] ??
    value
      .replace(/[_-]+/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function formatIeltsPart(value: string): string {
  return (
    ieltsPartLabel[value.toUpperCase()] ??
    value
      .replace(/[_-]+/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function unwrapData<T>(payload: unknown): T {
  const obj = payload as { data?: T };
  return (obj?.data ?? payload) as T;
}

function savedTurn(turn: RoleplayTurnMessage): SavedRoleplayTurn {
  return {
    turnIndex: turn.turn_index,
    speaker: turn.speaker,
    text: turn.text,
    createdAt: turn.timestamp,
  };
}

function describeAiError(err: unknown, fallback: string): { msg: string; degraded: boolean } {
  if (isAxiosError(err)) {
    const status = err.response?.status;
    const degraded = status === 503 || status === 502 || status === 504 || !err.response;
    const detail = (err.response?.data as { detail?: string })?.detail;
    if (degraded) {
      return {
        msg:
          detail ||
          "AI roleplay service is temporarily unavailable (503). No reply was fabricated — please retry.",
        degraded: true,
      };
    }
    if (typeof detail === "string" && detail.trim()) {
      return { msg: detail, degraded: false };
    }
  }
  return { msg: fallback, degraded: false };
}

function MicIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" x2="12" y1="19" y2="22" />
    </svg>
  );
}

function PronunciationIcon() {
  return (
    <svg className="h-4 w-4 text-[#64748B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function FluencyIcon() {
  return (
    <svg className="h-4 w-4 text-[#64748B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12h2l3-7 4 14 4-10 3 3h4" />
    </svg>
  );
}

function LexicalIcon() {
  return (
    <svg className="h-4 w-4 text-[#64748B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    </svg>
  );
}

function GrammarIcon() {
  return (
    <svg className="h-4 w-4 text-[#64748B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="21" x2="14" y1="4" y2="4" />
      <line x1="10" x2="3" y1="4" y2="4" />
      <line x1="21" x2="12" y1="12" y2="12" />
      <line x1="8" x2="3" y1="12" y2="12" />
      <line x1="21" x2="16" y1="20" y2="20" />
      <line x1="12" x2="3" y1="20" y2="20" />
      <line x1="14" x2="14" y1="2" y2="6" />
      <line x1="8" x2="8" y1="10" y2="14" />
      <line x1="16" x2="16" y1="18" y2="22" />
    </svg>
  );
}

function RelevanceIcon() {
  return (
    <svg className="h-4 w-4 text-[#64748B]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function ChatBubbleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="8" x2="21" y1="6" y2="6" />
      <line x1="8" x2="21" y1="12" y2="12" />
      <line x1="8" x2="21" y1="18" y2="18" />
      <line x1="3" x2="3.01" y1="6" y2="6" />
      <line x1="3" x2="3.01" y1="12" y2="12" />
      <line x1="3" x2="3.01" y1="18" y2="18" />
    </svg>
  );
}

export default function SpeakingRoleplayPage() {
  const [scenarios, setScenarios] = useState<RoleplayScenario[]>([]);
  const [loadingScenarios, setLoadingScenarios] = useState(true);
  const [scenarioError, setScenarioError] = useState("");
  const [scenarioReload, setScenarioReload] = useState(0);
  const [selectedScenario, setSelectedScenario] =
    useState<RoleplayScenario | null>(null);
  const [difficultyFilter, setDifficultyFilter] =
    useState<DifficultyFilter>("ALL");
  const [mode, setMode] = useState<RoleplayMode>("roleplay");
  const [fsmState, setFsmState] = useState<string | null>(null);

  const [session, setSession] = useState<RoleplaySessionSync | null>(null);
  const [draft, setDraft] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [aiDegraded, setAiDegraded] = useState(false);
  const [startingSession, setStartingSession] = useState(false);
  const [sendingTurn, setSendingTurn] = useState(false);
  const [latestFeedback, setLatestFeedback] =
    useState<RoleplayTurnWithSpeechResponse | null>(null);
  const [ragCitations, setRagCitations] = useState<
    Array<{ id?: string; score?: number; excerpt?: string }>
  >([]);
  const [finishing, setFinishing] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [storageWarning, setStorageWarning] = useState("");
  const [pastOpen, setPastOpen] = useState(false);
  const [micCheckOpen, setMicCheckOpen] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const activeId = useRef<string | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const turnLockRef = useRef(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const autoSpeakRef = useRef(false);

  const busy = startingSession || sendingTurn || finishing;
  const canSend = Boolean(session && !report && !busy);
  const turns =
    session?.turns.filter((turn) => turn.speaker === "user").length ?? 0;

  useEffect(() => {
    setTtsSupported(
      Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance)
    );
    return () => window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadScenarios = async () => {
      try {
        setLoadingScenarios(true);
        setScenarioError("");
        const res = await getRoleplayScenarios();
        const payload =
          (res.data?.scenarios ? res.data : res.data?.data) ?? {};
        const list: RoleplayScenario[] = Array.isArray(payload.scenarios) ? payload.scenarios : [];
        const sorted = [...list].sort(
          (a, b) =>
            (difficultyOrder[a.difficulty?.toUpperCase() ?? ""] ?? 99) -
            (difficultyOrder[b.difficulty?.toUpperCase() ?? ""] ?? 99)
        );
        if (!mounted) return;
        setScenarios(sorted);
        const requestedScenario =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("scenario")?.trim() ?? ""
            : "";
        const matched = requestedScenario
          ? sorted.find((s) => s.id === requestedScenario || s.slug === requestedScenario)
          : undefined;
        setSelectedScenario((prev) => prev ?? matched ?? sorted[0] ?? null);
      } catch (err) {
        if (!mounted) return;
        setScenarioError(describeAiError(err, "Could not load roleplay scenarios.").msg);
      } finally {
        if (mounted) setLoadingScenarios(false);
      }
    };

    void loadScenarios();
    return () => {
      mounted = false;
    };
  }, [scenarioReload]);

  const currentUserId = useUserStore((s) => s.user?.id);

  // D07: Flush any pending per-user roleplay snapshots saved locally during prior tab close / network loss.
  useEffect(() => {
    const uid = currentUserId?.trim();
    if (!uid) return;
    let cancelled = false;
    const flushPendingOutbox = async () => {
      const pendingItems = listRoleplayOutbox(uid);
      for (const item of pendingItems) {
        if (cancelled) return;
        try {
          await syncRoleplaySession(item);
          removeRoleplayOutboxSession(uid, item.externalSessionId);
          if (!cancelled) setHistoryRefresh((v) => v + 1);
        } catch {
          // Keep in outbox (bounded by 24h TTL) until network recovers.
          break;
        }
      }
    };
    void flushPendingOutbox();
    const onOnline = () => {
      void flushPendingOutbox();
    };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
  }, [currentUserId]);

  function sync(snapshot: RoleplaySessionSync) {
    // Persist snapshot to per-user, TTL-bounded outbox before network sync so tab closes/network drops never lose turns.
    if (snapshot.expectedUserId) {
      enqueueRoleplayOutbox(snapshot);
    }
    const pending = saveQueue.current.then(async () => {
      const result = await syncRoleplaySession(snapshot);
      if (snapshot.expectedUserId) {
        removeRoleplayOutboxSession(snapshot.expectedUserId, snapshot.externalSessionId);
      }
      return result;
    });
    saveQueue.current = pending.then(
      () => {
        if (activeId.current === snapshot.externalSessionId)
          setStorageWarning("");
        setHistoryRefresh((value) => value + 1);
      },
      () => {
        if (activeId.current === snapshot.externalSessionId) {
          setStorageWarning(
            "History could not be saved yet — queued locally for your account and will retry automatically when online or on your next turn."
          );
        }
      }
    );
    return pending;
  }

  function resetSession() {
    activeId.current = null;
    window.speechSynthesis?.cancel();
    setSession(null);
    setDraft("");
    setSessionError("");
    setAiDegraded(false);
    setStorageWarning("");
    setReport(null);
    setLatestFeedback(null);
    setRagCitations([]);
    setFsmState(null);
  }

  async function bootstrapSession(scenario: RoleplayScenario) {
    if (startingSession) return;
    resetSession();
    setStartingSession(true);
    try {
      const response = await startRoleplaySession(
        mode === "roleplay"
          ? { scenario_slug: scenario.slug }
          : { scenario_slug: scenario.slug, mode }
      );
      const body = unwrapData<RoleplayStartResponse>(response.data);
      const snapshot: RoleplaySessionSync = {
        externalSessionId: body.session_id,
        expectedUserId: body.user_id,
        scenarioSlug: scenario.slug,
        scenarioTitle: scenario.title,
        ...(mode !== "roleplay" ? { mode: body.mode ?? mode } : {}),
        turns: [savedTurn(body.agent_message)],
      };
      activeId.current = snapshot.externalSessionId;
      setSession(snapshot);
      setFsmState(body.fsm_state ?? null);
      void sync(snapshot);
      if (autoSpeakRef.current) speakWord(body.agent_message.text, "US");
    } catch (err) {
      const info = describeAiError(err, "Could not start roleplay session.");
      setSessionError(info.msg);
      setAiDegraded(info.degraded);
    } finally {
      setStartingSession(false);
    }
  }

  function receiveTurn(
    current: RoleplaySessionSync,
    body: RoleplayTurnWithSpeechResponse,
    extras?: { fsm_state?: string | null; summary?: string; rag_citations?: Array<{ id?: string; score?: number; excerpt?: string }> }
  ) {
    const { content, grammar, lexical, fluency } = body.feedback ?? {};
    const snapshot: RoleplaySessionSync = {
      ...current,
      summary: extras?.summary ?? current.summary,
      turns: [
        ...current.turns,
        {
          ...savedTurn(body.user_message),
          feedback: { content, grammar, lexical, fluency },
          contentScore: body.content_score,
          grammarScore: body.grammar_score,
          lexicalScore: body.lexical_score,
          fluencyScore: body.fluency_score,
          offTopic: body.off_topic,
          scoreProvenanceSig: body.score_provenance_sig ?? null,
        },
        savedTurn(body.agent_message),
      ],
    };
    setSession(snapshot);
    setLatestFeedback(body);
    if (extras?.fsm_state !== undefined) setFsmState(extras.fsm_state);
    if (extras?.rag_citations) setRagCitations(extras.rag_citations);
    void sync(snapshot);
    if (autoSpeakRef.current) speakWord(body.agent_message.text, "US");
  }

  async function finishSession() {
    if (!session || busy || report) return;
    setFinishing(true);
    setSessionError("");
    window.speechSynthesis?.cancel();
    try {
      const { id } = await sync(session);
      const completed = await completeRoleplaySession(id);
      setReport(completed.report);
      setHistoryRefresh((value) => value + 1);
    } catch {
      setSessionError(
        "Could not complete the session or load the report. Try again."
      );
    } finally {
      setFinishing(false);
    }
  }

  async function submitTextTurn(text: string, advanceStage = false) {
    if (!text || !session || !canSend || turnLockRef.current) return;
    turnLockRef.current = true;
    setDraft("");
    setSendingTurn(true);
    setSessionError("");
    setAiDegraded(false);

    try {
      if (mode === "roleplay" && !advanceStage) {
        const response = await sendRoleplayTurnWithSpeech({
          session_id: session.externalSessionId,
          text,
        });
        receiveTurn(
          session,
          unwrapData<RoleplayTurnWithSpeechResponse>(response.data)
        );
      } else {
        const response = await sendRoleplayTurn({
          session_id: session.externalSessionId,
          utterance: text,
          advance_stage: advanceStage,
        });
        const body = unwrapData<RoleplayTurnResponse>(response.data);
        const cp = (body.coaching_payload ?? {}) as Record<string, unknown>;
        const mapped: RoleplayTurnWithSpeechResponse = {
          session_id: body.session_id,
          scenario_slug: body.scenario_slug,
          user_message: body.user_message,
          agent_message: body.agent_message,
          turn_count: body.turn_count,
          feedback: body.feedback ?? {},
          pronunciation_mode: "none",
          content_score: typeof cp.content_score === "number" ? cp.content_score : null,
          grammar_score: typeof cp.grammar_score === "number" ? cp.grammar_score : null,
          fluency_score: typeof cp.fluency_score === "number" ? cp.fluency_score : null,
          lexical_score: typeof cp.lexical_score === "number" ? cp.lexical_score : null,
          off_topic: typeof cp.off_topic === "boolean" ? cp.off_topic : undefined,
        };
        receiveTurn(session, mapped, {
          fsm_state: body.fsm_state ?? null,
          summary: body.summary,
          rag_citations: body.rag_citations,
        });
      }
    } catch (err) {
      setDraft(text);
      const info = describeAiError(err, "Could not send this turn. Please try again.");
      setSessionError(info.msg);
      setAiDegraded(info.degraded);
    } finally {
      turnLockRef.current = false;
      setSendingTurn(false);
    }
  }

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    await submitTextTurn(text, false);
  };

  // Single unified Groq-backed /api-ai/v1/speaking/roleplay/turn-audio pipeline
  // (No dual upload to Whisper.net + faster-whisper!)
  const handleSendAudio = async (audioFile: File) => {
    if (!session || !canSend || turnLockRef.current) return;
    turnLockRef.current = true;
    setSendingTurn(true);
    setSessionError("");
    setAiDegraded(false);

    try {
      const response = await sendRoleplayTurnAudio({
        sessionId: session.externalSessionId,
        audio: audioFile,
      });
      receiveTurn(
        session,
        unwrapData<RoleplayTurnWithSpeechResponse>(response.data)
      );
    } catch (exc) {
      const info = describeAiError(
        exc,
        "Could not submit your voice recording. Please try again."
      );
      setSessionError(info.msg);
      setAiDegraded(info.degraded);
      throw exc;
    } finally {
      turnLockRef.current = false;
      setSendingTurn(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/speaking"
              className="text-xs font-extrabold text-[#2563EB] hover:underline"
            >
              Speaking Hub
            </Link>
            <span className="text-xs text-[#94A3B8]">/</span>
            <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-speaking-border)] bg-[var(--skill-speaking-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-speaking)] shadow-[0_2px_0_#DDD6FE]">
              Roleplay Studio
            </span>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Speaking Roleplay
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm font-medium text-[#64748B]">
            Practice by voice or text with instant AI coaching.
            Transcripts and coaching notes are saved to your history.
          </p>
        </div>

        {/* Clean side-by-side action row */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMicCheckOpen((v) => !v)}
            className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-sm"
          >
            {micCheckOpen ? "Hide Mic Check" : "Mic Check"}
          </button>
          <button
            type="button"
            aria-expanded={pastOpen}
            onClick={() => setPastOpen(!pastOpen)}
            className="duo-btn-secondary inline-flex h-10 items-center justify-center px-4 text-sm"
          >
            {pastOpen ? "Hide Past Sessions" : "Past Sessions"}
          </button>
          <Link
            href="/speaking/read-aloud"
            className="inline-flex h-10 items-center justify-center rounded-[14px] border-2 border-[#C4B5FD] bg-[#F5F3FF] px-4 text-sm font-bold text-[#7C3AED] shadow-[0_4px_0_#DDD6FE] transition-all hover:border-[#A855F7] hover:bg-[#EDE9FE] active:translate-y-[2px] active:shadow-[0_2px_0_#DDD6FE]"
          >
            Read-Aloud Analysis
          </Link>
        </div>
      </div>

      {micCheckOpen && (
        <div className="mt-5">
          <MicPreflightCheck
            selectedDeviceId={selectedDeviceId}
            onDeviceChange={setSelectedDeviceId}
          />
        </div>
      )}

      {pastOpen && (
        <div className="mt-5">
          <RoleplayHistory
            title="Past Sessions"
            allowDelete
            activeSessionId={report ? undefined : session?.externalSessionId}
            refresh={historyRefresh}
          />
        </div>
      )}

      <section className="mt-6 grid gap-5 lg:grid-cols-[0.8fr_1.6fr_1.1fr]">
        {/* Column 1: Scenarios Selector & Mode */}
        <aside className="duo-card flex min-w-0 flex-col overflow-hidden lg:min-h-[560px]">
          <div className="flex items-center justify-between border-b-2 border-[#E2E8F0] px-5 py-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">Scenarios</h2>
            <span className="text-xs font-bold uppercase tracking-wide text-[#64748B] tabular-nums">
              {difficultyFilter === "ALL"
                ? `${scenarios.length} total`
                : `${scenarios.filter((s) => s.difficulty === difficultyFilter).length} of ${scenarios.length}`}
            </span>
          </div>

          {/* Mode selector */}
          <div className="border-b-2 border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
              Coaching Mode
            </p>
            <div className="flex flex-wrap gap-1.5">
              {MODE_LABELS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  disabled={Boolean(session && !report)}
                  onClick={() => setMode(m.value)}
                  title={m.hint}
                  className={`inline-flex min-h-9 items-center justify-center rounded-[10px] border-2 px-3 py-1.5 text-xs font-bold leading-tight whitespace-nowrap transition-colors disabled:opacity-60 ${
                    mode === m.value
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F1F5F9]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-xs font-medium leading-snug text-[#475569]">
              {MODE_LABELS.find((m) => m.value === mode)?.hint}
            </p>
          </div>

          {scenarios.length > 0 && (
            <div
              role="tablist"
              aria-label="Filter scenarios by difficulty"
              className="flex flex-wrap gap-1.5 border-b-2 border-[#E2E8F0] bg-white px-4 py-2.5"
            >
              {DIFFICULTY_FILTERS.map((chip) => {
                const selected = difficultyFilter === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setDifficultyFilter(chip.value)}
                    className={`inline-flex min-h-8 min-w-9 items-center justify-center rounded-full border px-3 py-1.5 text-xs font-bold leading-none transition-colors ${
                      selected
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569] hover:border-[#93C5FD] hover:text-[#1D4ED8]"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-1 flex-col p-4">
            {loadingScenarios && (
              <div className="flex flex-1 items-center justify-center py-12">
                <p className="text-sm font-medium text-[#64748B]">Loading scenarios...</p>
              </div>
            )}

            {scenarioError && (
              <div className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3 py-2.5 text-sm font-semibold text-[#B91C1C] space-y-2">
                <p>{scenarioError}</p>
                <button
                  type="button"
                  onClick={() => setScenarioReload((r) => r + 1)}
                  className="rounded-lg border border-current bg-white px-2.5 py-1 text-xs font-bold"
                >
                  Retry
                </button>
              </div>
            )}

            {!loadingScenarios && !scenarioError && scenarios.length === 0 && (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <ListIcon />
                </div>
                <p className="text-sm font-bold text-[#0F172A]">
                  No scenarios available yet
                </p>
                <p className="mt-1 max-w-[200px] text-xs font-medium text-[#64748B]">
                  Check back shortly or try Read-Aloud Analysis.
                </p>
              </div>
            )}

            {scenarios.length > 0 && (() => {
              const filteredScenarios =
                difficultyFilter === "ALL"
                  ? scenarios
                  : scenarios.filter((s) => s.difficulty === difficultyFilter);

              if (filteredScenarios.length === 0) {
                return (
                  <div className="flex flex-1 flex-col items-center justify-center py-10 text-center space-y-2">
                    <p className="text-xs font-semibold text-[#64748B]">
                      No {formatDifficulty(difficultyFilter).toLowerCase()} scenarios found.
                    </p>
                    <button
                      type="button"
                      onClick={() => setDifficultyFilter("ALL")}
                      className="inline-flex min-h-8 items-center justify-center rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                    >
                      Show all
                    </button>
                  </div>
                );
              }

              return (
                <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1 pb-1">
                  {filteredScenarios.map((scenario) => {
                    const active = scenario.slug === selectedScenario?.slug;
                    return (
                      <button
                        type="button"
                        key={scenario.id}
                        disabled={busy}
                        aria-pressed={active}
                        onClick={() => {
                          if (active) return;
                          resetSession();
                          setSelectedScenario(scenario);
                        }}
                        className={`w-full px-4 py-3 text-left ${
                          active ? "duo-choice-active" : "duo-choice"
                        } disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#0F172A]">
                            {scenario.title}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${difficultyClass[scenario.difficulty]}`}
                          >
                            {formatDifficulty(scenario.difficulty)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-[#64748B]">
                          {formatIeltsPart(scenario.ielts_part)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </aside>

        {/* Column 2: Chat log */}
        <article className="duo-card flex min-h-[560px] min-w-0 flex-col overflow-hidden">
          <div className="border-b-2 border-[#E2E8F0] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Roleplay Chat
              </h2>
              {fsmState && (
                <span className="rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2.5 py-0.5 text-xs font-extrabold text-[#6D28D9]">
                  Stage: {fsmState}
                </span>
              )}
            </div>
            {selectedScenario && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-[#0F172A]">
                  {selectedScenario.title}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${difficultyClass[selectedScenario.difficulty]}`}
                >
                  {formatDifficulty(selectedScenario.difficulty)}
                </span>
                <span className="rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-bold text-[#475569]">
                  {formatIeltsPart(selectedScenario.ielts_part)}
                </span>
              </div>
            )}
            <p className="mt-1 text-sm font-medium text-[#64748B]">
              {selectedScenario?.context ?? "Select a scenario to begin."}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-[#64748B] tabular-nums">
                Turn {turns} / {selectedScenario?.turn_count_target ?? 0}
              </span>
              <div className="flex items-center gap-2">
                {session && !report && session.mode === "ielts_mock" && fsmState !== "DEBRIEF" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void submitTextTurn("Please advance to the next stage.", true)}
                    className="rounded-full border border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                  >
                    Next IELTS Stage
                  </button>
                )}
                {latestFeedback?.pronunciation_mode && (
                  <span
                    className={`rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${
                      latestFeedback.pronunciation_mode === "acoustic"
                        ? "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                    }`}
                  >
                    {latestFeedback.pronunciation_mode === "acoustic"
                      ? "Global audio estimate"
                      : "Pronunciation not assessed"}
                  </span>
                )}
              </div>
            </div>
            <label
              className={`group mt-3 inline-flex items-center gap-2.5 select-none text-sm font-medium ${
                ttsSupported
                  ? "cursor-pointer text-[#334155]"
                  : "cursor-not-allowed text-[#64748B]"
              }`}
            >
              <input
                type="checkbox"
                checked={autoSpeak}
                disabled={!ttsSupported}
                className="peer sr-only"
                onChange={(event) => {
                  const enabled = event.target.checked;
                  autoSpeakRef.current = enabled;
                  setAutoSpeak(enabled);
                  if (!enabled) window.speechSynthesis?.cancel();
                }}
              />
              <span
                aria-hidden="true"
                className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#2563EB]/30 ${
                  !ttsSupported
                    ? "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]"
                    : autoSpeak
                    ? "border-[#1D4ED8] bg-[#2563EB] text-white"
                    : "border-[#CBD5E1] bg-white group-hover:border-[#38BDF8]"
                }`}
              >
                {autoSpeak && (
                  <svg aria-hidden="true" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                  </svg>
                )}
              </span>
              <span>Auto-speak AI replies</span>
            </label>
            {!ttsSupported && (
              <p className="mt-1 text-xs text-[#64748B]">
                Text-to-speech is unavailable in this browser. You can still
                read every reply.
              </p>
            )}
            {!session && selectedScenario && (
              <div className="mt-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void bootstrapSession(selectedScenario)}
                  className="duo-btn-primary h-10 px-5 text-[13.5px] disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
                >
                  {startingSession ? "Starting session…" : "Start session"}
                </button>
              </div>
            )}
            {storageWarning && (
              <p role="status" className="mt-2 text-xs font-semibold text-[#B45309]">
                {storageWarning}
              </p>
            )}
            {sessionError && (
              <div
                role="alert"
                className={`mt-2 rounded-[10px] border p-2.5 text-xs font-semibold ${
                  aiDegraded
                    ? "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
                    : "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
                }`}
              >
                {sessionError}
              </div>
            )}
          </div>

          <div className="flex flex-1 flex-col space-y-3 overflow-y-auto px-5 py-4 max-h-[450px]">
            {!session && !sendingTurn ? (
              <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] border-2 border-[#C4B5FD] bg-[#F5F3FF] text-[#7C3AED] shadow-[0_2px_0_#DDD6FE]">
                  <ChatBubbleIcon />
                </div>
                <p className="text-sm font-bold text-[#0F172A]">
                  Ready to start speaking
                </p>
                <p className="mt-1 max-w-xs text-xs font-medium text-[#64748B]">
                  Choose a scenario from the Scenarios list and click Start
                  session to begin your roleplay conversation.
                </p>
              </div>
            ) : (
              <>
                {session?.turns.map((turn) => (
                  <MessageBubble
                    key={turn.turnIndex}
                    speaker={turn.speaker}
                    text={turn.text}
                    canSpeak={ttsSupported}
                  />
                ))}
                {sendingTurn && (
                  <div className="max-w-[80%] rounded-[16px] rounded-bl-sm border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-sm text-[#64748B] shadow-[0_2px_0_#E2E8F0]">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 animate-bounce rounded-full bg-[#64748B]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-[#64748B] [animation-delay:120ms]" />
                      <span className="h-2 w-2 animate-bounce rounded-full bg-[#64748B] [animation-delay:220ms]" />
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="space-y-3 border-t-2 border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <p className="text-xs font-medium text-[#64748B]">
              Speak naturally or type your response. For sound-by-sound
              pronunciation diagnostics, open{" "}
              <Link
                href="/speaking/read-aloud"
                className="font-bold text-[#2563EB] underline"
              >
                Read-Aloud Analysis
              </Link>
              .
            </p>
            {!session && !report && (
              <p className="rounded-[12px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-2 text-xs font-bold text-[#1D4ED8]">
                Click Start session above to unlock voice recording and text
                replies.
              </p>
            )}
            <AudioRecorderBar
              key={session?.externalSessionId ?? "no-session"}
              disabled={!canSend}
              disabledStatusText={
                !session
                  ? "Start session first"
                  : report
                  ? "Session ended"
                  : undefined
              }
              deviceId={selectedDeviceId || undefined}
              onTranscript={(transcript) => setDraft(transcript)}
              onSendAudio={handleSendAudio}
            />
            <form onSubmit={handleSend} className="flex gap-2">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Type your reply..."
                className="duo-input h-10 flex-1 px-3.5 text-sm font-normal text-[#0F172A] placeholder:text-[#64748B] disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
                disabled={!canSend}
              />
              <button
                type="submit"
                disabled={!canSend || !draft.trim()}
                className="duo-btn-primary h-10 px-4 text-sm disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
              >
                {sendingTurn ? "Sending..." : "Send"}
              </button>
            </form>
            {session && !report && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void finishSession()}
                className="duo-btn-secondary h-10 px-4 text-[13.5px] disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
              >
                {finishing ? "Preparing report…" : "End Session & View Report"}
              </button>
            )}
            {report && (
              <div className="duo-card-sm space-y-4 p-4">
                <RoleplayReport report={report} />
                <button
                  type="button"
                  disabled={!selectedScenario || busy}
                  onClick={() =>
                    selectedScenario && void bootstrapSession(selectedScenario)
                  }
                  className="text-sm font-bold text-[#2563EB] underline hover:text-[#1D4ED8] disabled:cursor-not-allowed disabled:text-[#475569]"
                >
                  Start a new session
                </button>
              </div>
            )}
          </div>
        </article>

        {/* Column 3: Speaking Performance & Feedback */}
        <aside className="duo-card flex min-w-0 flex-col overflow-hidden lg:min-h-[560px]">
          <div className="border-b-2 border-[#E2E8F0] px-5 py-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Speaking Coaching Estimate
            </h2>
          </div>

          <div className="flex flex-1 flex-col p-5">
            {!latestFeedback ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] border-2 border-[#C4B5FD] bg-[#F5F3FF] text-[#7C3AED] shadow-[0_2px_0_#DDD6FE]">
                  <MicIcon className="h-5 w-5" />
                </div>
                <p className="max-w-[220px] text-xs font-semibold leading-relaxed text-[#64748B]">
                  Send a message or audio recording to get detailed feedback and
                  score breakdown.
                </p>
                <p className="mt-2 max-w-[240px] text-[11px] font-medium leading-relaxed text-[#64748B]">
                  Voice replies unlock pronunciation scoring, while text replies
                  coach grammar, vocabulary, fluency, and relevance.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col items-center rounded-[16px] border-2 border-[#C4B5FD] bg-[#F5F3FF] py-5 shadow-[0_3px_0_#DDD6FE]">
                  <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#6D28D9] bg-gradient-to-tr from-[#7C3AED] to-[#A855F7] text-white shadow-[0_4px_0_#6D28D9]">
                    <div className="text-center">
                      <span className="text-2xl font-extrabold tracking-tight tabular-nums">
                        {latestFeedback.overall_speaking_band?.toFixed(1) ?? "—"}
                      </span>
                      <p className="-mt-0.5 text-[10px] font-extrabold uppercase tracking-wider opacity-90">
                        Est. Band
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-xs font-bold text-[#7C3AED]">
                    Estimated Overall Speaking Score
                  </p>
                </div>

                <div className="space-y-3.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                    IELTS Speaking Criteria
                  </h3>

                  <ScoreProgress
                    label="Pronunciation"
                    score={latestFeedback.pronunciation_score}
                    icon={<PronunciationIcon />}
                  />
                  <ScoreProgress
                    label="Fluency & Coherence"
                    score={latestFeedback.fluency_score}
                    icon={<FluencyIcon />}
                  />
                  <ScoreProgress
                    label="Lexical Resource"
                    score={latestFeedback.lexical_score}
                    icon={<LexicalIcon />}
                  />
                  <ScoreProgress
                    label="Grammatical Range & Accuracy"
                    score={latestFeedback.grammar_score}
                    icon={<GrammarIcon />}
                  />

                  <div className="space-y-3 border-t-2 border-[#F1F5F9] pt-3.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                      Conversation Metric
                    </h3>
                    <ScoreProgress
                      label="Content Relevance"
                      score={latestFeedback.content_score}
                      icon={<RelevanceIcon />}
                    />
                  </div>
                </div>

                {latestFeedback.feedback && (
                  <div className="space-y-3 border-t-2 border-[#E2E8F0] pt-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                      Evaluator Insights
                    </h3>

                    {latestFeedback.feedback.pronunciation && (
                      <FeedbackTipSection
                        title="Pronunciation Tip"
                        text={latestFeedback.feedback.pronunciation}
                        colorClass="text-[#7C3AED] bg-[#F5F3FF] border-[#C4B5FD]"
                      />
                    )}

                    {latestFeedback.feedback.grammar && (
                      <FeedbackTipSection
                        title="Grammar Check"
                        text={latestFeedback.feedback.grammar}
                        colorClass="text-[#1D4ED8] bg-[#EFF6FF] border-[#93C5FD]"
                      />
                    )}

                    {latestFeedback.feedback.lexical && (
                      <FeedbackTipSection
                        title="Lexical Tip"
                        text={latestFeedback.feedback.lexical}
                        colorClass="text-[#0F766E] bg-[#F0FDFA] border-[#5EEAD4]"
                      />
                    )}

                    {latestFeedback.feedback.fluency && (
                      <FeedbackTipSection
                        title="Fluency Tip"
                        text={latestFeedback.feedback.fluency}
                        colorClass="text-[#B45309] bg-[#FFFBEB] border-[#FCD34D]"
                      />
                    )}

                    {latestFeedback.feedback.content && (
                      <FeedbackTipSection
                        title="Content Relevance"
                        text={latestFeedback.feedback.content}
                        colorClass="text-[#334155] bg-[#F8FAFC] border-[#CBD5E1]"
                      />
                    )}
                  </div>
                )}

                {ragCitations.length > 0 && (
                  <div className="space-y-2 border-t-2 border-[#E2E8F0] pt-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                      Study References
                    </h3>
                    {ragCitations.map((c, idx) => (
                      <p
                        key={`${c.id ?? idx}`}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2 text-xs text-[#475569]"
                      >
                        [{c.id}] {c.excerpt}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}

function MessageBubble({
  speaker,
  text,
  canSpeak,
}: {
  speaker: SavedRoleplayTurn["speaker"];
  text: string;
  canSpeak: boolean;
}) {
  const user = speaker === "user";
  return (
    <div className={`flex ${user ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-[16px] border-2 px-4 py-3 text-sm leading-6 ${
          user
            ? "rounded-br-sm border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8]"
            : "rounded-bl-sm border-[#E2E8F0] bg-[#F8FAFC] text-[#1E293B] shadow-[0_3px_0_#E2E8F0]"
        }`}
      >
        {text}
        {!user && canSpeak && (
          <button
            type="button"
            className="duo-chip mt-2 block h-7 px-2.5 text-xs font-bold text-[#1D4ED8]"
            onClick={() => speakWord(text, "US")}
          >
            Listen to reply
          </button>
        )}
      </div>
    </div>
  );
}

function ScoreProgress({
  label,
  score,
  icon,
}: {
  label: string;
  score?: number | null;
  icon: ReactNode;
}) {
  const assessed = typeof score === "number" && Number.isFinite(score);
  const percentage = assessed ? Math.max(0, Math.min(100, score * 100)) : 0;

  const getBarColor = (s?: number) => {
    if (!s) return "bg-[#CBD5E1]";
    if (s >= 0.75) return "bg-[#58CC02]";
    if (s >= 0.55) return "bg-[#2563EB]";
    return "bg-[#FF9600]";
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
        <span className="flex items-center gap-1.5">
          {icon}
          <span>{label}</span>
        </span>
        <span className="tabular-nums text-[#0F172A]">
          {assessed ? `${Math.round(percentage)}%` : "Not assessed"}
        </span>
      </div>
      <div className="duo-progress-track h-2.5">
        <div
          className={`duo-progress-shine h-full rounded-full transition-all duration-500 ${getBarColor(
            score ?? undefined
          )}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function FeedbackTipSection({
  title,
  text,
  colorClass,
}: {
  title: string;
  text: string;
  colorClass: string;
}) {
  return (
    <div
      className={`rounded-[14px] border-2 p-3 text-xs leading-relaxed shadow-[0_2px_0_rgba(15,23,42,0.06)] ${colorClass}`}
    >
      <span className="mb-0.5 block font-extrabold">{title}</span>
      {text}
    </div>
  );
}
