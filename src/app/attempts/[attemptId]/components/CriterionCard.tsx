import type { WritingCriterion, SpeakingCriterion } from "../types";

export function CriterionCard({
  title,
  criterion,
}: {
  title: string;
  criterion: WritingCriterion | SpeakingCriterion;
}) {
  const bandText =
    typeof criterion?.band === "number" && Number.isFinite(criterion.band)
      ? criterion.band.toFixed(1)
      : "—";
  const comment = typeof criterion?.comment === "string" ? criterion.comment.trim() : "";

  return (
    <div className="duo-card-sm p-5">
      <div className={`flex items-center justify-between gap-3 ${comment ? "mb-2.5" : ""}`}>
        <h3 className="text-sm font-bold text-[#0F172A]">{title}</h3>
        <span className="inline-flex items-center h-6 px-2.5 rounded-full border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_2px_0_#BBF7D0] text-xs font-bold tabular-nums shrink-0">
          Band {bandText}
        </span>
      </div>
      {comment && (
        <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap break-words">
          {comment}
        </p>
      )}
    </div>
  );
}
