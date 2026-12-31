import type { RagDomain, RagFeedbackEnvelope } from "@/types/rag";

const CRITERION_LABELS: Record<string, string> = {
  task_response: "Task Response",
  task_achievement: "Task Achievement",
  coherence: "Coherence & Cohesion",
  coherence_cohesion: "Coherence & Cohesion",
  lexical_resource: "Lexical Resource",
  grammatical_range: "Grammatical Range & Accuracy",
  grammatical_range_accuracy: "Grammatical Range & Accuracy",
  fluency_coherence: "Fluency & Coherence",
  pronunciation: "Pronunciation",
};

const SKILL_LABELS: Record<RagDomain, string> = {
  reading: "Reading",
  listening: "Listening",
  grammar: "Grammar",
  writing: "Writing",
  speaking: "Speaking",
};

function hasPositiveBand(b: number | null | undefined): b is number {
  return typeof b === "number" && Number.isFinite(b) && b > 0;
}

function formatCriterionName(name: string): string {
  const key = name.trim().toLowerCase();
  if (CRITERION_LABELS[key]) return CRITERION_LABELS[key];
  return name
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getSuggestionText(s: unknown): string {
  if (typeof s === "string") return s.trim();
  if (s && typeof (s as { text?: unknown }).text === "string") {
    return (s as { text: string }).text.trim();
  }
  return "";
}

function evidenceHeading(domain: RagDomain): string {
  if (domain === "reading") return "Passage Evidence";
  if (domain === "listening") return "Transcript Excerpt";
  if (domain === "grammar") return "Grammar Reference";
  return "Supporting Evidence";
}

function CriterionRow({
  criterion,
  evidenceById,
}: {
  criterion: RagFeedbackEnvelope["criteria"][number];
  evidenceById: Map<string, RagFeedbackEnvelope["evidence"][number]>;
}) {
  const citedIds = Array.isArray(criterion.evidence_ids)
    ? criterion.evidence_ids.filter(Boolean)
    : [];
  const matchedSources = citedIds
    .map((id) => ({ id, item: evidenceById.get(id) }))
    .filter((entry) => Boolean(entry.item));

  return (
    <div className="flex flex-col gap-2 border-b-2 border-[#F1F5F9] py-3.5 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#0F172A]">
          {formatCriterionName(criterion.name)}
        </span>
        {hasPositiveBand(criterion.band) && (
          <span className="inline-flex items-center rounded-full border-2 border-[#58CC02] bg-[#F0FDF4] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#15803D] shadow-[0_2px_0_#BBF7D0]">
            Band {criterion.band.toFixed(1)}
          </span>
        )}
      </div>
      {criterion.comment?.trim() && (
        <p className="text-sm text-[#334155] leading-relaxed">
          {criterion.comment.trim()}
        </p>
      )}
      {matchedSources.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] font-bold text-[#64748B]">Cited sources:</span>
          {matchedSources.map(({ id, item }) => (
            <span
              key={id}
              title={item?.text?.slice(0, 220)}
              className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8]"
            >
              <span>{(item?.source || "reference").replace(/[_-]+/g, " ")}</span>
              <span className="font-mono text-[10px] opacity-80">#{id.slice(0, 8)}</span>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[11px] font-semibold text-[#94A3B8]">
          No knowledge-base source cited for this criterion.
        </p>
      )}
    </div>
  );
}

export function RagFeedbackCard({
  envelope,
}: {
  envelope: RagFeedbackEnvelope;
}) {
  const isObjective =
    envelope.domain === "reading" ||
    envelope.domain === "listening" ||
    envelope.domain === "grammar";

  const skillLabel =
    SKILL_LABELS[envelope.domain] ??
    envelope.domain.charAt(0).toUpperCase() + envelope.domain.slice(1);

  const headerTitle = isObjective
    ? "AI Answer Explanation"
    : `${skillLabel} Feedback`;

  const visibleCriteria = (envelope.criteria ?? []).filter(
    (c) => Boolean(c.comment?.trim()) || (!isObjective && hasPositiveBand(c.band))
  );

  const rawEvidence = [
    ...(Array.isArray(envelope.citations) ? envelope.citations : []),
    ...(Array.isArray(envelope.evidence) ? envelope.evidence : []),
  ];
  const seenEvidence = new Set<string>();
  const visibleEvidence = rawEvidence.filter((e) => {
    const text = e?.text?.trim() ?? "";
    if (!text || text.startsWith("---")) return false;
    const key = `${e.id ?? ""}::${text}`;
    if (seenEvidence.has(key)) return false;
    seenEvidence.add(key);
    return true;
  });

  const evidenceById = new Map<string, RagFeedbackEnvelope["evidence"][number]>();
  for (const item of visibleEvidence) {
    if (item.id) evidenceById.set(item.id, item);
  }

  const visibleSuggestions = (envelope.suggestions ?? [])
    .map(getSuggestionText)
    .filter(Boolean);

  const evidenceStatus = String(envelope.evidence_status ?? "").toLowerCase();
  const isInsufficient = evidenceStatus === "insufficient_evidence";
  const isKbUnavailable = evidenceStatus === "kb_unavailable";

  return (
    <div className="duo-card overflow-hidden">
      <div className="p-5 sm:p-6 border-b-2 border-[#F1F5F9]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#0F172A]">{headerTitle}</h2>
          {isObjective ? (
            <span className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-0.5 text-xs font-bold text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE]">
              {skillLabel}
            </span>
          ) : (
            hasPositiveBand(envelope.overall_band) && (
              <span className="inline-flex items-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-3 py-1 text-xs font-bold tabular-nums text-white shadow-[0_2px_0_#1D4ED8]">
                Overall {envelope.overall_band.toFixed(1)}
              </span>
            )
          )}
        </div>
      </div>

      <div className="flex flex-col gap-5 p-5 sm:p-6">
        {visibleCriteria.length > 0 &&
          (isObjective ? (
            <div className="flex flex-col gap-2.5">
              {visibleCriteria.map((c, idx) => (
                <p
                  key={`${c.name}-${idx}`}
                  className="text-sm text-[#334155] leading-relaxed"
                >
                  {c.comment.trim()}
                </p>
              ))}
            </div>
          ) : (
            <div>
              <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Criteria
              </h3>
              {visibleCriteria.map((c, idx) => (
                <CriterionRow
                  key={`${c.name}-${idx}`}
                  criterion={c}
                  evidenceById={evidenceById}
                />
              ))}
            </div>
          ))}

        {isKbUnavailable && (
          <div
            role="status"
            className="rounded-[14px] border-2 border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-bold text-[#B45309]"
          >
            Knowledge base is temporarily unavailable. Citations could not be verified.
          </div>
        )}

        {isInsufficient && visibleEvidence.length === 0 && (
          <div
            role="status"
            className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-bold text-[#475569]"
          >
            Insufficient knowledge-base evidence found to ground citations for this item.
          </div>
        )}

        {visibleEvidence.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
              {evidenceHeading(envelope.domain)}
            </h3>
            <ul className="flex flex-col gap-2.5">
              {visibleEvidence.map((e, idx) => (
                <li
                  key={e.id || idx}
                  className="duo-card-sm bg-[#F8FAFC] p-3.5 text-sm text-[#334155] leading-relaxed space-y-1.5"
                >
                  {(e.source || (typeof e.relevance === "number" && e.relevance > 0)) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#64748B]">
                      <span>{e.source ? e.source.replace(/[_-]+/g, " ") : "Reference"}</span>
                      {typeof e.relevance === "number" && e.relevance > 0 && (
                        <span className="tabular-nums">
                          {Math.round(e.relevance <= 1 ? e.relevance * 100 : e.relevance)}% match
                        </span>
                      )}
                    </div>
                  )}
                  <blockquote className="border-l-[3px] border-[#93C5FD] pl-3 italic text-[#1E293B]">
                    {e.text.trim()}
                  </blockquote>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!isKbUnavailable &&
          !isInsufficient &&
          visibleCriteria.length === 0 &&
          visibleEvidence.length === 0 &&
          visibleSuggestions.length === 0 && (
            <p className="text-xs font-semibold text-[#64748B]">
              No grounded AI explanation is available for this question yet.
            </p>
          )}

        {visibleSuggestions.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#64748B]">
              {visibleSuggestions.length === 1
                ? "Exam Strategy Tip"
                : "Exam Strategy Tips"}
            </h3>
            <ul className="flex flex-col gap-2">
              {visibleSuggestions.map((text, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2.5 text-sm text-[#1E293B] shadow-[0_2px_0_#BFDBFE]"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2563EB]"
                  />
                  <span className="leading-relaxed">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
