"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, KeyboardEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  buildVoiceAssistantWsUrl,
  confirmAssistantAction,
  formatAssistantError,
  getToolResultError,
  isServiceDegradedError,
  sendAssistantMessage,
  type AssistantCitation,
  type AssistantMode,
  type AssistantToolResult,
  type PendingAction,
} from "@/services/assistant";
import { useUserStore } from "@/stores/userStore";
import { speakPronunciationModel, stopSpeech } from "@/lib/speech";
import { float32ToPcm16 } from "@/utils/audio";
import {
  ASSISTANT_SESSION_CLEARED_EVENT,
  assistantSessionKey,
  assistantSessionGenerationKey,
  readAssistantSessionGeneration,
} from "@/utils/assistantSessionStorage";
import { MicPreflightCheck } from "@/components/roleplay/MicPreflightCheck";
import { formatStudyReference, formatToolLabel } from "./assistantFormat";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  mode: AssistantMode | string;
  abstained?: boolean;
  citations?: AssistantCitation[];
  toolResults?: AssistantToolResult[];
  pendingAction?: PendingAction | null;
  dismissedToolUndo?: Record<number, boolean>;
};

const MODES: {
  id: AssistantMode;
  label: string;
  short: string;
  mobileHint: string;
  description: string;
  starterPrompts: string[];
}[] = [
  {
    id: "tutor",
    label: "Free English Tutor",
    short: "Tutor",
    mobileHint: "Study & writing coach",
    description:
      "Grammar, vocabulary, Band 7+ writing, and study-plan coaching.",
    starterPrompts: [
      "Review my recent weaknesses",
      "Give me a Band 7+ Task 2 outline",
      "Practice Part 2 cue card",
      "Drill /θ/ vs /s/ sounds (e.g. 'think' vs 'sink')",
    ],
  },
  {
    id: "roleplay",
    label: "Dynamic Roleplay",
    short: "Roleplay",
    mobileHint: "Real-life dialogue",
    description:
      "Spontaneous real-world and IELTS conversations with feedback.",
    starterPrompts: [
      "Roleplay a university library research consultation",
      "Roleplay a software engineer job interview",
      "Roleplay resolving a hotel booking error",
    ],
  },
  {
    id: "ielts_mock",
    label: "IELTS Speaking Mock",
    short: "IELTS Mock",
    mobileHint: "Parts 1–3 examiner",
    description:
      "Full IELTS Speaking Parts 1–3 mock with examiner prompts.",
    starterPrompts: [
      "Start a full IELTS Speaking Mock on technology & daily life",
      "Practice Part 2 cue card with 60s prep timer",
      "Ask me Part 3 discussion questions on education",
    ],
  },
  {
    id: "pronunciation_bridge",
    label: "Pronunciation Bridge",
    short: "Pronunciation",
    mobileHint: "Sound & shadow drills",
    description:
      "Create custom pronunciation drills and read-aloud shadowing passages.",
    starterPrompts: [
      "Drill /θ/ vs /s/ sounds (e.g. 'think' vs 'sink')",
      "Create a 40-word shadowing passage for /ð/ (e.g. 'this', 'brother')",
      "Practice word endings: -s and -ed (e.g. 'walks', 'worked')",
    ],
  },
];

const IELTS_STAGES = [
  { id: "PART_1", label: "Part 1 · Intro", timerSec: 0 },
  { id: "PART_2_PREP", label: "Part 2 · Prep (60s)", timerSec: 60 },
  { id: "PART_2_MONOLOGUE", label: "Part 2 · Long Turn (120s)", timerSec: 120 },
  { id: "PART_2_FOLLOWUP", label: "Part 2 · Follow-up", timerSec: 0 },
  { id: "PART_3_PROBING", label: "Part 3 · Discussion", timerSec: 0 },
  { id: "DEBRIEF", label: "Debrief", timerSec: 0 },
] as const;

const WORKLET_CODE = `
class Pcm16WorkletProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(input[0]);
    }
    return true;
  }
}
registerProcessor("pcm16-worklet-processor", Pcm16WorkletProcessor);
`;

function playPcm16Buffer(
  ctx: AudioContext,
  chunks: Uint8Array[],
  sampleRate = 16000
): Promise<void> {
  const totalBytes = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  if (totalBytes < 2) return Promise.resolve();
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  const sampleCount = Math.floor(merged.byteLength / 2);
  const view = new DataView(merged.buffer, merged.byteOffset, sampleCount * 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate);
  audioBuffer.getChannelData(0).set(float32);
  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(ctx.destination);
  return new Promise((resolve) => {
    source.onended = () => resolve();
    source.start();
  });
}

const MAX_PERSISTED_MESSAGES = 60;

type PersistedAssistantSession = {
  generation?: string | null;
  mode: AssistantMode;
  sessionId: string | null;
  messages: ChatMessage[];
  memoryCount: number | null;
};

