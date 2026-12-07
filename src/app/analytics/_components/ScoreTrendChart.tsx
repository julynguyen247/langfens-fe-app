"use client";

import { useEffect, useRef, useState } from "react";
import {
  SKILL_LABEL,
  smoothPath,
} from "@/lib/attemptDisplay";
import type { TrendSkillKey } from "../_lib/utils";

export interface TrendSeries {
  skill: TrendSkillKey;
  /** ISO date strings ("YYYY-MM-DD" or full ISO). Order ascending. */
  points: Array<{ date: string; avgScore: number; testCount?: number }>;
}

export interface ScoreTrendChartProps {
  series: TrendSeries[];
  height?: number;
  yMin?: number;
  yMax?: number;
  yLabel?: string;
  formatHoverValue?: (value: number) => string;
}

const SERIES_COLORS: Record<TrendSkillKey, string> = {
  overall: "#2563EB",
  reading: "#2563EB",
  listening: "#0D9488",
  writing: "#D97706",
  speaking: "#7C3AED",
};

const SERIES_LABEL: Record<TrendSkillKey, string> = {
  overall: "Overall",
  ...SKILL_LABEL,
};

interface HoverState {
  x: number;
  y: number;
  date: string;
  values: Record<TrendSkillKey, number | null>;
}

