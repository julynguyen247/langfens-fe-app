"use client";

import { useMemo } from "react";
import { ActivityCalendar } from "@/components/ui/ActivityCalendar";
import { QuestionTypeBars } from "./QuestionTypeBars";
import {
  isoToLocalDateKey,
  type ActivityDay,
  type QuestionTypeAccuracy,
  type StrengthsWeaknesses,
} from "../_lib/utils";
import { CARD_CLASS } from "../_lib/presentation";

export function TwoColPerformance({
  strengths,
  activity,
}: {
  strengths: StrengthsWeaknesses;
  activity: ActivityDay[];
}) {
  const items = useMemo(() => {
    const seen = new Set<string>();
    const combined: QuestionTypeAccuracy[] = [];
    for (const item of [...strengths.strengths, ...strengths.weaknesses]) {
      const key = `${(item.skill ?? "").toUpperCase()}|${item.type.toUpperCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    return combined;
  }, [strengths]);

  // Group any ISO timestamps by local calendar date so Activity Heatmap matches StreakCalendar & History.
  const localActivity = useMemo(() => {
    const byLocalDate = new Map<string, number>();
    for (const day of activity) {
      const key = isoToLocalDateKey(day.date);
      if (!key) continue;
      byLocalDate.set(key, (byLocalDate.get(key) ?? 0) + day.count);
    }
    return Array.from(byLocalDate.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [activity]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className={CARD_CLASS}>
        <div className="mb-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            Question type performance
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Question accuracy and diagnostic mastery, grouped by skill.
          </p>
        </div>
        <QuestionTypeBars items={items} />
      </section>

      <section className={CARD_CLASS}>
        <div className="mb-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            Activity heatmap
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Your daily practice activity.
          </p>
        </div>
        <ActivityCalendar compact={false} days={localActivity} />
        <div className="flex items-center gap-2 mt-4 text-xs font-semibold text-[#64748B]">
          <span>Less</span>
          {[
            "bg-[#E2E8F0]",
            "bg-[#DCFCE7]",
            "bg-[#BBF7D0]",
            "bg-[#86EFAC]",
            "bg-[#4ADE80]",
            "bg-[#58CC02]",
          ].map((swatch) => (
            <span
              key={swatch}
              className={`w-3.5 h-3.5 rounded-[4px] ${swatch}`}
            />
          ))}
          <span>More</span>
        </div>
      </section>
    </div>
  );
}
