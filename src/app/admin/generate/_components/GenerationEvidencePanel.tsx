import { ExamBankActions } from "./ExamBankActions";
import type { GenerationEvidence } from "../types";

export function GenerationEvidencePanel({ evidence }: { evidence: GenerationEvidence }) {
  const { all, all_n_per_arm: count } = evidence.historical_rules_pass;
  return (
    <section aria-label="Historical generation evidence" className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="space-y-1">
        <h2 className="text-lg font-bold">Historical AI generation · revalidated offline</h2>
        <p className="text-sm text-slate-300">Reading and Grammar artifacts from a previous run of {evidence.model}.</p>
        <p className="break-all font-mono text-xs text-slate-400">Run: {evidence.run_id}</p>
        <p className="text-sm">Rules PASS in Main: A {all.A}/{count} · B {all.B}/{count} · C {all.C}/{count}</p>
      </div>
      {evidence.examples.map(example => (
        <article className="space-y-2 rounded-lg border border-slate-700 p-4" key={example.jobId}>
          <h3 className="font-semibold">{example.title}</h3>
          <ExamBankActions
            source={{ kind: "evidence", jobId: example.jobId, domain: example.domain, artifactSha256: example.artifact_sha256 }}
            rules={example.gates.rules}
          />
          <p className="text-sm text-slate-300">Topic: {example.topic} · {example.created.slice(0, 10)} UTC</p>
          <p className="text-sm text-slate-300">{example.jobId} · {example.model_calls} model calls · {example.subagent_calls} specialist dispatches · {(example.wall_ms / 1000).toFixed(1)} s in the recorded run</p>
          <p className="text-sm">Revision scores (automated): {example.revisions.map(rev => rev.score).join(" → ")}</p>
          <details>
            <summary className="cursor-pointer text-sm font-semibold">Verification and checksums</summary>
            <ul className="mt-2 space-y-1 text-xs">
              {example.revisions.map(rev => (
                <li key={rev.index}>Revision {rev.index}: {rev.verdict} ({rev.score}/100) {rev.codes.join(", ")}</li>
              ))}
              <li>{Object.entries(example.gates).map(([gate, status]) => `${gate}: ${status}`).join(" · ")}</li>
              <li className="break-all">Artifact SHA-256: <code>{example.artifact_sha256}</code></li>
              <li className="break-all">Receipt SHA-256: <code>{example.receipt_sha256}</code></li>
            </ul>
          </details>
          <details>
            <summary className="cursor-pointer text-sm font-semibold">Preview generated questions</summary>
            <div className="mt-3 max-h-[30rem] space-y-3 overflow-auto rounded-lg bg-white p-4 text-sm text-slate-900">
              {example.preview.instructions && <p className="whitespace-pre-wrap">{example.preview.instructions}</p>}
              {example.preview.passage && <p className="whitespace-pre-wrap">{example.preview.passage}</p>}
              {(example.preview.groups ?? [{ questions: example.preview.questions ?? [], instructions: undefined }]).map((group, index) => (
                <div className="space-y-2" key={index}>
                  {group.instructions && <p className="font-semibold">{group.instructions}</p>}
                  {group.questions.map(question => (
                    <div className="border-t py-2" key={question.number}>
                      <p className="whitespace-pre-wrap"><strong>{question.number}.</strong> {question.prompt}</p>
                      <ul className="ml-5 list-disc">{question.options.map(option => <li key={option}>{option}</li>)}</ul>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </details>
        </article>
      ))}
    </section>
  );
}
