"use client";

import { ScoreTrendChart } from "./ScoreTrendChart";
import {
  formatBand,
  scaledPercentToIeltsBand,
  type TrendSeries,
} from "../_lib/utils";
import { CARD_CLASS } from "../_lib/presentation";

export function ScoreTrendSection({ trend }: { trend: TrendSeries[] }) {
  return (
    <section className={CARD_CLASS}>
      <div className="flex items-baseline justify-between mb-3 flex-wrap gap-2">
        <h2 className="text-base font-bold text-[#0F172A]">
          Score trend — last 30 days
        </h2>
        <p className="text-xs text-[#64748B]">
          Hover or tap a point for daily values (percent and band).
        </p>
      </div>
      <ScoreTrendChart
        series={trend}
        yMin={0}
        yMax={100}
        yLabel="%"
        formatHoverValue={(v) => {
          const band = scaledPercentToIeltsBand(v);
          return `${v.toFixed(0)}% (Band ${formatBand(band)})`;
        }}
      />
    </section>
  );
}
