"use client";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { getAttemptDeadline } from "@/features/exam/deadline";

interface TimerDisplayProps {
  startedAt?: string | Date;
  durationSec?: number;
  timeLeft?: number;
  onTimeUp?: () => void;
}

export default function TimerDisplay({
  startedAt,
  durationSec = 40 * 60,
  timeLeft,
  onTimeUp,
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
    // Initial calculation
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

  if (seconds === null) return null;

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  // Color thresholds
  const isWarning = seconds <= 5 * 60; // < 5 min = blue warning
  const isCritical = seconds <= 60; // < 1 min = red + pulse

  let colorClass = "border-[var(--border)] bg-white text-[var(--foreground)]";
  if (isCritical) {
    colorClass = "border-red-300 bg-red-50 text-red-700 animate-pulse";
  } else if (isWarning) {
    colorClass = "border-blue-400 bg-blue-100 text-blue-800";
  }

  return (
    <div
      className={`flex items-center gap-2 px-3 py-1 rounded-lg border-[2px] ${colorClass} transition-colors duration-500`}
    >
      <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>Time</span>
      <span className="font-semibold tabular-nums">
        {mm}:{ss}
      </span>
    </div>
  );
}
