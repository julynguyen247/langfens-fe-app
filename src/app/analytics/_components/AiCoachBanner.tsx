"use client";

import Link from "next/link";
import { normaliseSkill } from "@/lib/attemptDisplay";
import type { AiInsight, Recommendation } from "../_lib/utils";

export interface AiCoachBannerProps {
  recommendations: Recommendation[];
  insights: AiInsight[];
  insightsDegraded?: boolean;
  insightsLoading?: boolean;
  onRetryInsights?: () => void;
}

function buildRecommendationHref(rec: Recommendation): string {
  const skill = normaliseSkill(rec.category) ?? "reading";
  if (rec.examId) {
    return `/do-test/${skill}/start/${rec.examId}`;
  }
  return `/practice/${skill}`;
}

function isEnglishCopy(text: string | undefined): text is string {
  if (!text || !text.trim()) return false;
  // Filter out legacy Vietnamese backend recommendation strings.
  return !/[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i.test(
    text
  );
}

export function AiCoachBanner({
  recommendations,
  insights,
  insightsDegraded = false,
  insightsLoading = false,
  onRetryInsights,
}: AiCoachBannerProps) {
  const englishInsights = insights.filter((ins) => isEnglishCopy(ins.message));
  if (recommendations.length === 0 && englishInsights.length === 0 && !insightsDegraded) {
    return null;
  }

  const top = recommendations;
  const summaryInsight =
    englishInsights.find((ins) => ins.kind === "summary") ?? englishInsights[0];
  const trendInsight = englishInsights.find((ins) => ins.kind === "trend");
  const focusInsights = englishInsights.filter((ins) => ins.kind === "focus");
  const recommendationInsights = englishInsights.filter(
    (ins) => ins.kind === "recommendation"
  );
  const extraInsights = englishInsights.filter(
    (ins) =>
      ins !== summaryInsight &&
      ins !== trendInsight &&
      ins.kind !== "focus" &&
      ins.kind !== "recommendation"
  );
  const rawLeadReason = recommendations[0]?.reasons?.[0];
  const leadReason = isEnglishCopy(rawLeadReason) ? rawLeadReason : undefined;
  const focusText = insightsDegraded && englishInsights.length === 0
    ? "AI Study Coach is temporarily unavailable (AI service degraded). Your objective analytics and exam recommendations remain available below."
    : summaryInsight?.message ??
      leadReason ??
      "Based on your recent performance, focus on the question types you find challenging.";

  return (
    <section className="rounded-[20px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-5 sm:p-6 shadow-[0_4px_0_#BFDBFE]">
      <div className="flex items-start gap-4">
        <div className="w-11 h-11 rounded-[14px] border-2 border-[#1D4ED8] bg-[#2563EB] shadow-[0_3px_0_#1D4ED8] flex items-center justify-center shrink-0 text-white">
          <svg
            width={20}
            height={20}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3l1.912 5.813a2 2 0 0 0 1.275 1.275L21 12l-5.813 1.912a2 2 0 0 0-1.275 1.275L12 21l-1.912-5.813a2 2 0 0 0-1.275-1.275L3 12l5.813-1.912a2 2 0 0 0 1.275-1.275L12 3Z" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <h2 className="text-base font-bold text-[#0F172A]">
              AI Study Coach
            </h2>
            {insightsDegraded && (
              <span className="rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309]">
                AI Insights Unavailable (503)
              </span>
            )}
          </div>
          <p className="text-sm text-[#334155] leading-relaxed mb-3">
            {focusText}
          </p>
          {trendInsight && (
            <p className="text-xs font-semibold text-[#15803D] leading-relaxed mb-3">
              {trendInsight.message}
            </p>
          )}
          {insightsDegraded && onRetryInsights && (
            <div className="mb-4">
              <button
                type="button"
                onClick={onRetryInsights}
                disabled={insightsLoading}
                className="duo-btn-secondary h-8 px-3.5 text-xs text-[#1D4ED8]"
              >
                {insightsLoading ? "Retrying..." : "Retry AI Insights"}
              </button>
            </div>
          )}

          {focusInsights.length > 0 && (
            <div className="mb-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#B45309] mb-1.5">
                Focus Areas
              </p>
              <ul className="space-y-1.5">
                {focusInsights.map((ins, i) => (
                  <li
                    key={`focus-${i}`}
                    className="text-xs font-medium text-[#475569] leading-relaxed flex items-start gap-2"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 bg-[#D97706]" />
                    <span>{ins.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {recommendationInsights.length > 0 && (
            <div className="mb-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#1D4ED8] mb-1.5">
                Recommendations
              </p>
              <ul className="space-y-1.5">
                {recommendationInsights.map((ins, i) => (
                  <li
                    key={`rec-${i}`}
                    className="text-xs font-medium text-[#475569] leading-relaxed flex items-start gap-2"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 bg-[#2563EB]" />
                    <span>{ins.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {extraInsights.length > 0 && (
            <ul className="space-y-1.5 mb-4">
              {extraInsights.map((ins, i) => (
                <li
                  key={`${ins.type}-${i}`}
                  className="text-xs font-medium text-[#475569] leading-relaxed flex items-start gap-2"
                >
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${
                      ins.type === "warning" || ins.type === "danger"
                        ? "bg-[#D97706]"
                        : ins.type === "success"
                          ? "bg-[#15803D]"
                          : "bg-[#2563EB]"
                    }`}
                  />
                  <span>{ins.message}</span>
                </li>
              ))}
            </ul>
          )}

          {top.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              {top.map((rec) => {
                const truncated =
                  rec.title.length > 34
                    ? rec.title.slice(0, 34) + "…"
                    : rec.title;
                return (
                  <Link
                    key={rec.examId}
                    href={buildRecommendationHref(rec)}
                    className="duo-chip inline-flex items-center h-8 px-3 text-xs text-[#1D4ED8] font-bold"
                    title={rec.title}
                  >
                    {truncated}
                  </Link>
                );
              })}
            </div>
          )}

          <Link
            href="/study-plan"
            className="duo-btn-primary inline-flex items-center justify-center h-10 px-5 text-sm"
          >
            View study plan
          </Link>
        </div>
      </div>
    </section>
  );
}

export default AiCoachBanner;