export function ScoreTrendChart({
  series,
  height = 170,
  yMin = 0,
  yMax = 100,
  yLabel = "%",
  formatHoverValue,
}: ScoreTrendChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(600);
  const [hover, setHover] = useState<HoverState | null>(null);
  const [pinned, setPinned] = useState<HoverState | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const next = Math.max(280, Math.round(el.getBoundingClientRect().width));
      setChartWidth((prev) => (prev === next ? prev : next));
    };

    update();
    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) {
        const next = Math.max(280, Math.round(w));
        setChartWidth((prev) => (prev === next ? prev : next));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setPinned(null);
  }, [chartWidth]);

  const padTop = 14;
  const padBottom = 28;
  const padLeft = 40;
  const padRight = 16;
  const plotW = Math.max(1, chartWidth - padLeft - padRight);
  const plotH = Math.max(1, height - padTop - padBottom);
  const yRange = yMax - yMin;

  const allDates: string[] = [];
  {
    const set = new Set<string>();
    for (const s of series) {
      for (const p of s.points) set.add(p.date);
    }
    set.forEach((d) => allDates.push(d));
    allDates.sort();
  }

  if (allDates.length === 0) {
    return (
      <div className="flex items-center justify-center h-20 text-sm text-[#64748B]">
        No trend data yet.
      </div>
    );
  }

  const xFor = (date: string): number => {
    if (allDates.length === 1) return padLeft + plotW / 2;
    const idx = allDates.indexOf(date);
    const ratio = idx / (allDates.length - 1);
    return padLeft + ratio * plotW;
  };

  const yFor = (value: number): number => {
    const clamped = Math.max(yMin, Math.min(yMax, value));
    const ratio = (clamped - yMin) / yRange;
    return padTop + plotH - ratio * plotH;
  };

  const renderedSeries = series
    .filter((s) => s.points.length > 0)
    .map((s) => {
      const coords = s.points.map((p) => ({
        x: xFor(p.date),
        y: yFor(p.avgScore),
        date: p.date,
        avg: p.avgScore,
        skill: s.skill,
      }));
      const d = smoothPath(coords.map((c) => ({ x: c.x, y: c.y })));
      return { skill: s.skill, d, coords, color: SERIES_COLORS[s.skill] };
    });

  const tickStep = yMax === 9 ? 3 : 25;
  const yTicks: number[] = [];
  for (let v = yMin; v <= yMax + 0.0001; v += tickStep) {
    yTicks.push(v);
  }

  const xTickIndices: number[] = [];
  const maxTicks = chartWidth < 420 ? 4 : 6;
  const tickCount = Math.min(maxTicks, allDates.length);
  for (let i = 0; i < tickCount; i++) {
    const idx = Math.round(
      (i * (allDates.length - 1)) / Math.max(1, tickCount - 1),
    );
    if (!xTickIndices.includes(idx)) xTickIndices.push(idx);
  }
  xTickIndices.sort((a, b) => a - b);

  function resolvePointFromClientX(
    svgEl: SVGSVGElement,
    clientX: number,
  ): HoverState | null {
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0 || allDates.length === 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * chartWidth;
    if (svgX < padLeft || svgX > chartWidth - padRight) {
      return null;
    }
    const ratio = (svgX - padLeft) / plotW;
    const idx =
      allDates.length === 1
        ? 0
        : Math.round(ratio * (allDates.length - 1));
    const clampedIdx = Math.max(0, Math.min(allDates.length - 1, idx));
    const date = allDates[clampedIdx];
    if (!date) return null;
    const xPx = xFor(date);
    const yPx = padTop + plotH / 2;
    const values: Record<TrendSkillKey, number | null> = {
      overall: null,
      reading: null,
      listening: null,
      writing: null,
      speaking: null,
    };
    for (const s of series) {
      const pt = s.points.find((p) => p.date === date);
      if (pt) values[s.skill] = pt.avgScore;
    }
    return { x: xPx, y: yPx, date, values };
  }

  function handleMove(e: React.MouseEvent<SVGSVGElement>) {
    setHover(resolvePointFromClientX(e.currentTarget, e.clientX));
  }

  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    const pt = resolvePointFromClientX(e.currentTarget, e.clientX);
    if (!pt || pinned?.date === pt.date) {
      setPinned(null);
      setHover(null);
      return;
    }
    setPinned(pt);
  }

  const validPinned =
    pinned && allDates.includes(pinned.date) ? pinned : null;
  const active = hover ?? validPinned;
  const activeRatio = active && chartWidth > 0 ? active.x / chartWidth : 0.5;
  const tooltipTransform =
    activeRatio < 0.28
      ? "translate(0%, calc(-100% - 10px))"
      : activeRatio > 0.72
        ? "translate(-100%, calc(-100% - 10px))"
        : "translate(-50%, calc(-100% - 10px))";

  const formatValue = (v: number): string => {
    if (formatHoverValue) return formatHoverValue(v);
    const decimals = yMax === 9 ? 1 : 0;
    return `${v.toFixed(decimals)}${yLabel}`;
  };

  return (
    <div className="w-full">
      <div ref={containerRef} className="relative w-full">
        <svg
          viewBox={`0 0 ${chartWidth} ${height}`}
          width="100%"
          height={height}
          onMouseMove={handleMove}
          onMouseLeave={() => setHover(null)}
          onClick={handleClick}
          aria-label="Score trend chart"
          role="img"
          className="block overflow-visible cursor-pointer"
        >
          {/* Y grid + labels */}
          {yTicks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={chartWidth - padRight}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 4"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize={11}
                  className="font-sans tabular-nums"
                  fill="#64748B"
                >
                  {tick.toFixed(0)}
                </text>
              </g>
            );
          })}

          {/* Series paths */}
          {renderedSeries.map((s) => (
            <g key={s.skill}>
              <path
                d={s.d}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {s.coords.map((c) => (
                <circle
                  key={`${c.date}-${s.skill}`}
                  cx={c.x}
                  cy={c.y}
                  r={3.5}
                  fill="#FFFFFF"
                  stroke={s.color}
                  strokeWidth={2}
                />
              ))}
            </g>
          ))}

          {/* X-axis labels */}
          {xTickIndices.map((i) => {
            const date = allDates[i];
            if (!date) return null;
            return (
              <text
                key={date}
                x={xFor(date)}
                y={height - 6}
                textAnchor="middle"
                fontSize={11}
                className="font-sans tabular-nums"
                fill="#64748B"
              >
                {formatShortDateLabel(date)}
              </text>
            );
          })}

          {/* Active crosshair */}
          {active && (
            <g>
              <line
                x1={active.x}
                x2={active.x}
                y1={padTop}
                y2={height - padBottom}
                stroke="#2563EB"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              {renderedSeries.map((s) => {
                const v = active.values[s.skill];
                if (v == null) return null;
                return (
                  <circle
                    key={`hover-${s.skill}`}
                    cx={active.x}
                    cy={yFor(v)}
                    r={4.5}
                    fill="#FFFFFF"
                    stroke={s.color}
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          )}
        </svg>

        {active && (
          <div
            className="pointer-events-none absolute z-10"
            style={{
              left: `${(active.x / chartWidth) * 100}%`,
              top: `${(active.y / height) * 100}%`,
              transform: tooltipTransform,
            }}
          >
            <div className="bg-white text-[#0F172A] border-2 border-[#CBD5E1] text-xs font-sans tabular-nums rounded-[12px] px-3 py-2 shadow-[0_3px_0_#CBD5E1] whitespace-nowrap">
              <div className="font-bold mb-1">
                {formatShortDateLabel(active.date)}
              </div>
              {renderedSeries.map((s) => {
                const v = active.values[s.skill];
                if (v == null) return null;
                return (
                  <div key={s.skill} className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span>
                      {SERIES_LABEL[s.skill]}: {formatValue(v)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      {renderedSeries.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
          {renderedSeries.map((s) => (
            <div key={s.skill} className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span className="text-xs font-medium text-[#334155]">
                {SERIES_LABEL[s.skill]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatShortDateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const day = d.getDate().toString();
  const month = d.toLocaleString("en-US", { month: "short" });
  return `${day} ${month}`;
}
