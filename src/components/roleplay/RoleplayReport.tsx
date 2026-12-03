import type { RoleplayReport as Report } from "@/services/roleplay";

export function RoleplayReport({ report }: { report: Report }) {
  const scores = [
    ["Content", report.avgContentScore],
    ["Grammar", report.avgGrammarScore],
    ["Lexical", report.avgLexicalScore],
    ["Fluency", report.avgFluencyScore],
  ] as const;

  return (
    <section className="space-y-3 text-sm text-slate-700">
      <h3 className="font-serif text-lg font-bold text-slate-900">
        {report.status === "completed" ? "Post-Session Report" : "Coaching Summary (active session)"}
      </h3>
      <p className="text-xs text-slate-600">{report.scoreNote}</p>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {scores.map(([label, score]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <dt>{label}</dt>
            <dd className="font-semibold">{score == null ? "Not assessed" : `${Math.round(score * 100)}%`}</dd>
          </div>
        ))}
      </dl>
      <p>{report.userTurnCount} learner turns · {report.agentTurnCount} AI turns · {report.offTopicCount} off-topic</p>
      <h4 className="font-semibold">Key coaching takeaways</h4>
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
