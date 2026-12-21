import type { RoleplayReport as Report } from "@/services/roleplay";

export function RoleplayReport({ report }: { report: Report }) {
  const scores = [
    ["Content", report.avgContentScore],
    ["Grammar", report.avgGrammarScore],
    ["Lexical", report.avgLexicalScore],
    ["Fluency", report.avgFluencyScore],
  ] as const;

  return (
    <section className="space-y-3 text-sm text-[#334155]">
      <h3 className="text-base font-bold text-[#0F172A]">
        {report.status === "completed" ? "Post-Session Report" : "Coaching Summary (active session)"}
      </h3>
      <p className="text-xs text-[#64748B]">{report.scoreNote}</p>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {scores.map(([label, score]) => (
          <div key={label} className="rounded-[10px] border border-[#E2E8F0] bg-white p-2.5">
            <dt className="text-xs font-medium text-[#64748B]">{label}</dt>
            <dd className="font-semibold text-[#0F172A] tabular-nums">{score == null ? "Not assessed" : `${Math.round(score * 100)}%`}</dd>
          </div>
        ))}
      </dl>
      <p className="tabular-nums">{report.userTurnCount} learner turns · {report.agentTurnCount} AI turns · {report.offTopicCount} off-topic</p>
      <h4 className="font-semibold text-[#0F172A]">Key coaching takeaways</h4>
      {report.focusAreas.length ? (
        <ul className="list-disc space-y-1 pl-5">
          {report.focusAreas.map(({ criterion, note, count }) => (
            <li key={`${criterion}:${note}`} className="break-words">
              <strong>{criterion}: </strong>{note}{count > 1 && ` (${count} turns)`}
            </li>
          ))}
        </ul>
      ) : <p>No coaching notes yet.</p>}
    </section>
  );
}
