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
import { FormEvent, useEffect, useRef, useState } from "react";
import AudioRecorderBar from "./AudioRecorderBar";

const difficultyClass: Record<RoleplayScenario["difficulty"], string> = {
  BEGINNER: "bg-blue-50 text-blue-600 border-[2px] border-blue-200",
  INTERMEDIATE: "bg-blue-100 text-blue-700 border-[2px] border-blue-300",
  ADVANCED: "bg-slate-100 text-slate-800 border-[2px] border-slate-300",
};

function unwrapData<T>(payload: any): T {
  return (payload?.data ?? payload) as T;
}

function savedTurn(turn: RoleplayTurnMessage): SavedRoleplayTurn {
  return { turnIndex: turn.turn_index, speaker: turn.speaker, text: turn.text, createdAt: turn.timestamp };
}

export default function SpeakingRoleplayPage() {
  const [scenarios, setScenarios] = useState<RoleplayScenario[]>([]);
  const [loadingScenarios, setLoadingScenarios] = useState(true);
  const [scenarioError, setScenarioError] = useState("");
  const [selectedScenario, setSelectedScenario] = useState<RoleplayScenario | null>(null);

  const [session, setSession] = useState<RoleplaySessionSync | null>(null);
  const [draft, setDraft] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [startingSession, setStartingSession] = useState(false);
  const [sendingTurn, setSendingTurn] = useState(false);
  const [pronunciation, setPronunciation] = useState<{ requestId: string; id?: string; error?: string } | null>(null);
  const [latestFeedback, setLatestFeedback] = useState<RoleplayTurnWithSpeechResponse | null>(null);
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
  const turns = session?.turns.filter((turn) => turn.speaker === "user").length ?? 0;

  useEffect(() => {
    setTtsSupported(Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance));
    return () => window.speechSynthesis?.cancel();
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadScenarios = async () => {
      try {
        setLoadingScenarios(true);
        const res = await getRoleplayScenarios();
        const payload = (res.data?.scenarios ? res.data : res.data?.data) ?? {};
        const list = Array.isArray(payload.scenarios) ? payload.scenarios : [];
        if (!mounted) return;
        setScenarios(list);
        setSelectedScenario(list[0] ?? null);
      } catch {
        if (!mounted) return;
        setScenarioError("Could not load scenarios from API.");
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
    saveQueue.current = pending.then(() => {
      if (activeId.current === snapshot.externalSessionId) setStorageWarning("");
      setHistoryRefresh((value) => value + 1);
    }, () => {
      if (activeId.current === snapshot.externalSessionId) {
        setStorageWarning("History could not be saved yet. You can keep chatting; we’ll try again on the next turn or when you end the session.");
      }
    });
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
      const response = await startRoleplaySession({ scenario_slug: scenario.slug });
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

  function receiveTurn(current: RoleplaySessionSync, body: RoleplayTurnWithSpeechResponse) {
    const { content, grammar, lexical, fluency } = body.feedback ?? {};
    const snapshot = { ...current, turns: [...current.turns, {
      ...savedTurn(body.user_message),
      feedback: { content, grammar, lexical, fluency },
      contentScore: body.content_score,
      grammarScore: body.grammar_score,
      lexicalScore: body.lexical_score,
      fluencyScore: body.fluency_score,
      offTopic: body.off_topic,
    }, savedTurn(body.agent_message)] };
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
      setSessionError("Could not complete the session or load the report. Try again.");
    } finally {
      setFinishing(false);
    }
  }

  // Text Submit turn using turn-with-speech for feedback
  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !session || !canSend) return;

    setDraft("");
    setSendingTurn(true);
    setSessionError("");

    try {
      const response = await sendRoleplayTurnWithSpeech({ session_id: session.externalSessionId, text });
      receiveTurn(session, unwrapData<RoleplayTurnWithSpeechResponse>(response.data));
    } catch {
      setDraft(text);
      setSessionError("Could not send this turn. Please try again.");
    } finally {
      setSendingTurn(false);
    }
  };

  // Audio Submit turn using turn-audio for acoustic scoring + feedback
  const handleSendAudio = async (audioFile: File) => {
    if (!session || !canSend) return;
    setSendingTurn(true);
    setSessionError("");

    const requestId = crypto.randomUUID();
    setPronunciation({ requestId });
    void startPronunciation(audioFile, "free_speech", "", requestId).then(row => {
      setPronunciation(previous => previous?.requestId === requestId ? { requestId, id: row.id } : previous);
    }).catch(() => {
      setPronunciation(previous => previous?.requestId === requestId ? { requestId, error: "Whole-recording pronunciation analysis is unavailable. No sound-level diagnosis was produced." } : previous);
    });
    try {
      const response = await sendRoleplayTurnAudio({ sessionId: session.externalSessionId, audio: audioFile });
      receiveTurn(session, unwrapData<RoleplayTurnWithSpeechResponse>(response.data));
    } catch (exc) {
      console.error("Failed to send audio turn:", exc);
      setSessionError("Could not submit your voice recording. Please try again.");
    } finally {
      setSendingTurn(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-serif text-3xl font-black text-slate-900">Speaking Roleplay</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Practise a conversation by voice or text. Transcripts and coaching notes are saved to your history.
        Feedback and scores are estimates, not IELTS results or phoneme-level diagnoses.
      </p>
      <Link href="/speaking/read-aloud" className="mt-3 inline-block text-sm font-semibold text-blue-700 underline">
        Analyze a whole recording or reading text
      </Link>

      <div className="my-4 space-y-3">
        <button type="button" aria-expanded={pastOpen} onClick={() => setPastOpen(!pastOpen)}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-blue-700">
          {pastOpen ? "Hide Past Sessions" : "Past Sessions"}
        </button>
        {pastOpen && <RoleplayHistory title="Past Sessions" allowDelete
          activeSessionId={report ? undefined : session?.externalSessionId} refresh={historyRefresh} />}
      </div>

      <section className="mt-6 grid gap-5 lg:grid-cols-[0.8fr_1.6fr_1.1fr]">
        {/* Column 1: Scenarios Selector */}
        <aside className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-5 h-fit">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-serif text-xl font-bold text-slate-900">Scenarios</h2>
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{scenarios.length} total</span>
          </div>

          {loadingScenarios && <p className="mt-4 text-sm text-slate-500">Loading scenarios...</p>}
          {scenarioError && <p className="mt-4 rounded-xl border-[2px] border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{scenarioError}</p>}

          <div className="mt-4 space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
            {scenarios.map((scenario) => {
              const active = scenario.slug === selectedScenario?.slug;
              return (
                <button
                  key={scenario.id}
                  disabled={busy}
                  aria-pressed={active}
                  onClick={() => {
                    if (active) return;
                    resetSession();
                    setSelectedScenario(scenario);
                  }}
                  className={`w-full rounded-2xl border-[2px] px-4 py-3 text-left transition ${active
                      ? "border-[#2563EB] bg-[#EFF6FF]"
                      : "border-[var(--border)] bg-slate-50 hover:border-blue-200 hover:bg-slate-100"
                    }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{scenario.title}</p>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${difficultyClass[scenario.difficulty]}`}>
                      {scenario.difficulty}
                    </span>
                  </div>
                  <p className="mt-1 text-xs uppercase tracking-wide text-slate-500">{scenario.ielts_part.replace("_", " ")}</p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Column 2: Chat log */}
        <article className="flex min-h-[560px] flex-col rounded-[2rem] border-[3px] border-[var(--border)] bg-white">
          <div className="border-b-[2px] border-[var(--border)] px-5 py-4">
            <h2 className="font-serif text-xl font-bold text-slate-900">Roleplay Chat</h2>
            <p className="mt-1 text-sm text-slate-600">
              {selectedScenario?.context ?? "Select a scenario to begin."}
            </p>
            <div className="flex justify-between items-center mt-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Turn {turns} / {selectedScenario?.turn_count_target ?? 0}
              </span>
              {latestFeedback?.pronunciation_mode && (
                <span className={`rounded-full border-[2px] px-2.5 py-0.5 text-xs font-medium ${latestFeedback.pronunciation_mode === "acoustic"
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                  }`}>
                  {latestFeedback.pronunciation_mode === "acoustic" ? "Global audio estimate" : "Pronunciation not assessed"}
                </span>
              )}
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={autoSpeak} disabled={!ttsSupported}
                onChange={(event) => {
                  const enabled = event.target.checked;
                  autoSpeakRef.current = enabled;
                  setAutoSpeak(enabled);
                  if (!enabled) window.speechSynthesis?.cancel();
                }} />
              Auto-speak AI replies (TTS)
            </label>
            {!ttsSupported && <p className="mt-1 text-xs text-slate-600">Text-to-speech is unavailable in this browser. You can still read every reply.</p>}
            {!session && selectedScenario && (
              <button type="button" disabled={busy} onClick={() => void bootstrapSession(selectedScenario)}
                className="mt-3 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {startingSession ? "Starting session…" : "Start session"}
              </button>
            )}
            {storageWarning && <p role="status" className="mt-2 text-xs text-amber-800">{storageWarning}</p>}
            {sessionError && <p role="status" className="mt-2 text-xs text-red-600">{sessionError}</p>}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 max-h-[450px]">
            {session?.turns.map((turn) => (
              <MessageBubble key={turn.turnIndex} speaker={turn.speaker} text={turn.text} canSpeak={ttsSupported} />
            ))}
            {sendingTurn && (
              <div className="max-w-[80%] rounded-2xl rounded-bl-md border-[2px] border-[var(--border)] bg-slate-100 px-4 py-3 text-sm text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:220ms]" />
                </span>
              </div>
            )}
          </div>

          <div className="border-t-[2px] border-[var(--border)] p-4 space-y-3 bg-slate-50/50 rounded-b-[2rem]">
            <p className="text-xs text-slate-600">Voice recordings also start a private whole-recording analysis, kept for 24 hours. You can delete the audio and result from its analysis page.</p>
            {pronunciation && <div aria-live="polite" className="text-sm">
              {pronunciation.id ? <Link className="font-semibold text-blue-700 underline" href={`/speaking/read-aloud?analysisId=${encodeURIComponent(pronunciation.id)}`}>View sound-level findings for your last recording</Link>
                : pronunciation.error ? <p role="alert">{pronunciation.error}</p> : <p role="status">Submitting your recording for pronunciation analysis…</p>}
            </div>}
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
                className="h-11 flex-1 rounded-xl border-[2px] border-[var(--border)] px-3.5 text-sm outline-none bg-white transition focus:border-[#2563EB]"
                disabled={!canSend}
              />
              <button
                type="submit"
                disabled={!canSend || !draft.trim()}
                className="h-11 rounded-xl border-[2px] border-[#1D4ED8] bg-[#2563EB] px-5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-300"
              >
                {sendingTurn ? "Sending..." : "Send"}
              </button>
            </form>
            {session && !report && (
              <button type="button" disabled={busy} onClick={() => void finishSession()}
                className="rounded-xl border border-blue-300 bg-white px-4 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50">
                {finishing ? "Preparing report…" : "End Session & View Report"}
              </button>
            )}
            {report && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
                <RoleplayReport report={report} />
                <button type="button" disabled={!selectedScenario || busy}
                  onClick={() => selectedScenario && void bootstrapSession(selectedScenario)}
                  className="font-semibold text-blue-700 underline">Start a new session</button>
              </div>
            )}
          </div>
        </article>

        {/* Column 3: Speaking Performance & Feedback */}
        <aside className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-5 h-fit">
          <h2 className="font-serif text-xl font-bold text-slate-900 border-b-[2px] border-[var(--border)] pb-2">IELTS Speaking Score</h2>

          {!latestFeedback ? (
            <div className="py-12 text-center">
              <div className="mx-auto w-12 h-12 bg-slate-100 border-[2px] border-[var(--border)] rounded-full flex items-center justify-center text-slate-400 mb-3">
                🎤
              </div>
              <p className="text-xs text-slate-500 font-medium px-4 leading-relaxed">
                Send a message or audio recording to get detailed feedback and score breakdown.
              </p>
            </div>
          ) : (
            <div className="space-y-6 mt-4">
              {/* Score Circular Badge */}
              <div className="flex flex-col items-center py-4 bg-slate-50 rounded-2xl border-[2px] border-[var(--border)]">
                <div className="relative w-24 h-24 flex items-center justify-center rounded-full border-[3px] border-blue-300 bg-gradient-to-tr from-[#2563EB] to-[#60A5FA] text-white">
                  <div className="text-center">
                    <span className="text-[28px] font-black tracking-tight">
                      {latestFeedback.overall_speaking_band?.toFixed(1) ?? "-"}
                    </span>
                    <p className="text-[10px] uppercase font-bold tracking-widest opacity-80 -mt-1">Band</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-slate-500 font-medium">Estimated Overall Speaking Score</p>
              </div>

              {/* Sub-Scores (IELTS Criteria 1 - 9) */}
              <div className="space-y-3.5">
                <h3 className="text-xs uppercase font-bold tracking-wider text-slate-400">Criteria Breakdown</h3>

                {/* Pronunciation */}
                <ScoreProgress
                  label="Pronunciation"
                  score={latestFeedback.pronunciation_score}
                  icon="🗣️"
                />

                {/* Fluency & Coherence */}
                <ScoreProgress
                  label="Fluency & Coherence"
                  score={latestFeedback.fluency_score}
                  icon="🌊"
                />

                {/* Lexical Resource */}
                <ScoreProgress
                  label="Lexical Resource"
                  score={latestFeedback.lexical_score}
                  icon="📚"
                />

                {/* Grammatical Range */}
                <ScoreProgress
                  label="Grammatical Range"
                  score={latestFeedback.grammar_score}
                  icon="🔧"
                />

                {/* Content Relevance */}
                <ScoreProgress
                  label="Content Relevance"
                  score={latestFeedback.content_score}
                  icon="🎯"
                />
              </div>

              {/* Coaching Tips */}
              {latestFeedback.feedback && (
                <div className="space-y-3 border-t-[2px] border-[var(--border)] pt-4">
                  <h3 className="text-xs uppercase font-bold tracking-wider text-slate-400">Evaluator Insights</h3>

                  {latestFeedback.feedback.pronunciation && (
                    <FeedbackTipSection
                      title="Pronunciation Tip"
                      text={latestFeedback.feedback.pronunciation}
                      colorClass="text-blue-800 bg-blue-50 border-blue-200"
                    />
                  )}

                  {latestFeedback.feedback.grammar && (
                    <FeedbackTipSection
                      title="Grammar Check"
                      text={latestFeedback.feedback.grammar}
                      colorClass="text-blue-900 bg-blue-100 border-blue-300"
                    />
                  )}

                  {latestFeedback.feedback.lexical && (
                    <FeedbackTipSection
                      title="Lexical Tip"
                      text={latestFeedback.feedback.lexical}
                      colorClass="text-sky-800 bg-sky-50 border-sky-200"
                    />
                  )}

                  {latestFeedback.feedback.fluency && (
                    <FeedbackTipSection
                      title="Fluency Tip"
                      text={latestFeedback.feedback.fluency}
                      colorClass="text-blue-700 bg-[#EFF6FF] border-blue-200"
                    />
                  )}

                  {latestFeedback.feedback.content && (
                    <FeedbackTipSection
                      title="Content Relevance"
                      text={latestFeedback.feedback.content}
                      colorClass="text-slate-700 bg-slate-100 border-slate-200"
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}

function MessageBubble({ speaker, text, canSpeak }: { speaker: SavedRoleplayTurn["speaker"]; text: string; canSpeak: boolean }) {
  const user = speaker === "user";
  return (
    <div className={`flex ${user ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl border-[2px] px-4 py-3 text-sm leading-6 ${user
            ? "rounded-br-md border-[#1D4ED8] bg-[#2563EB] text-white"
            : "rounded-bl-md border-[var(--border)] bg-slate-100 text-slate-800"
          }`}
      >
        {text}
        {!user && canSpeak && (
          <button
            type="button"
            className="mt-2 block rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs font-semibold text-blue-700"
            onClick={() => speakWord(text, "US")}
          >
            Listen to reply
          </button>
        )}
      </div>
    </div>
  );
}

function ScoreProgress({ label, score, icon }: { label: string; score?: number | null; icon: string }) {
  const assessed = typeof score === "number" && Number.isFinite(score);
  const percentage = assessed ? Math.max(0, Math.min(100, score * 100)) : 0;

  // Choose progress bar color based on score range
  const getBarColor = (s?: number) => {
    if (!s) return "bg-slate-300";
    if (s >= 0.75) return "bg-emerald-500"; // Band 6.75+ (High)
    if (s >= 0.55) return "bg-blue-500";    // Band 5.0+ (Average)
    return "bg-slate-400";                  // Low
  };

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs font-semibold text-slate-700">
        <span className="flex items-center gap-1.5">
          <span>{icon}</span>
          <span>{label}</span>
        </span>
        <span>{assessed ? `${Math.round(percentage)}%` : "Not assessed"}</span>
      </div>
      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-500 ${getBarColor(score ?? undefined)}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function FeedbackTipSection({ title, text, colorClass }: { title: string; text: string; colorClass: string }) {
  return (
    <div className={`p-3 rounded-xl border-[2px] text-xs leading-relaxed ${colorClass}`}>
      <span className="font-bold block mb-0.5">{title}</span>
      {text}
    </div>
  );
}
