"use client";

import {
  getRoleplayScenarios,
  startRoleplaySession,
  sendRoleplayTurnWithSpeech,
  sendRoleplayTurnAudio,
  syncRoleplaySession,
  completeRoleplaySession,
  type RoleplayScenario,
  type RoleplayStartResponse,
  type RoleplayTurnMessage,
  type RoleplayTurnWithSpeechResponse,
  type RoleplaySessionSync,
  type RoleplayReport as Report,
  type SavedRoleplayTurn,
} from "@/services/roleplay";
import { RoleplayReport } from "@/components/roleplay/RoleplayReport";
import { RoleplayHistory } from "@/components/roleplay/RoleplayHistory";
import { speakWord } from "@/lib/speech";
import { startPronunciation } from "@/services/pronunciation";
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

function unwrapData<T>(payload: any): T {
  return (payload?.data ?? payload) as T;
}

function savedTurn(turn: RoleplayTurnMessage): SavedRoleplayTurn {
  return {
    turnIndex: turn.turn_index,
    speaker: turn.speaker,
    text: turn.text,
    createdAt: turn.timestamp,
  };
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
    <svg
      className="h-4 w-4 text-[#64748B]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function FluencyIcon() {
  return (
    <svg
      className="h-4 w-4 text-[#64748B]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12h2l3-7 4 14 4-10 3 3h4" />
    </svg>
  );
}

function LexicalIcon() {
  return (
    <svg
      className="h-4 w-4 text-[#64748B]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20" />
    </svg>
  );
}

