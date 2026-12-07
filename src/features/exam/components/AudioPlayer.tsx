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

const PLAYBACK_RATES = [0.75, 1, 1.25] as const;

function AudioPlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState<number>(1);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    setDuration(0);
    setAudioError(null);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
      el.playbackRate = rate;
      el.muted = muted;
      el.volume = volume;
      if (currentActiveAudio === el) currentActiveAudio = null;
    }
    return () => {
      if (el && currentActiveAudio === el) {
        currentActiveAudio = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, [rate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = muted;
      audioRef.current.volume = volume;
    }
  }, [muted, volume]);

  const startPlayback = (el: HTMLAudioElement) => {
    setAudioError(null);
    pauseOtherAudio(el);
    el.playbackRate = rate;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch((err: unknown) => {
        setPlaying(false);
        const name =
          err && typeof err === "object" && "name" in err
            ? String((err as { name?: unknown }).name)
            : "";
        if (name !== "AbortError") {
          setAudioError("Playback could not start. Please try again.");
        }
      });
    }
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      startPlayback(el);
    }
  };

  const onSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = audioRef.current;
    if (!el) return;
    const v = Number(e.target.value);
    el.currentTime = v;
    setProgress(v);
  };

  const skipBy = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    const effectiveDuration =
      duration > 0
        ? duration
        : Number.isFinite(el.duration) && el.duration > 0
          ? el.duration
          : 0;
    if (effectiveDuration <= 0) return;
    const target = Math.min(effectiveDuration, Math.max(0, el.currentTime + delta));
    el.currentTime = target;
    setProgress(target);
  };

  const replay = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setProgress(0);
    startPlayback(el);
  };

  const cycleRate = () => {
    setRate((prev) => {
      const idx = PLAYBACK_RATES.indexOf(prev as (typeof PLAYBACK_RATES)[number]);
      return PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    });
  };

  const toggleMute = () => {
    const el = audioRef.current;
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (el) {
      el.muted = nextMuted;
      if (!nextMuted && volume === 0) {
        setVolume(1);
        el.volume = 1;
      }
    } else if (!nextMuted && volume === 0) {
      setVolume(1);
    }
  };

  const onVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVol = Math.min(1, Math.max(0, Number(e.target.value)));
    setVolume(nextVol);
    const nextMuted = nextVol === 0;
    setMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.volume = nextVol;
      audioRef.current.muted = nextMuted;
    }
  };

  const retryAudio = () => {
    setAudioError(null);
    setPlaying(false);
    audioRef.current?.load();
  };

  const pct = duration > 0 ? Math.min(100, Math.max(0, (progress / duration) * 100)) : 0;
  const controlBtnClass =
    "inline-flex h-9 shrink-0 items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-white px-2.5 font-sans text-xs font-bold leading-none text-[#334155] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6] focus-visible:ring-offset-1";

  return (
    <div className="duo-card p-3.5 sm:p-4">
      <audio
        ref={audioRef}
        src={src}
        onPlay={() => {
          const el = audioRef.current;
          if (el) {
            pauseOtherAudio(el);
            el.playbackRate = rate;
          }
          setPlaying(true);
          setAudioError(null);
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={() => audioRef.current && setProgress(audioRef.current.currentTime)}
        onLoadedMetadata={() => {
          const el = audioRef.current;
          if (!el) return;
          setDuration(Number.isFinite(el.duration) ? el.duration : 0);
          el.playbackRate = rate;
          el.muted = muted;
          el.volume = volume;
          setAudioError(null);
        }}
        onCanPlay={() => setAudioError(null)}
        onError={() => {
          setPlaying(false);
          setAudioError("Could not load this audio recording.");
        }}
        onEnded={() => setPlaying(false)}
        preload="metadata"
      />

      {/* Row 1: Play/Pause + scrubber + timestamps */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause" : "Play"}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8] transition-all hover:bg-[#3B82F6] active:translate-y-[2px] active:shadow-[0_1px_0_#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6] focus-visible:ring-offset-2"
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
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#2563EB] bg-white shadow-[0_2px_4px_rgba(15,23,42,0.18)] transition-[left] duration-75"
              style={{ left: `clamp(8px, ${pct}%, calc(100% - 8px))` }}
            />
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={progress}
              onChange={onSeek}
              aria-label="Audio progress"
              className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
            />
          </div>
          <div className="mt-1 flex items-center justify-between font-sans text-xs font-bold tabular-nums text-[#64748B]">
            <span>{formatTime(progress)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      </div>

      {/* Row 2: Skip, Replay, Speed, Mute & Desktop Volume */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => skipBy(-10)}
            aria-label="Rewind 10 seconds"
            title="Rewind 10 seconds"
            className={`${controlBtnClass} tabular-nums`}
          >
            -10s
          </button>
          <button
            type="button"
            onClick={() => skipBy(10)}
            aria-label="Forward 10 seconds"
            title="Forward 10 seconds"
            className={`${controlBtnClass} tabular-nums`}
          >
            +10s
          </button>
          <button
            type="button"
            onClick={replay}
            aria-label="Replay audio"
            title="Replay audio"
            className={`${controlBtnClass} gap-1.5`}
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
            <span>Replay</span>
          </button>
          <button
            type="button"
            onClick={cycleRate}
            aria-label={`Playback speed ${rate}x`}
            title={`Playback speed ${rate}x (click to change)`}
            className={`inline-flex h-9 min-w-[50px] shrink-0 items-center justify-center rounded-[12px] border-2 px-2.5 font-sans text-xs font-bold leading-none tabular-nums transition-all active:translate-y-[1px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6] focus-visible:ring-offset-1 ${
              rate !== 1
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD]"
            }`}
          >
            {rate}x
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute audio" : "Mute audio"}
            aria-pressed={muted}
            title={muted ? "Unmute audio" : "Mute audio"}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-2 transition-all active:translate-y-[1px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6] focus-visible:ring-offset-1 ${
              muted
                ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_2px_0_#FECDD3]"
                : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_2px_0_#BAE6FD]"
            }`}
          >
            {muted ? (
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17.25 9.75L19.5 12m0 0l2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"
                />
              </svg>
            ) : (
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"
                />
              </svg>
            )}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={onVolumeChange}
            aria-label="Audio volume"
            className="hidden sm:block h-1.5 w-20 cursor-pointer accent-[#2563EB]"
          />
        </div>
      </div>

      {audioError && (
        <div
          role="alert"
          className="mt-2.5 flex items-center justify-between gap-2 rounded-[12px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
        >
          <span className="min-w-0 leading-snug">{audioError}</span>
          <button
            type="button"
            onClick={retryAudio}
            className="inline-flex h-7 shrink-0 items-center justify-center rounded-[8px] border border-[#FCA5A5] bg-white px-2.5 text-xs font-bold text-[#B91C1C] transition-colors hover:bg-[#FFE4E6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444]"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
