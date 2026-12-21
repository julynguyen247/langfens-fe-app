"use client";

import { audioSubmitFromUrl } from "@/services/speaking";
import {
  AudioValidationError,
  MAX_AUDIO_BYTES,
  validateAudioBlob,
  webmToWavFile,
} from "@/utils/audio";
import { isAxiosError } from "axios";
import { useEffect, useMemo, useRef, useState } from "react";
import { useScopedAudioRecorder } from "./useScopedAudioRecorder";
import VoiceWaveAnimation from "@/components/VoiceWaveAnimation";

type AudioRecorderBarProps = {
  disabled?: boolean;
  onTranscript?: (transcript: string) => void;
  onSendAudio?: (audioFile: File) => Promise<void>;
  deviceId?: string;
  maxDurationSeconds?: number;
  submitLabel?: string;
  disabledStatusText?: string;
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

function extractTranscript(data: unknown): string {
  const obj = data as Record<string, unknown> | undefined;
  const payload = (obj?.data as Record<string, unknown> | undefined) ?? obj;
  return String(
    payload?.transcriptRaw ??
      payload?.transcriptNormalized ??
      payload?.transcript ??
      payload?.text ??
      ""
  );
}

function describeUploadFailure(exc: unknown): string {
  if (exc instanceof AudioValidationError) {
    return exc.message;
  }
  if (isAxiosError(exc)) {
    const status = exc.response?.status;
    if (status === 413) {
      return "Recording exceeds the 25 MiB upload limit. Your recording is preserved — try recording a shorter clip.";
    }
    if (status === 422) {
      const detail = (exc.response?.data as { detail?: string })?.detail;
      return detail || "Audio could not be decoded. Your recording is preserved — please retry or re-record.";
    }
    if (status === 503 || status === 502 || status === 504 || !exc.response) {
      return "Speech service is temporarily unavailable (503). Your recording is preserved — click Send to retry.";
    }
    const detail = (exc.response?.data as { detail?: string; message?: string })?.detail ??
      (exc.response?.data as { message?: string })?.message;
    if (typeof detail === "string" && detail.trim()) {
      return `${detail} (Your recording is preserved for retry.)`;
    }
  }
  return "Could not process audio. Your recording is preserved — please retry.";
}

export default function AudioRecorderBar({
  disabled = false,
  onTranscript,
  onSendAudio,
  deviceId,
  maxDurationSeconds = 180,
  submitLabel = "Send Voice",
  disabledStatusText,
}: AudioRecorderBarProps) {
  const [seconds, setSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const submittingRef = useRef(false);

  const audioConstraint = useMemo<true | MediaTrackConstraints>(
    () => (deviceId ? { deviceId: { exact: deviceId } } : true),
    [deviceId]
  );

  const {
    status,
    startRecording,
    stopRecording,
    mediaBlobUrl,
    clearBlobUrl,
    recorderError,
  } = useScopedAudioRecorder(audioConstraint, !disabled);

  const isRecording = status === "recording";
  const canSubmitRecording =
    Boolean(mediaBlobUrl) && !isRecording && !submitting;
  const statusText = useMemo(() => {
    if (submitting)
      return onSendAudio ? "Processing audio..." : "Transcribing...";
    if (status === "acquiring") return "Requesting microphone…";
    if (status === "stopping") return "Preparing recording…";
    if (isRecording) return "Recording";
    if (mediaBlobUrl) return "Recorded";
    if (disabled && disabledStatusText) return disabledStatusText;
    return "Ready";
  }, [
    disabled,
    disabledStatusText,
    isRecording,
    mediaBlobUrl,
    onSendAudio,
    status,
    submitting,
  ]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      setSeconds((current) => current + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    if (isRecording && maxDurationSeconds > 0 && seconds >= maxDurationSeconds) {
      stopRecording();
    }
  }, [isRecording, seconds, maxDurationSeconds, stopRecording]);

  useEffect(() => {
    if (!isRecording) {
      setSeconds(0);
    }
  }, [isRecording]);

  const handleRecordToggle = () => {
    if (submittingRef.current) return;
    setError("");
    setNotice("");
    if (isRecording) {
      stopRecording();
      return;
    }
    clearBlobUrl();
    void startRecording();
  };

  const handleSendRecording = async () => {
    if (!mediaBlobUrl || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    setNotice("");
    try {
      if (onSendAudio) {
        const file = await webmToWavFile(mediaBlobUrl);
        validateAudioBlob(file, MAX_AUDIO_BYTES);
        await onSendAudio(file);
        setNotice("Audio submitted successfully!");
        clearBlobUrl();
      } else {
        const res = await audioSubmitFromUrl(mediaBlobUrl);
        const transcript = extractTranscript(res?.data).trim();
        if (!transcript) {
          // Preserve mediaBlobUrl so user can listen or retry!
          setError(
            "No transcript detected from this recording. Your recording is preserved — listen below or retry."
          );
          return;
        }
        onTranscript?.(transcript);
        setNotice("Transcript inserted from recording.");
        clearBlobUrl();
      }
    } catch (exc) {
      // NEVER delete mediaBlobUrl or clear user's recording on API/validation failure!
      setError(describeUploadFailure(exc));
    } finally {
      submittingRef.current = false;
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

      {recorderError && <p role="alert" className="mb-2 text-xs text-red-700">{recorderError}</p>}

      {/* Controls row */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleRecordToggle}
          disabled={disabled || submitting || status === "acquiring" || status === "stopping"}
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
          onClick={() => void handleSendRecording()}
          disabled={disabled || !canSubmitRecording}
          className="duo-btn-secondary inline-flex h-9 items-center px-3.5 text-xs disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100"
        >
          {submitting
            ? "Sending…"
            : onSendAudio
            ? error && mediaBlobUrl
              ? `Retry ${submitLabel}`
              : submitLabel
            : "Use Recording"}
        </button>

        {mediaBlobUrl && !isRecording && !submitting && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              clearBlobUrl();
            }}
            className="inline-flex h-9 items-center rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
          >
            Discard
          </button>
        )}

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

      {error && (
        <p role="alert" className="mt-2 text-xs font-semibold text-[#B91C1C]">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-2 text-xs font-semibold text-[#15803D]">
          {notice}
        </p>
      )}
    </div>
  );
}