function GrammarIcon() {
  return (
    <svg
      className="h-4 w-4 text-[#64748B]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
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
    <svg
      className="h-4 w-4 text-[#64748B]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function ChatBubbleIcon() {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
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
  const [selectedScenario, setSelectedScenario] =
    useState<RoleplayScenario | null>(null);

  const [session, setSession] = useState<RoleplaySessionSync | null>(null);
  const [draft, setDraft] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [startingSession, setStartingSession] = useState(false);
  const [sendingTurn, setSendingTurn] = useState(false);
  const [pronunciation, setPronunciation] = useState<{
    requestId: string;
    id?: string;
    error?: string;
  } | null>(null);
  const [latestFeedback, setLatestFeedback] =
    useState<RoleplayTurnWithSpeechResponse | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [storageWarning, setStorageWarning] = useState("");
  const [pastOpen, setPastOpen] = useState(false);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const activeId = useRef<string | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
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
        const res = await getRoleplayScenarios();
        const payload =
          (res.data?.scenarios ? res.data : res.data?.data) ?? {};
        const list = Array.isArray(payload.scenarios) ? payload.scenarios : [];
        if (!mounted) return;
        setScenarios(list);
        setSelectedScenario(list[0] ?? null);
      } catch {
        if (!mounted) return;
        setScenarioError("Could not load roleplay scenarios.");
      } finally {
        if (mounted) setLoadingScenarios(false);
      }
    };

    loadScenarios();
    return () => {
      mounted = false;
    };
  }, []);

  function sync(snapshot: RoleplaySessionSync) {
    // Re-send the transcript so the next successful save recovers any missed turns.
    const pending = saveQueue.current.then(() => syncRoleplaySession(snapshot));
    saveQueue.current = pending.then(
      () => {
        if (activeId.current === snapshot.externalSessionId)
          setStorageWarning("");
        setHistoryRefresh((value) => value + 1);
      },
      () => {
        if (activeId.current === snapshot.externalSessionId) {
          setStorageWarning(
            "History could not be saved yet. You can keep chatting; we’ll try again on the next turn or when you end the session."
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
    setStorageWarning("");
    setReport(null);
    setLatestFeedback(null);
    setPronunciation(null);
  }

  async function bootstrapSession(scenario: RoleplayScenario) {
    resetSession();
    setStartingSession(true);
    try {
      const response = await startRoleplaySession({
        scenario_slug: scenario.slug,
      });
      const body = unwrapData<RoleplayStartResponse>(response.data);
      const snapshot = {
        externalSessionId: body.session_id,
        expectedUserId: body.user_id,
        scenarioSlug: scenario.slug,
        scenarioTitle: scenario.title,
        turns: [savedTurn(body.agent_message)],
      };
      activeId.current = snapshot.externalSessionId;
      setSession(snapshot);
      void sync(snapshot);
      if (autoSpeakRef.current) speakWord(body.agent_message.text, "US");
    } catch {
      setSessionError("Could not start roleplay session.");
    } finally {
      setStartingSession(false);
    }
  }

  function receiveTurn(
    current: RoleplaySessionSync,
    body: RoleplayTurnWithSpeechResponse
  ) {
    const { content, grammar, lexical, fluency } = body.feedback ?? {};
    const snapshot = {
      ...current,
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
        },
        savedTurn(body.agent_message),
      ],
    };
    setSession(snapshot);
    setLatestFeedback(body);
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

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !session || !canSend) return;

    setDraft("");
    setSendingTurn(true);
    setSessionError("");

    try {
      const response = await sendRoleplayTurnWithSpeech({
        session_id: session.externalSessionId,
        text,
      });
      receiveTurn(
        session,
        unwrapData<RoleplayTurnWithSpeechResponse>(response.data)
      );
    } catch {
      setDraft(text);
      setSessionError("Could not send this turn. Please try again.");
    } finally {
      setSendingTurn(false);
    }
  };

  const handleSendAudio = async (audioFile: File) => {
    if (!session || !canSend) return;
    setSendingTurn(true);
    setSessionError("");

    const requestId = crypto.randomUUID();
    setPronunciation({ requestId });
    void startPronunciation(audioFile, "free_speech", "", requestId)
      .then((row) => {
        setPronunciation((previous) =>
          previous?.requestId === requestId ? { requestId, id: row.id } : previous
        );
      })
      .catch(() => {
        setPronunciation((previous) =>
          previous?.requestId === requestId
            ? {
                requestId,
                error:
                  "Whole-recording pronunciation analysis is unavailable. No sound-level diagnosis was produced.",
              }
            : previous
        );
      });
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
      console.error("Failed to send audio turn:", exc);
      setSessionError("Could not submit your voice recording. Please try again.");
    } finally {
      setSendingTurn(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-speaking-border)] bg-[var(--skill-speaking-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-speaking)] shadow-[0_2px_0_#DDD6FE]">
            Speaking Studio
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Speaking Roleplay
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm font-medium text-[#64748B]">
            Practice a conversation by voice or text. Transcripts and coaching
            notes are saved to your history. Feedback and scores are estimates,
            not IELTS results or phoneme-level diagnoses.
          </p>
        </div>

        {/* Clean side-by-side action row */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
        {/* Column 1: Scenarios Selector */}
        <aside className="duo-card flex min-w-0 flex-col overflow-hidden lg:min-h-[560px]">
          <div className="flex items-center justify-between border-b-2 border-[#E2E8F0] px-5 py-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">Scenarios</h2>
            <span className="text-xs font-bold uppercase tracking-wide text-[#64748B] tabular-nums">
              {scenarios.length} total
            </span>
          </div>

          <div className="flex flex-1 flex-col p-4">
            {loadingScenarios && (
              <div className="flex flex-1 items-center justify-center py-12">
                <p className="text-sm font-medium text-[#64748B]">Loading scenarios...</p>
              </div>
            )}

            {scenarioError && (
              <p className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3 py-2 text-sm font-semibold text-[#B91C1C]">
                {scenarioError}
              </p>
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

            {scenarios.length > 0 && (
              <div className="max-h-[500px] space-y-2.5 overflow-y-auto pr-1 pb-1">
                {scenarios.map((scenario) => {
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
            )}
          </div>
        </aside>

        {/* Column 2: Chat log */}
        <article className="duo-card flex min-h-[560px] min-w-0 flex-col overflow-hidden">
          <div className="border-b-2 border-[#E2E8F0] px-5 py-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Roleplay Chat
            </h2>
            <p className="mt-1 text-sm font-medium text-[#64748B]">
              {selectedScenario?.context ?? "Select a scenario to begin."}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-[#64748B] tabular-nums">
                Turn {turns} / {selectedScenario?.turn_count_target ?? 0}
              </span>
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
                  <svg
                    aria-hidden="true"
                    className="h-3 w-3"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.5}
                  >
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
              <p role="status" className="mt-2 text-xs font-semibold text-[#B91C1C]">
                {sessionError}
              </p>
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
                  Choose a scenario on the left and click Start session to begin
                  your roleplay conversation.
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
              Voice recordings also start a private whole-recording analysis,
              kept for 24 hours. You can delete the audio and result from its
              analysis page.
            </p>
            {pronunciation && (
              <div aria-live="polite" className="text-sm">
                {pronunciation.id ? (
                  <Link
                    className="font-bold text-[#2563EB] underline hover:text-[#1D4ED8]"
                    href={`/speaking/read-aloud?analysisId=${encodeURIComponent(pronunciation.id)}`}
                  >
                    View sound-level findings for your last recording
                  </Link>
                ) : pronunciation.error ? (
                  <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
                    {pronunciation.error}
                  </p>
                ) : (
                  <p role="status" className="text-xs font-medium text-[#64748B]">
                    Submitting your recording for pronunciation analysis…
                  </p>
                )}
              </div>
            )}
            <AudioRecorderBar
              key={session?.externalSessionId ?? "no-session"}
              disabled={!canSend}
              onTranscript={(transcript) => setDraft(transcript)}
              onSendAudio={handleSendAudio}
            />
            <form onSubmit={handleSend} className="flex gap-2">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Type your response or send audio..."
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
              </div>
            ) : (
              <div className="space-y-6">
                {/* Score Circular Badge */}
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

                {/* Sub-Scores */}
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

                {/* Coaching Tips */}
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
          className={`duo-progress-shine h-full rounded-full transition-all duration-500 ${getBarColor(score ?? undefined)}`}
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
    <div className={`rounded-[14px] border-2 p-3 text-xs leading-relaxed shadow-[0_2px_0_rgba(15,23,42,0.06)] ${colorClass}`}>
      <span className="mb-0.5 block font-extrabold">{title}</span>
      {text}
    </div>
  );
}