function readPersistedSession(key: string, generation: string | null): PersistedAssistantSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAssistantSession>;
    // An older tab can race with the wipe between checking the generation
    // and writing localStorage. Never rehydrate a superseded payload.
    if ((parsed.generation ?? null) !== generation) return null;
    const validMode =
      typeof parsed.mode === "string" && MODES.some((m) => m.id === parsed.mode)
        ? (parsed.mode as AssistantMode)
        : "tutor";
    const msgs = Array.isArray(parsed.messages)
      ? parsed.messages.filter(
          (m): m is ChatMessage =>
            Boolean(m && typeof m.id === "string" && typeof m.text === "string" && (m.role === "user" || m.role === "assistant"))
        )
      : [];
    return {
      mode: validMode,
      sessionId: typeof parsed.sessionId === "string" ? parsed.sessionId : null,
      messages: msgs.slice(-MAX_PERSISTED_MESSAGES),
      memoryCount: typeof parsed.memoryCount === "number" ? parsed.memoryCount : null,
    };
  } catch {
    return null;
  }
}

const CATEGORY_BADGE_STYLES: Record<string, string> = {
  Grammar: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
  Speaking: "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]",
  Pronunciation: "border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9]",
  Writing: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  Reading: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]",
  Listening: "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]",
  Vocabulary: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
};

const MARKDOWN_CLASS =
  "space-y-1.5 break-words [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_strong]:font-extrabold [&_code]:rounded [&_code]:bg-[#E2E8F0] [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.85em] [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-[#0F172A] [&_pre]:p-2.5 [&_pre]:text-xs [&_pre]:text-[#F8FAFC] [&_a]:text-[#2563EB] [&_a]:underline [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[#CBD5E1] [&_th]:bg-white [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-[#CBD5E1] [&_td]:px-2 [&_td]:py-1";

