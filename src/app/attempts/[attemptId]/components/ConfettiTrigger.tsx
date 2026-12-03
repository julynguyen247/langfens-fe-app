"use client";

import { useEffect } from "react";

export function ConfettiTrigger({
  score,
  targetScore,
}: {
  score: number;
  targetScore: number;
}) {
  useEffect(() => {
    if (score >= targetScore) {
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      let cancelled = false;
      const timer = setTimeout(() => {
        void import("canvas-confetti")
          .then((mod) => {
            if (!cancelled) {
              mod.default({ particleCount: 100, spread: 70 });
            }
          })
          .catch(() => {});
      }, 1600);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
  }, [score, targetScore]);
  return null;
}
