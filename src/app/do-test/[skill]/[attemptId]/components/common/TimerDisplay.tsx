"use client";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { getAttemptDeadline } from "@/features/exam/deadline";

interface TimerDisplayProps {
  startedAt?: string | Date;
  durationSec?: number;
  timeLeft?: number;
  onTimeUp?: () => void;
  hidden?: boolean;
}

export default function TimerDisplay({
  startedAt,
  durationSec = 40 * 60,
  timeLeft,
  onTimeUp,
  hidden = false,
}: TimerDisplayProps) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const hasCalledTimeUp = useRef(false);

  const deadline = useMemo(() => {
    const started = startedAt instanceof Date ? startedAt.toISOString() : startedAt;
    return getAttemptDeadline(started, durationSec, timeLeft);
  }, [startedAt, durationSec, timeLeft]);

  const calculateTimeLeft = useCallback(() => {
    if (deadline === null) return null;
    return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  }, [deadline]);

  useEffect(() => {
    setSeconds(calculateTimeLeft());

    intervalRef.current = setInterval(() => {
      const remaining = calculateTimeLeft();
      setSeconds(remaining);

      if (remaining !== null && remaining <= 0 && !hasCalledTimeUp.current) {
        hasCalledTimeUp.current = true;
        clearInterval(intervalRef.current!);
        onTimeUp?.();
      }
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [calculateTimeLeft, onTimeUp]);

  if (seconds === null || hidden) return null;

  const hh = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const mm = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  const isCritical = seconds <= 60;
  const isRed = seconds <= 5 * 60;
  const isAmber = !isRed && seconds <= 10 * 60;

  const pillClass = isRed
    ? `border-[#FCA5A5] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_2px_0_#FECDD3] ${isCritical ? "animate-pulse" : ""}`
    : isAmber
      ? "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] shadow-[0_2px_0_#FDE68A]"
      : "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]";

  return (
    <div
      className={`inline-flex h-8 min-w-[108px] items-center justify-center gap-1.5 rounded-full border-2 px-3.5 text-[13.5px] font-bold leading-none tabular-nums transition-colors duration-300 ${pillClass}`}
      aria-label={`Time remaining ${hh}:${mm}:${ss}`}
    >
      <svg
        className="h-3.5 w-3.5 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2.1}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
      </svg>
      <span className="pt-[1px]">
        {hh}:{mm}:{ss}
      </span>
    </div>
  );
}
