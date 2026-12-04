"use client";

// Band scale 1.0–9.0 with a marker at the predicted band.
// ~40px tall, tick every 0.5.

import type { CSSProperties } from "react";

export interface BandRulerProps {
  /** Predicted band, e.g. 7.5. When null/undefined the marker is hidden. */
  predictedBand?: number | null;
  /** Optional inline style override for the wrapper. */
  style?: CSSProperties;
}

const MIN = 1.0;
const MAX = 9.0;
const STEP = 0.5;

export function BandRuler({
  predictedBand,
  style,
}: BandRulerProps) {
  const ticks: number[] = [];
  for (let v = MIN; v <= MAX + 0.0001; v += STEP) {
    ticks.push(Math.round(v * 10) / 10);
  }

  const pctFor = (band: number) => {
    const clamped = Math.max(MIN, Math.min(MAX, band));
    return ((clamped - MIN) / (MAX - MIN)) * 100;
  };

  const hasMarker =
    typeof predictedBand === "number" && !Number.isNaN(predictedBand);
  const markerPct = hasMarker ? pctFor(predictedBand as number) : 0;

  return (
    <div
      className="w-full select-none px-2 pt-3 pb-1"
      style={style}
      role="img"
      aria-label={
        hasMarker
          ? `IELTS band scale 1.0 to 9.0, predicted band ${(predictedBand as number).toFixed(1)}`
          : "IELTS band scale 1.0 to 9.0"
      }
    >
      <div className="relative h-9 w-full">
        {/* Track */}
        <div className="absolute inset-x-0 top-[10px] h-2.5 rounded-full border border-[#CBD5E1] bg-[#E2E8F0]" />

        {/* Filled progress up to predicted band */}
        {hasMarker && (
          <div
            className="absolute left-0 top-[10px] h-2.5 rounded-full bg-[#58CC02] duo-progress-shine"
            style={{ width: `${markerPct}%` }}
          />
        )}

        {/* Ticks & major integer labels */}
        {ticks.map((tick) => {
          const pct = pctFor(tick);
          const isMajor = tick % 1 === 0;
          return (
            <div
              key={tick}
              className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
              style={{ left: `${pct}%` }}
            >
              <span
                className={
                  isMajor
                    ? "mt-[9px] h-2.5 w-px bg-[#64748B]"
                    : "mt-[11px] h-1.5 w-px bg-[#94A3B8]"
                }
              />
              {isMajor && (
                <span className="mt-1.5 text-[11px] leading-none font-medium tabular-nums text-[#64748B]">
                  {tick.toFixed(1)}
                </span>
              )}
            </div>
          );
        })}

        {/* Predicted band marker */}
        {hasMarker && (
          <div
            className="absolute top-0 -translate-x-1/2 flex flex-col items-center pointer-events-none"
            style={{ left: `${markerPct}%` }}
          >
            <span className="mt-[6px] h-4 w-4 rounded-full border-2 border-[#46A302] bg-[#58CC02] ring-2 ring-white shadow-[0_2px_0_#46A302]" />
          </div>
        )}
      </div>
    </div>
  );
}

export default BandRuler;
