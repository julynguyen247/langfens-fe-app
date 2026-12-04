"use client";

import { audioSubmitFromUrl } from "@/services/speaking";
import { webmToWavFile } from "@/utils/audio";
import { useEffect, useMemo, useState } from "react";
import { useReactMediaRecorder } from "react-media-recorder";
import VoiceWaveAnimation from "@/components/VoiceWaveAnimation";

type AudioRecorderBarProps = {
  disabled?: boolean;
  onTranscript?: (transcript: string) => void;
  onSendAudio?: (audioFile: File) => Promise<void>;
};

function formatSeconds(seconds: number): string {
  const min = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const sec = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${min}:${sec}`;
}

function extractTranscript(data: any): string {
  const payload = data?.data ?? data;
  return (
    payload?.transcriptRaw ??
    payload?.transcriptNormalized ??
    payload?.transcript ??
    payload?.text ??
    ""
  );
}

export default function AudioRecorderBar({
  disabled = false,
  onTranscript,
  onSendAudio,
}: AudioRecorderBarProps) {
  const [seconds, setSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const {
    status,
    startRecording,
    stopRecording,
    mediaBlobUrl,
    clearBlobUrl,
  } = useReactMediaRecorder({ audio: true });

  const isRecording = status === "recording";
  const canSubmitRecording =
    Boolean(mediaBlobUrl) && !isRecording && !submitting;
  const statusText = useMemo(() => {
    if (submitting)
      return onSendAudio ? "Processing audio..." : "Transcribing...";
    if (isRecording) return "Recording";
    if (mediaBlobUrl) return "Recorded";
    return "Ready";
  }, [isRecording, mediaBlobUrl, onSendAudio, submitting]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      setSeconds((current) => current + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    if (!isRecording) {
      setSeconds(0);
    }
  }, [isRecording]);

  const handleRecordToggle = () => {
    setError("");
    setNotice("");
    if (isRecording) {
      stopRecording();
      return;
    }
    clearBlobUrl();
    startRecording();
  };

  const handleSendRecording = async () => {
    if (!mediaBlobUrl) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      if (onSendAudio) {
        const file = await webmToWavFile(mediaBlobUrl);
        await onSendAudio(file);
        setNotice("Audio submitted successfully!");
        clearBlobUrl();
      } else {
        const res = await audioSubmitFromUrl(mediaBlobUrl);
        const transcript = extractTranscript(res?.data).trim();
        if (!transcript) {
          setError("No transcript detected from this recording.");
          return;
        }
        onTranscript?.(transcript);
        setNotice("Transcript inserted from recording.");
        clearBlobUrl();
      }
    } catch (exc) {
      console.error("Audio processing failed:", exc);
      setError("Could not process audio. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`rounded-[16px] border-2 p-3.5 transition-colors duration-200 ${
        isRecording
          ? "border-[#38BDF8] bg-[#EFF6FF] shadow-[0_3px_0_#BAE6FD]"
          : "border-[#E2E8F0] bg-white shadow-[0_3px_0_#E2E8F0]"
      }`}
    >
      {/* Sound wave visualizer */}
      <div className="mb-3 overflow-hidden rounded-[12px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5">
        <VoiceWaveAnimation
          isRecording={isRecording}
          barCount={52}
          height={56}
          activeColor="#2563EB"
          idleColor="#94A3B8"
        />
      </div>

      {/* Controls row */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleRecordToggle}
          disabled={disabled || submitting}
          className={`inline-flex h-9 items-center gap-2 px-3.5 text-xs ${
            isRecording
              ? "rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] font-bold text-white shadow-[0_4px_0_#B91C1C] transition-all hover:bg-[#EF4444] active:translate-y-[2px] active:shadow-[0_2px_0_#B91C1C]"
              : "duo-btn-primary"
          } disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100`}
        >
          {isRecording && (
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          )}
          {isRecording ? "Stop" : "Record"}
        </button>

        <button
          type="button"
          onClick={handleSendRecording}
          disabled={disabled || !canSubmitRecording}
          className="duo-btn-secondary inline-flex h-9 items-center px-3.5 text-xs disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
        >
          {onSendAudio ? "Send Voice" : "Use Recording"}
        </button>

        <span
          className={`ml-auto inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 text-xs font-bold tabular-nums ${
            isRecording
              ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
          }`}
        >
          {isRecording && (
            <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626] animate-pulse" />
          )}
          <span>{statusText}</span>
          {isRecording && (
            <span className="font-extrabold tabular-nums">
              {formatSeconds(seconds)}
            </span>
          )}
        </span>
      </div>

      {mediaBlobUrl && (
        <audio controls src={mediaBlobUrl} className="mt-3 h-9 w-full" />
      )}

      {error && <p className="mt-2 text-xs font-semibold text-[#B91C1C]">{error}</p>}
      {notice && <p className="mt-2 text-xs font-semibold text-[#15803D]">{notice}</p>}
    </div>
  );
}