function AssistantPageInner({ userId }: { userId: string | null }) {
  const searchParams = useSearchParams();
  const initialModeParam = searchParams.get("mode") as AssistantMode | null;
  const storageKey = assistantSessionKey(userId);

  const [mode, setMode] = useState<AssistantMode>(() =>
    initialModeParam && MODES.some((m) => m.id === initialModeParam)
      ? initialModeParam
      : "tutor"
  );
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [degraded, setDegraded] = useState(false);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [confirmingActionId, setConfirmingActionId] = useState<string | null>(null);
  const [memoryCount, setMemoryCount] = useState<number | null>(null);
  const [showMicCheck, setShowMicCheck] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [pendingModeSwitch, setPendingModeSwitch] =
    useState<AssistantMode | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const generationRef = useRef<string | null>(null);
  const generationInitializedRef = useRef(false);

  // IELTS Mock FSM stage & countdown timer
  const [ieltsStageIdx, setIeltsStageIdx] = useState(0);
  const [stageTimerSec, setStageTimerSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  // Tap-to-edit ASR transcript chips
  const [asrChips, setAsrChips] = useState<string[]>([]);
  const [chipEditIdx, setChipEditIdx] = useState<number | null>(null);
  const [chipEditValue, setChipEditValue] = useState("");

  // Streaming Voice-to-Voice (/ws/assistant/voice) state
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceConnecting, setVoiceConnecting] = useState(false);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [vadSpeaking, setVadSpeaking] = useState(false);
  const [vadProb, setVadProb] = useState(0);
  const [voiceStatusNote, setVoiceStatusNote] = useState("");

  const sendLockRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const incomingAudioRef = useRef<Uint8Array[]>([]);
  const incomingTtsEngineRef = useRef<string>("pcm16_fallback");
  const lastReplyTextRef = useRef<string>("");
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const modeTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Rehydrate before persisting. Each account and explicit wipe remounts
  // the entire session, including draft, pending responses and voice state.
  useEffect(() => {
    if (!generationInitializedRef.current) {
      generationRef.current = readAssistantSessionGeneration(userId);
      generationInitializedRef.current = true;
    }
    const saved = readPersistedSession(storageKey, generationRef.current);
    const hasValidUrlMode =
      Boolean(initialModeParam) && MODES.some((m) => m.id === initialModeParam);
    if (saved) {
      if (hasValidUrlMode && initialModeParam !== saved.mode) {
        setMode(initialModeParam!);
        setSessionId(null);
        setMessages([]);
      } else {
        setMode(saved.mode);
        setSessionId(saved.sessionId);
        setMessages(saved.messages);
        setMemoryCount(saved.memoryCount);
      }
    }
    setHydrated(true);
  }, [storageKey, initialModeParam, userId]);

  // Persist messages + sessionId to localStorage; reject writes from any
  // session that was invalidated in another tab before the event arrives.
  useEffect(() => {
    if (typeof window === "undefined" || !hydrated ||
        generationRef.current !== readAssistantSessionGeneration(userId)) {
      return;
    }
    try {
      if (messages.length === 0 && !sessionId) {
        window.localStorage.removeItem(storageKey);
      } else {
        const payload: PersistedAssistantSession = {
          generation: generationRef.current,
          mode,
          sessionId,
          messages: messages.slice(-MAX_PERSISTED_MESSAGES),
          memoryCount,
        };
        window.localStorage.setItem(storageKey, JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }, [storageKey, userId, hydrated, mode, sessionId, messages, memoryCount]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // IELTS Mock countdown timer
  useEffect(() => {
    if (!timerRunning || stageTimerSec <= 0) {
      if (timerRunning && stageTimerSec <= 0) setTimerRunning(false);
      return;
    }
    const id = setInterval(() => {
      setStageTimerSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, stageTimerSec]);

  const stopMicCapture = useCallback(() => {
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    if (scriptNodeRef.current) {
      scriptNodeRef.current.disconnect();
      scriptNodeRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close().catch(() => {});
      captureCtxRef.current = null;
    }
    setVoiceRecording(false);
    setVadSpeaking(false);
    setVadProb(0);
  }, []);

  const stopVoiceSession = useCallback(() => {
    stopMicCapture();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore close errors
      }
      wsRef.current = null;
    }
    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close().catch(() => {});
      playbackCtxRef.current = null;
    }
    stopSpeech();
    setVoiceActive(false);
    setVoiceConnecting(false);
  }, [stopMicCapture]);

  useEffect(() => {
    return () => {
      stopVoiceSession();
    };
  }, [stopVoiceSession]);

  function startNewChat() {
    setPendingModeSwitch(null);
    setSessionId(null);
    setMessages([]);
    setDraft("");
    setAsrChips([]);
    setErrorMsg("");
    setDegraded(false);
    setLastFailedMessage(null);
    setIeltsStageIdx(0);
    setStageTimerSec(0);
    setTimerRunning(false);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      // Ignore storage errors.
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "config", mode, session_id: null })
      );
    }
  }

  function applyModeSwitch(next: AssistantMode) {
    setPendingModeSwitch(null);
    setMode(next);
    setSessionId(null);
    setMessages([]);
    setErrorMsg("");
    setDegraded(false);
    setLastFailedMessage(null);
    setIeltsStageIdx(0);
    setStageTimerSec(0);
    setTimerRunning(false);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: "config", mode: next, session_id: null })
      );
    }
  }

  function selectMode(next: AssistantMode) {
    if (next === mode) {
      setPendingModeSwitch(null);
      return;
    }
    if (messages.length > 0) {
      setPendingModeSwitch(next);
      return;
    }
    applyModeSwitch(next);
  }

  function handleModeTabKeyDown(
    e: KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (idx + 1) % MODES.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (idx - 1 + MODES.length) % MODES.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = MODES.length - 1;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    modeTabRefs.current[nextIdx]?.focus();
    selectMode(MODES[nextIdx].id);
  }

  function advanceIeltsStage(nextIdx?: number) {
    const idx =
      typeof nextIdx === "number"
        ? Math.max(0, Math.min(IELTS_STAGES.length - 1, nextIdx))
        : Math.min(IELTS_STAGES.length - 1, ieltsStageIdx + 1);
    setIeltsStageIdx(idx);
    const stage = IELTS_STAGES[idx];
    if (stage.timerSec > 0) {
      setStageTimerSec(stage.timerSec);
      setTimerRunning(true);
    } else {
      setStageTimerSec(0);
      setTimerRunning(false);
    }
  }

  async function sendText(text: string) {
    const clean = text.trim();
    if (!clean || sendLockRef.current) return;
    sendLockRef.current = true;
    setLoading(true);
    setErrorMsg("");
    setDegraded(false);
    setLastFailedMessage(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
      mode,
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setAsrChips([]);

    try {
      const res = await sendAssistantMessage({
        message: clean,
        mode,
        session_id: sessionId,
        page_context: { surface: "assistant" },
      });
      setSessionId(res.session_id);
      setMemoryCount(res.memory_facts_count);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          mode: res.mode,
          abstained: res.abstained,
          citations: res.citations,
          toolResults: res.tool_results,
          pendingAction: res.pending_action ?? null,
        },
      ]);
    } catch (err) {
      setDegraded(isServiceDegradedError(err));
      setErrorMsg(formatAssistantError(err));
      setLastFailedMessage(clean);
      setDraft(clean);
    } finally {
      sendLockRef.current = false;
      setLoading(false);
    }
  }

  async function handleConfirmAction(msgId: string, pending: PendingAction) {
    if (confirmingActionId) return;
    setConfirmingActionId(pending.action_id);
    setErrorMsg("");
    try {
      const result = await confirmAssistantAction(pending.confirmation_token);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                pendingAction: null,
                toolResults: [...(m.toolResults ?? []), result],
              }
            : m
        )
      );
    } catch (err) {
      setDegraded(isServiceDegradedError(err));
      setErrorMsg(formatAssistantError(err));
    } finally {
      setConfirmingActionId(null);
    }
  }

  function dismissPendingAction(msgId: string) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? { ...m, pendingAction: null } : m
      )
    );
  }

  function startVoiceWebSocket() {
    if (voiceActive || voiceConnecting) {
      stopVoiceSession();
      return;
    }

    const wsUrl = buildVoiceAssistantWsUrl();
    if (!wsUrl) return;

    setVoiceConnecting(true);
    setErrorMsg("");
    setDegraded(false);
    setVoiceStatusNote("Connecting voice channel…");

    const ws = new WebSocket(wsUrl);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;

    ws.onopen = () => {
      setVoiceConnecting(false);
      setVoiceActive(true);
      setVoiceStatusNote("Voice channel connected. Hold or click Talk to speak.");
      ws.send(
        JSON.stringify({
          type: "config",
          mode,
          session_id: sessionId,
          page_context: { surface: "assistant" },
        })
      );
    };

    ws.onmessage = async (event) => {
      if (event.data instanceof ArrayBuffer) {
        incomingAudioRef.current.push(new Uint8Array(event.data));
        return;
      }
      try {
        const frame = JSON.parse(String(event.data)) as Record<string, unknown>;
        const evType = String(frame.type ?? "");
        if (evType === "vad") {
          setVadSpeaking(Boolean(frame.is_speech));
          setVadProb(Number(frame.probability ?? 0));
        } else if (evType === "transcript") {
          const text = String(frame.text ?? "").trim();
          if (text) {
            setDraft(text);
            setAsrChips(text.split(/\s+/).filter(Boolean));
            setMessages((prev) => [
              ...prev,
              {
                id: `u-ws-${Date.now()}`,
                role: "user",
                text,
                mode,
              },
            ]);
          }
        } else if (evType === "reply_text") {
          const reply = String(frame.text ?? "");
          lastReplyTextRef.current = reply;
          if (typeof frame.session_id === "string") {
            setSessionId(frame.session_id);
          }
          setMessages((prev) => [
            ...prev,
            {
              id: `a-ws-${Date.now()}`,
              role: "assistant",
              text: reply,
              mode: String(frame.mode ?? mode),
              abstained: Boolean(frame.abstained),
              citations: Array.isArray(frame.citations)
                ? (frame.citations as AssistantCitation[])
                : [],
              toolResults: Array.isArray(frame.tool_results)
                ? (frame.tool_results as AssistantToolResult[])
                : [],
              pendingAction: (frame.pending_action as PendingAction | null) ?? null,
            },
          ]);
        } else if (evType === "audio_start") {
          incomingAudioRef.current = [];
          incomingTtsEngineRef.current = String(
            frame.engine ?? "pcm16_fallback"
          );
        } else if (evType === "audio_end") {
          const engine = String(frame.engine ?? incomingTtsEngineRef.current);
          const chunks = incomingAudioRef.current;
          incomingAudioRef.current = [];
          if (engine === "pcm16_fallback") {
            // Use crisp SpeechSynthesis when neural ONNX TTS weights are not mounted
            if (lastReplyTextRef.current) {
              speakPronunciationModel(lastReplyTextRef.current, {
                accent: "us",
                rate: 1.0,
              });
            }
          } else if (chunks.length > 0) {
            try {
              const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext })
                  .webkitAudioContext;
              if (!playbackCtxRef.current) {
                playbackCtxRef.current = new AudioCtx();
              }
              await playPcm16Buffer(playbackCtxRef.current, chunks, 16000);
            } catch {
              if (lastReplyTextRef.current) {
                speakPronunciationModel(lastReplyTextRef.current, {
                  accent: "us",
                  rate: 1.0,
                });
              }
            }
          }
        } else if (evType === "error") {
          const detail = String(frame.detail ?? "Voice assistant error.");
          const status = Number(frame.status ?? 0);
          if (status === 503 || String(frame.code).includes("UNAVAILABLE")) {
            setDegraded(true);
          }
          setErrorMsg(detail);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      setDegraded(true);
      setErrorMsg(
        "Voice WebSocket unavailable. You can still use text chat or retry voice."
      );
      stopVoiceSession();
    };

    ws.onclose = (ev) => {
      setVoiceConnecting(false);
      setVoiceActive(false);
      stopMicCapture();
      if (ev.code === 1008) {
        setErrorMsg("Sign in required to open the streaming voice channel.");
      }
    };
  }

  async function toggleMicStream() {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    if (voiceRecording) {
      stopMicCapture();
      wsRef.current.send(JSON.stringify({ type: "audio_end" }));
      setVoiceStatusNote("Processing speech…");
      return;
    }

    try {
      stopSpeech();
      wsRef.current.send(JSON.stringify({ type: "barge_in" }));

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedDeviceId
          ? {
              deviceId: { exact: selectedDeviceId },
              echoCancellation: true,
              noiseSuppression: true,
            }
          : { echoCancellation: true, noiseSuppression: true },
      });
      micStreamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      captureCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const inputSr = ctx.sampleRate;

      let usedWorklet = false;
      if (ctx.audioWorklet && typeof Blob !== "undefined") {
        try {
          const blob = new Blob([WORKLET_CODE], {
            type: "application/javascript",
          });
          const workletUrl = URL.createObjectURL(blob);
          try {
            await ctx.audioWorklet.addModule(workletUrl);
            const node = new AudioWorkletNode(ctx, "pcm16-worklet-processor");
            node.port.onmessage = (e: MessageEvent<Float32Array>) => {
              if (
                wsRef.current &&
                wsRef.current.readyState === WebSocket.OPEN
              ) {
                const pcm = float32ToPcm16(e.data, inputSr, 16000);
                wsRef.current.send(pcm.buffer);
              }
            };
            source.connect(node);
            workletNodeRef.current = node;
            usedWorklet = true;
          } finally {
            URL.revokeObjectURL(workletUrl);
          }
        } catch {
          usedWorklet = false;
        }
      }

      if (!usedWorklet) {
        // Fallback ScriptProcessorNode for older/restricted browsers
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (ev) => {
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            const float32 = ev.inputBuffer.getChannelData(0);
            const pcm = float32ToPcm16(float32, inputSr, 16000);
            wsRef.current.send(pcm.buffer);
          }
        };
        source.connect(processor);
        processor.connect(ctx.destination);
        scriptNodeRef.current = processor;
      }

      setVoiceRecording(true);
      setVoiceStatusNote("Listening to your microphone… Click Stop when finished.");
    } catch {
      stopMicCapture();
      setErrorMsg(
        "Microphone capture failed. Run Mic Check to verify permissions."
      );
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    const toSend =
      asrChips.length > 0 ? asrChips.join(" ").trim() : draft.trim();
    if (!toSend) return;
    void sendText(toSend);
  }

  function loadDraftIntoChips() {
    const words = draft.trim().split(/\s+/).filter(Boolean);
    setAsrChips(words);
  }

  function saveEditedChip(idx: number) {
    const clean = chipEditValue.trim();
    const next = [...asrChips];
    if (clean) next[idx] = clean;
    else next.splice(idx, 1);
    setAsrChips(next);
    setDraft(next.join(" "));
    setChipEditIdx(null);
    setChipEditValue("");
  }

  const activeModeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];
  const pendingModeMeta = pendingModeSwitch
    ? MODES.find((m) => m.id === pendingModeSwitch) ?? null
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8 space-y-3.5 sm:space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-xs font-extrabold text-[#1D4ED8]">
            Unified AI Assistant
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Langfens Learning Assistant
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Personalized IELTS coaching with study tools, guided actions,
            learning memory, and live voice practice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {memoryCount !== null && (
            <Link
              href="/settings/memory-privacy"
              className="rounded-full border-2 border-[#E2E8F0] bg-white px-3 py-1 text-xs font-bold text-[#334155] hover:border-[#93C5FD]"
            >
              Memory Facts: {memoryCount}
            </Link>
          )}
          <button
            type="button"
            onClick={startNewChat}
            disabled={loading || (messages.length === 0 && !sessionId)}
            className="duo-btn-secondary h-9 px-3.5 text-xs disabled:opacity-50"
          >
            New chat
          </button>
          <button
            type="button"
            onClick={() => setShowMicCheck((v) => !v)}
            aria-expanded={showMicCheck}
            aria-controls={showMicCheck ? "assistant-mic-preflight" : undefined}
            className="duo-btn-secondary h-9 px-3.5 text-xs"
          >
            {showMicCheck ? "Hide Mic Check" : "Mic Check"}
          </button>
          <button
            type="button"
            onClick={startVoiceWebSocket}
            disabled={voiceConnecting}
            className={`inline-flex h-9 items-center gap-1.5 rounded-[12px] border-2 px-3.5 text-xs font-extrabold transition-all ${
              voiceActive
                ? "border-[#15803D] bg-[#16A34A] text-white"
                : "border-[#C4B5FD] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE]"
            }`}
          >
            <span>
              {voiceConnecting
                ? "Connecting Voice…"
                : voiceActive
                ? "Voice Mode On"
                : "Enable Voice-to-Voice"}
            </span>
          </button>
        </div>
      </header>

      {showMicCheck && (
        <MicPreflightCheck
          id="assistant-mic-preflight"
          selectedDeviceId={selectedDeviceId}
          onDeviceChange={setSelectedDeviceId}
          compact
        />
      )}

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Assistant modes"
        className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4"
      >
        {MODES.map((m, idx) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              ref={(el) => {
                modeTabRefs.current[idx] = el;
              }}
              id={`assistant-tab-${m.id}`}
              type="button"
              role="tab"
              tabIndex={active ? 0 : -1}
              aria-selected={active}
              aria-controls="assistant-tabpanel"
              onClick={() => selectMode(m.id)}
              onKeyDown={(e) => handleModeTabKeyDown(e, idx)}
              className={`flex flex-col rounded-[16px] border-2 p-2.5 sm:p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                active
                  ? "border-[#2563EB] bg-[#EFF6FF] shadow-[0_3px_0_#93C5FD]"
                  : "border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]"
              }`}
            >
              <p className="text-xs sm:text-sm font-extrabold text-[#0F172A]">
                {m.label}
              </p>
              <p className="sm:hidden mt-0.5 text-[11px] font-medium text-[#64748B]">
                {m.mobileHint}
              </p>
              <p className="hidden sm:block mt-1 text-xs font-medium leading-relaxed text-[#64748B]">
                {m.description}
              </p>
            </button>
          );
        })}
      </div>

      {pendingModeMeta && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border-2 border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]"
        >
          <p className="font-bold leading-relaxed">
            Switch to {pendingModeMeta.label}? This starts a new chat and clears
            the current messages.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => applyModeSwitch(pendingModeMeta.id)}
              className="inline-flex h-9 items-center rounded-[10px] border-2 border-[#92400E] bg-[#B45309] px-3 text-xs font-extrabold text-white hover:bg-[#92400E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
            >
              Switch mode
            </button>
            <button
              type="button"
              onClick={() => setPendingModeSwitch(null)}
              className="inline-flex h-9 items-center rounded-[10px] border-2 border-[#FCD34D] bg-white px-3 text-xs font-bold text-[#92400E] hover:bg-[#FEF3C7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
            >
              Stay
            </button>
          </div>
        </div>
      )}

      {/* Mode-specific toolbars: IELTS Mock FSM OR Pronunciation Bridge */}
      {mode === "ielts_mock" && (
        <section
          aria-label="IELTS Speaking Mock Examiner stages"
          className="duo-card p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                IELTS Speaking Mock Stages
              </h2>
              <p className="text-xs font-medium text-[#475569]">
                Self-paced progress tracker &amp; Part 2 countdown timer — send
                a message or tap a starter below to begin with the examiner.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {stageTimerSec > 0 && (
                <>
                  <span className="inline-flex min-h-[36px] items-center rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] px-3 py-1 text-xs font-extrabold tabular-nums text-[#92400E]">
                    Timer: {Math.floor(stageTimerSec / 60)}:
                    {String(stageTimerSec % 60).padStart(2, "0")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTimerRunning((running) => !running)}
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    {timerRunning ? "Pause" : "Resume"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStageTimerSec(IELTS_STAGES[ieltsStageIdx].timerSec)
                    }
                    className="inline-flex min-h-[36px] items-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-bold text-[#334155] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                  >
                    Reset
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => advanceIeltsStage()}
                className="inline-flex min-h-[36px] items-center rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
              >
                Next Stage
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {IELTS_STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => advanceIeltsStage(idx)}
                className={`inline-flex min-h-[36px] items-center rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                  idx === ieltsStageIdx
                    ? "border-[#6D28D9] bg-[#F5F3FF] text-[#6D28D9]"
                    : idx < ieltsStageIdx
                    ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                    : "border-[#E2E8F0] bg-white text-[#64748B]"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {mode === "pronunciation_bridge" && (
        <section className="duo-card p-4 flex flex-wrap items-center justify-between gap-3 bg-[#F5F3FF]/60">
          <div className="space-y-0.5">
            <h2 className="text-sm font-extrabold text-[#0F172A]">
              Guided Pronunciation &amp; Shadowing Bridge
            </h2>
            <p className="text-xs text-[#475569]">
              Step 1: Generate a custom drill below. Step 2: Open it in
              Read-Aloud to check your pronunciation.
            </p>
          </div>
          <Link
            href={`/speaking/read-aloud${
              draft.trim()
                ? `?mode=read_aloud&text=${encodeURIComponent(draft.trim())}`
                : ""
            }`}
            className="duo-btn-secondary inline-flex h-9 items-center px-4 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            Open in Read-Aloud Analyzer
          </Link>
        </section>
      )}

      {/* Streaming Voice-to-Voice Controls */}
      {voiceActive && (
        <section
          aria-label="Streaming voice controls"
          className="duo-card border-[#C4B5FD] bg-[#F5F3FF] p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  vadSpeaking
                    ? "bg-[#16A34A] animate-ping"
                    : voiceRecording
                    ? "bg-[#2563EB] animate-pulse"
                    : "bg-[#94A3B8]"
                }`}
              />
              <span className="text-xs font-extrabold text-[#0F172A]">
                {voiceRecording
                  ? vadSpeaking
                    ? `Speech detected (${Math.round(vadProb * 100)}%)`
                    : "Listening…"
                  : "Voice Channel Ready"}
              </span>
            </div>
            {voiceStatusNote && (
              <p className="text-xs text-[#475569]">{voiceStatusNote}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleMicStream()}
              className={`inline-flex h-9 items-center rounded-[12px] border-2 px-4 text-xs font-extrabold ${
                voiceRecording
                  ? "border-[#B91C1C] bg-[#DC2626] text-white"
                  : "border-[#1D4ED8] bg-[#2563EB] text-white"
              }`}
            >
              {voiceRecording ? "Stop & Send Speech" : "Start Speaking"}
            </button>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                wsRef.current?.send(JSON.stringify({ type: "barge_in" }));
              }}
              className="rounded-[12px] border-2 border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#334155]"
            >
              Interrupt / Mute
            </button>
          </div>
        </section>
      )}

      {/* Main Conversation Card */}
      <section
        id="assistant-tabpanel"
        role="tabpanel"
        aria-labelledby={`assistant-tab-${mode}`}
        className="duo-card flex min-h-[340px] sm:min-h-[460px] flex-col overflow-hidden"
      >
        <div
          ref={chatScrollRef}
          className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6 max-h-[580px]"
        >
          {messages.length === 0 && !loading && (
            <div className="py-6 sm:py-10 px-2 space-y-4 text-center">
              <div className="space-y-1.5">
                <p className="text-base font-extrabold text-[#0F172A]">
                  {activeModeMeta.label}
                </p>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-[#64748B]">
                  {activeModeMeta.description}
                </p>
                <p className="mx-auto max-w-md text-xs font-medium text-[#475569]">
                  Type a question below, tap a starter prompt, or turn on
                  Voice-to-Voice to speak.
                </p>
              </div>
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#475569]">
                  Try asking
                </p>
                <div className="mx-auto flex max-w-2xl flex-wrap justify-center gap-2">
                  {activeModeMeta.starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={loading}
                      onClick={() => void sendText(prompt)}
                      className="inline-flex min-h-[40px] items-center rounded-full border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-bold text-[#1E293B] shadow-[0_1px_0_#E2E8F0] transition-colors hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[90%] sm:max-w-[78%] rounded-[16px] border-2 px-4 py-3 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "whitespace-pre-wrap border-[#1D4ED8] bg-[#2563EB] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                }`}
              >
                {msg.role === "assistant" ? (
                  <div className={MARKDOWN_CLASS}>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.text}
                    </ReactMarkdown>
                  </div>
                ) : (
                  msg.text
                )}
                {msg.abstained && (
                  <p className="mt-2 text-xs font-bold text-[#B45309]">
                    Not enough verified study material to answer confidently.
                  </p>
                )}
              </div>

              {/* Collapsible Study References (closed by default) */}
              {(() => {
                const refs = (msg.citations ?? [])
                  .map((c, idx) => ({ key: `${c.id}-${idx}`, ...formatStudyReference(c) }))
                  .filter((r) => r.excerpt.length > 0);
                if (refs.length === 0) return null;
                return (
                  <details className="group max-w-[90%] sm:max-w-[78%] rounded-[12px] border border-[#E2E8F0] bg-white text-xs text-[#475569]">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-1.5 font-bold text-[#475569] select-none transition-colors hover:text-[#1D4ED8] [&::-webkit-details-marker]:hidden">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        fill="none"
                        className="h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform group-open:rotate-90"
                      >
                        <path
                          d="M6 4l4 4-4 4"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span>Study references ({refs.length})</span>
                    </summary>
                    <ul className="space-y-2 border-t border-[#F1F5F9] px-3 py-2.5">
                      {refs.map((ref) => (
                        <li
                          key={ref.key}
                          className="flex items-start gap-2 leading-relaxed"
                        >
                          <span
                            className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                              CATEGORY_BADGE_STYLES[ref.category] ??
                              "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]"
                            }`}
                          >
                            {ref.category}
                          </span>
                          <span className="text-[#475569]">{ref.excerpt}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })()}

              {/* Executed Tool Notices (never green for errors or empty tool names) */}
              {msg.toolResults && msg.toolResults.length > 0 && (
                <div className="max-w-[90%] sm:max-w-[78%] space-y-2">
                  {msg.toolResults.map((tr, idx) => {
                    const toolErr = getToolResultError(tr);
                    if (toolErr) {
                      return (
                        <div
                          key={`err-${tr.tool_name ?? "unknown"}-${idx}`}
                          role="status"
                          className="rounded-[12px] border-2 border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E] space-y-1"
                        >
                          <p className="font-extrabold">
                            Action could not be completed
                            {tr.tool_name?.trim()
                              ? ` (${formatToolLabel(tr.tool_name)})`
                              : ""}
                          </p>
                          <p className="text-[11px]">{toolErr}</p>
                        </div>
                      );
                    }
                    const resObj = (tr.result ?? {}) as Record<string, unknown>;
                    const targetText =
                      typeof resObj.target_text === "string"
                        ? resObj.target_text
                        : "";
                    const factObj = resObj.fact as
                      | { id?: string }
                      | undefined;
                    const isSoftWrite =
                      tr.tool_name === "create_sm2_flashcard" ||
                      tr.tool_name === "launch_pronunciation_drill";
                    return (
                      <div
                        key={`${tr.tool_name}-${idx}`}
                        className="rounded-[12px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs text-[#14532D] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-bold">
                            <span aria-hidden="true" className="text-[#16A34A]">
                              ✓
                            </span>
                            {formatToolLabel(tr.tool_name)}
                          </span>
                          {isSoftWrite && !msg.dismissedToolUndo?.[idx] && (
                            <Link
                              href="/settings/memory-privacy"
                              className="rounded border border-[#15803D] bg-white px-2 py-0.5 text-[11px] font-bold text-[#15803D]"
                            >
                              Undo / Manage
                            </Link>
                          )}
                        </div>
                        {targetText && (
                          <Link
                            href={`/speaking/read-aloud?mode=read_aloud&text=${encodeURIComponent(
                              targetText
                            )}`}
                            className="inline-block font-bold text-[#1D4ED8] underline"
                          >
                            Launch Read-Aloud drill for &ldquo;{targetText.slice(0, 60)}&rdquo;
                          </Link>
                        )}
                        {factObj?.id && (
                          <p className="text-[11px] text-[#166534]">
                            Saved to learning memory
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Confirmed Action Card */}
              {msg.pendingAction && (
                <div className="max-w-[90%] sm:max-w-[78%] rounded-[14px] border-2 border-[#FCD34D] bg-[#FFFBEB] p-4 text-xs space-y-2.5 shadow-[0_2px_0_#FDE68A]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold text-[#92400E]">
                      Confirm Action: {formatToolLabel(msg.pendingAction.tool_name)}
                    </p>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                      Confirmation Required
                    </span>
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-[#FDE68A] bg-white p-2.5 text-[11px] text-[#334155]">
                    {JSON.stringify(msg.pendingAction.args, null, 2)}
                  </pre>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={
                        confirmingActionId === msg.pendingAction.action_id
                      }
                      onClick={() =>
                        void handleConfirmAction(msg.id, msg.pendingAction!)
                      }
                      className="rounded-[10px] border-2 border-[#15803D] bg-[#16A34A] px-3.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
                    >
                      {confirmingActionId === msg.pendingAction.action_id
                        ? "Confirming…"
                        : "Confirm & Execute"}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(confirmingActionId)}
                      onClick={() => dismissPendingAction(msg.id)}
                      className="rounded-[10px] border-2 border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-bold text-[#334155]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div
              role="status"
              className="inline-block rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-bold text-[#64748B]"
            >
              Generating grounded response…
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className={`rounded-[14px] border-2 p-4 text-xs space-y-2 ${
                degraded
                  ? "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
                  : "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
              }`}
            >
              <p className="font-extrabold">
                {degraded ? "AI Service Temporarily Unavailable" : "Assistant Error"}
              </p>
              <p>{errorMsg}</p>
              {lastFailedMessage && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void sendText(lastFailedMessage)}
                  className="rounded-lg border border-current bg-white px-3 py-1 font-bold"
                >
                  Retry Last Message
                </button>
              )}
            </div>
          )}

        </div>

        {/* Tap-to-Edit ASR Transcript Chips */}
        {asrChips.length > 0 && (
          <div className="border-t-2 border-[#E2E8F0] bg-[#EFF6FF]/60 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#1D4ED8]">
                Tap any word chip to fix speech recognition typos before sending:
              </p>
              <button
                type="button"
                onClick={() => setAsrChips([])}
                className="text-[11px] font-bold text-[#64748B] hover:underline"
              >
                Clear chips
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {asrChips.map((chip, idx) =>
                chipEditIdx === idx ? (
                  <input
                    key={`chip-input-${idx}`}
                    autoFocus
                    value={chipEditValue}
                    onChange={(e) => setChipEditValue(e.target.value)}
                    onBlur={() => saveEditedChip(idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        saveEditedChip(idx);
                      } else if (e.key === "Escape") {
                        setChipEditIdx(null);
                      }
                    }}
                    className="h-7 w-28 rounded-lg border-2 border-[#2563EB] bg-white px-2 text-xs font-bold text-[#0F172A]"
                  />
                ) : (
                  <button
                    key={`chip-${idx}-${chip}`}
                    type="button"
                    onClick={() => {
                      setChipEditIdx(idx);
                      setChipEditValue(chip);
                    }}
                    className="rounded-lg border border-[#93C5FD] bg-white px-2.5 py-1 text-xs font-bold text-[#1E3A8A] hover:bg-[#DBEAFE]"
                  >
                    {chip}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleFormSubmit}
          className="flex flex-wrap items-center gap-2 border-t-2 border-[#E2E8F0] bg-[#F8FAFC] p-4"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={loading}
            aria-label="Message for AI Assistant"
            placeholder={`Ask in ${activeModeMeta.short} mode…`}
            className="duo-input h-10 min-w-[200px] flex-1 px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] disabled:bg-[#F1F5F9]"
          />
          {voiceActive && draft.trim() && asrChips.length === 0 && (
            <button
              type="button"
              onClick={loadDraftIntoChips}
              className="duo-btn-secondary h-10 px-3 text-xs"
            >
              Edit as Word Chips
            </button>
          )}
          <button
            type="submit"
            disabled={loading || (!draft.trim() && asrChips.length === 0)}
            className="duo-btn-primary h-10 px-5 text-sm disabled:opacity-50"
          >
            {loading ? "Sending…" : "Send"}
          </button>
        </form>
      </section>
    </div>
  );
}

function AssistantSessionScope() {
  const userId = useUserStore((s) => s.user?.id ?? null);
  const [wipeEpoch, setWipeEpoch] = useState(0);
  useEffect(() => {
    const key = assistantSessionKey(userId);
    const generationKey = assistantSessionGenerationKey(userId);
    const invalidate = () => setWipeEpoch((n) => n + 1);
    const onWipe = (event: Event) => {
      if ((event as CustomEvent<string>).detail === key) invalidate();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === generationKey || event.key === null) invalidate();
    };
    window.addEventListener(ASSISTANT_SESSION_CLEARED_EVENT, onWipe);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(ASSISTANT_SESSION_CLEARED_EVENT, onWipe);
      window.removeEventListener("storage", onStorage);
    };
  }, [userId]);
  return <AssistantPageInner key={`${assistantSessionKey(userId)}:${wipeEpoch}`} userId={userId} />;
}

export default function AssistantPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto max-w-5xl px-4 py-8 text-sm text-[#64748B]">
          Loading AI Assistant…
        </p>
      }
    >
      <AssistantSessionScope />
    </Suspense>
  );
}
