"use client";

import { useEffect, useRef, useState } from "react";

type Status = "idle" | "acquiring" | "recording" | "stopping" | "stopped";
type Session = { stream?: MediaStream; recorder?: MediaRecorder };

function stopTracks(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function disposeSession(session: Session | null) {
  const recorder = session?.recorder;
  try {
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") recorder.stop();
    }
  } finally {
    stopTracks(session?.stream);
  }
}

export function useScopedAudioRecorder(audio: true | MediaTrackConstraints, enabled = true) {
  const [status, setStatus] = useState<Status>("idle");
  const [mediaBlobUrl, setUrl] = useState<string>();
  const [recorderError, setRecorderError] = useState("");
  const active = useRef<Session | null>(null);
  const url = useRef<string | undefined>(undefined);
  // This ref owns the URL even when the async stop event outlives a render.
  const releaseUrl = () => {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = undefined;
  };
  const clearBlobUrl = () => {
    releaseUrl();
    setUrl(undefined);
    setStatus((previous) => previous === "stopped" ? "idle" : previous);
  };

  useEffect(() => {
    if (enabled || !active.current) return;
    const session = active.current;
    active.current = null;
    disposeSession(session);
    setStatus("idle");
  }, [enabled]);

  useEffect(() => () => {
    const session = active.current;
    active.current = null;
    disposeSession(session);
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = undefined;
  }, []);

  async function startRecording() {
    if (!enabled || active.current) return;
    const session: Session = {};
    active.current = session;
    setRecorderError("");
    setStatus("acquiring");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio });
      if (active.current !== session) {
        stopTracks(stream);
        return;
      }
      session.stream = stream;
      const recorder = new MediaRecorder(stream);
      session.recorder = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        stopTracks(stream);
        if (active.current !== session) return;
        active.current = null;
        setStatus("idle");
        if (!chunks.length) {
          setRecorderError("No audio data captured. Please record again.");
          return;
        }
        releaseUrl();
        const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0].type });
        url.current = URL.createObjectURL(blob);
        setUrl(url.current);
        setStatus("stopped");
      };
      recorder.onerror = () => {
        if (active.current !== session) return;
        active.current = null;
        stopTracks(stream);
        setStatus("idle");
        setRecorderError("Could not record audio. Check microphone access and retry.");
      };
      recorder.start();
      setStatus("recording");
    } catch {
      stopTracks(session.stream);
      if (active.current !== session) return;
      active.current = null;
      setStatus("idle");
      setRecorderError("Could not start recording. Check microphone access and retry.");
    }
  }

  function stopRecording() {
    const session = active.current;
    const recorder = session?.recorder;
    if (!recorder || recorder.state === "inactive") return;
    setStatus("stopping");
    try {
      recorder.stop();
    } finally {
      stopTracks(session?.stream);
    }
  }

  return { status, startRecording, stopRecording, mediaBlobUrl, clearBlobUrl, recorderError };
}
