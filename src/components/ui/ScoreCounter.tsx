'use client';

import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

interface ScoreCounterProps {
  value: number;
  duration?: number; // seconds, default 1.5
  decimals?: number; // decimal places, default 1
  className?: string;
}

export function ScoreCounter({ value, duration = 1.5, decimals = 1, className = '' }: ScoreCounterProps) {
  const prefersReducedMotion = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const targetText = safeValue.toFixed(decimals);
  const [displayValue, setDisplayValue] = useState(targetText);

  useEffect(() => {
    const durationMs = Math.max(0, duration * 1000);
    if (prefersReducedMotion || durationMs === 0 || safeValue === 0) {
      setDisplayValue(targetText);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      if (cancelled) return;
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Ease-out cubic for smooth score reveal
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = safeValue * eased;
      setDisplayValue(progress >= 1 ? targetText : current.toFixed(decimals));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    // Guarantee final value even if rAF is throttled in a background tab
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) setDisplayValue(targetText);
    }, durationMs + 150);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
    };
  }, [safeValue, targetText, duration, decimals, prefersReducedMotion]);

  return (
    <span className={`font-sans tabular-nums ${className}`}>
      {displayValue}
    </span>
  );
}
