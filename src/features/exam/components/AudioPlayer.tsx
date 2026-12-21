"use client";

import React, { useEffect, useRef, useState } from "react";
import { isYouTubeUrl, getYouTubeId } from "@/lib/youtube";

interface YouTubePlayerProps {
  src: string;
}

function formatTime(sec: number) {
  if (!sec || Number.isNaN(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function YouTubePlayer({ src }: YouTubePlayerProps) {
  if (!src) {
    return (
      <div className="rounded-[16px] border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center">
        <p className="text-sm font-semibold text-[#64748B]">
          Audio is currently unavailable for this section.
        </p>
      </div>
    );
  }

  if (isYouTubeUrl(src)) {
    const id = getYouTubeId(src);
    if (!id) {
      return (
        <div className="rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-4 text-sm font-bold text-[#B91C1C] shadow-[0_3px_0_#FECDD3]">
          This audio recording could not be loaded.
        </div>
      );
    }
    const embed = `https://www.youtube.com/embed/${id}?controls=1&rel=0&modestbranding=1&playsinline=1`;
    return (
      <div className="aspect-video overflow-hidden rounded-[16px] border-2 border-[#E2E8F0] bg-[#F1F5F9] shadow-[0_4px_0_#E2E8F0]">
        <iframe
          src={embed}
          title="Listening Audio"
          className="h-full w-full"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  return <AudioPlayer src={src} />;
}

let currentActiveAudio: HTMLAudioElement | null = null;

function pauseOtherAudio(current: HTMLAudioElement) {
  if (currentActiveAudio && currentActiveAudio !== current) {
    try {
      currentActiveAudio.pause();
    } catch {
      // ignore pause errors
    }
  }
  if (typeof document !== "undefined") {
    document.querySelectorAll("audio").forEach((el) => {
      if (el !== current && !el.paused) {
        try {
          el.pause();
        } catch {
          // ignore
        }
      }
    });
  }
  currentActiveAudio = current;
}

function AudioPlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    setDuration(0);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
      if (currentActiveAudio === el) currentActiveAudio = null;
    }
    return () => {
      if (el && currentActiveAudio === el) {
        currentActiveAudio = null;
      }
    };
  }, [src]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      pauseOtherAudio(el);
      el.play().catch(() => {});
      setPlaying(true);
    }
  };

  const onSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = audioRef.current;
    if (!el) return;
    const v = Number(e.target.value);
    el.currentTime = v;
    setProgress(v);
  };

  const replay = () => {
    const el = audioRef.current;
    if (!el) return;
    pauseOtherAudio(el);
    el.currentTime = 0;
    el.play().catch(() => {});
    setPlaying(true);
  };

  const pct = duration > 0 ? Math.min(100, Math.max(0, (progress / duration) * 100)) : 0;

  return (
    <div className="duo-card p-3.5 sm:p-4">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => {
          if (audioRef.current) pauseOtherAudio(audioRef.current);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={() => audioRef.current && setProgress(audioRef.current.currentTime)}
        onLoadedMetadata={() => audioRef.current && setDuration(audioRef.current.duration || 0)}
        onEnded={() => setPlaying(false)}
        preload="metadata"
      />
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause" : "Play"}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8] transition-all hover:bg-[#3B82F6] active:translate-y-[2px] active:shadow-[0_1px_0_#1D4ED8]"
        >
          {playing ? (
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg
              className="h-5 w-5 translate-x-[1px]"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 5.14v13.72a1 1 0 001.52.85l10.6-6.86a1 1 0 000-1.7L9.52 4.29A1 1 0 008 5.14z" />
            </svg>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-5 items-center rounded-full focus-within:ring-2 focus-within:ring-[#1CB0F6] focus-within:ring-offset-1">
            <div className="relative h-3 w-full overflow-hidden rounded-full border border-[#CBD5E1] bg-[#E2E8F0]">
              <div
                className="duo-progress-shine h-full rounded-full bg-gradient-to-r from-[#1CB0F6] to-[#2563EB] transition-[width] duration-75"
                style={{ width: `${pct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={progress}
              onChange={onSeek}
              aria-label="Audio progress"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
          <div className="mt-1 flex items-center justify-between font-sans text-xs font-bold tabular-nums text-[#64748B]">
            <span>{formatTime(progress)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={replay}
          aria-label="Replay audio"
          className="duo-btn-secondary hidden h-9 shrink-0 items-center gap-1.5 px-3.5 font-sans text-xs sm:inline-flex"
        >
          <svg
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.1}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
            />
          </svg>
          Replay
        </button>
      </div>
    </div>
  );
}
