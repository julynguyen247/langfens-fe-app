"use client";

import { BandRuler } from "@/components/ui/BandRuler";
import { formatBand, type PredictedBandData } from "../_lib/utils";
import { CARD_CLASS } from "../_lib/presentation";

export function HeaderBand({
  predicted,
  streak,
}: {
  predicted: PredictedBandData | null;
  streak: number | null;
}) {
  const predictedBand = predicted?.overallBand ?? null;
  const confidence = predicted?.confidence ?? "";
  const sampleSize = predicted?.sampleSize ?? null;
  const confidenceStyle = confidenceTone(confidence);

  return (
    <section className={CARD_CLASS}>
      <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-8">
        <div className="lg:flex-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Performance Analytics
          </h1>
          <p className="mt-1 text-sm font-normal text-[#64748B]">
            Track every skill, every attempt, and every band score.
          </p>
          {streak != null && streak > 0 && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] px-3 py-0.5 text-xs font-bold text-[#B45309] shadow-[0_2px_0_#FDE68A]">
              <span className="tabular-nums">{streak}</span>
              <span>day streak · keep going</span>
            </div>
          )}
        </div>

        <div className="lg:w-[440px] flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs font-semibold text-[#64748B]">
              Predicted band (IELTS 1.0–9.0)
            </p>
            <div className="flex items-center gap-2">
              {confidence && (
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold border-2 ${confidenceStyle}`}
                >
                  {confidence}
                </span>
              )}
              <p className="text-sm font-semibold tabular-nums text-[#0F172A]">
                {predictedBand != null
                  ? `Band ${formatBand(predictedBand)}`
                  : "No prediction yet"}
              </p>
            </div>
          </div>
          <BandRuler predictedBand={predictedBand} />
          {sampleSize != null && sampleSize > 0 && (
            <p className="text-xs tabular-nums text-[#64748B] mt-0.5">
              Based on {sampleSize} recent {sampleSize === 1 ? "attempt" : "attempts"}.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function confidenceTone(confidence: string): string {
  const c = confidence.toLowerCase();
  if (c === "high") {
    return "text-[#15803D] border-[#86EFAC] bg-[#F0FDF4]";
  }
  if (c === "medium") {
    return "text-[#B45309] border-[#FCD34D] bg-[#FFFBEB]";
  }
  if (c === "low") {
    return "text-[#B45309] border-[#FCD34D] bg-[#FFFBEB]";
  }
  return "text-[#64748B] border-[#E2E8F0] bg-[#F8FAFC]";
}
