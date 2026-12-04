"use client";

import { ActivityCalendar } from "@/components/ui/ActivityCalendar";
import { QuestionTypeBars } from "./QuestionTypeBars";
import { type ActivityDay, type StrengthsWeaknesses } from "../_lib/utils";
import { CARD_CLASS } from "../_lib/presentation";

export function TwoColPerformance({
  strengths,
  activity,
}: {
  strengths: StrengthsWeaknesses;
  activity: ActivityDay[];
}) {
  const items = [...strengths.strengths, ...strengths.weaknesses];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className={CARD_CLASS}>
        <div className="mb-4">
          <h2 className="text-base font-bold text-[#0F172A]">
            Question type performance
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Accuracy by question type, grouped by skill.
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
        <ActivityCalendar compact={false} days={activity} />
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
