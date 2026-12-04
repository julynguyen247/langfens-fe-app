import { ExamBankActions } from "./ExamBankActions";
import type { GenerationEvidence } from "../types";

export function GenerationEvidencePanel({ evidence }: { evidence: GenerationEvidence }) {
  const { all, all_n_per_arm: count } = evidence.historical_rules_pass;
  return (
    <section
      aria-label="Historical generation evidence"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
    >
      <div className="space-y-1.5 pb-4 border-b border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">
            Historical AI generation · revalidated offline
          </h2>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-blue-50 text-[#1D4ED8] border border-blue-200">
            Rules PASS in Main: A {all.A}/{count} · B {all.B}/{count} · C {all.C}/{count}
          </span>
        </div>
        <p className="text-sm text-slate-600">
          Reading and Grammar artifacts from a previous run of <span className="font-semibold text-slate-800">{evidence.model}</span>.
        </p>
        <p className="break-all font-mono text-xs text-slate-400">Run: {evidence.run_id}</p>
      </div>

      <div className="space-y-4">
        {evidence.examples.map((example) => (
          <article className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-5" key={example.jobId}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{example.title}</h3>
              <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                {example.domain}
              </span>
            </div>

            <ExamBankActions
              source={{
                kind: "evidence",
                jobId: example.jobId,
                domain: example.domain,
                artifactSha256: example.artifact_sha256,
              }}
              rules={example.gates.rules}
            />

            <div className="text-xs text-slate-600 space-y-1">
              <p>
                Topic: <span className="font-semibold text-slate-800">{example.topic}</span> · {example.created.slice(0, 10)} UTC
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                {example.jobId} · {example.model_calls} model calls · {example.subagent_calls} specialist dispatches · {(example.wall_ms / 1000).toFixed(1)} s in the recorded run
              </p>
              <p className="text-slate-700 font-medium">
                Revision scores (automated): <span className="font-mono font-bold text-[#1D4ED8]">{example.revisions.map((rev) => rev.score).join(" → ")}</span>
              </p>
            </div>

            <details className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
              <summary className="cursor-pointer text-xs font-bold text-slate-700 hover:text-[#2563EB]">
                Verification and checksums
              </summary>
              <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                {example.revisions.map((rev) => (
                  <li key={rev.index}>
                    Revision {rev.index}: <span className="font-semibold">{rev.verdict}</span> ({rev.score}/100) {rev.codes.join(", ")}
                  </li>
                ))}
                <li>
                  {Object.entries(example.gates)
                    .map(([gate, status]) => `${gate}: ${status}`)
                    .join(" · ")}
                </li>
                <li className="break-all">
                  Artifact SHA-256: <code className="font-mono text-[11px] text-slate-800">{example.artifact_sha256}</code>
                </li>
                <li className="break-all">
                  Receipt SHA-256: <code className="font-mono text-[11px] text-slate-800">{example.receipt_sha256}</code>
                </li>
              </ul>
            </details>

            <details className="rounded-xl border border-slate-200 bg-white px-4 py-2.5">
              <summary className="cursor-pointer text-xs font-bold text-slate-700 hover:text-[#2563EB]">
                Preview generated questions
              </summary>
              <div className="mt-3 max-h-[30rem] space-y-3 overflow-auto rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-900">
                {example.preview.instructions && <p className="whitespace-pre-wrap text-slate-600 italic">{example.preview.instructions}</p>}
                {example.preview.passage && <p className="whitespace-pre-wrap leading-relaxed">{example.preview.passage}</p>}
                {(example.preview.groups ?? [{ questions: example.preview.questions ?? [], instructions: undefined }]).map((group, index) => (
                  <div className="space-y-2" key={index}>
                    {group.instructions && <p className="font-bold text-slate-800">{group.instructions}</p>}
                    {group.questions.map((question) => (
                      <div className="border-t border-slate-200 pt-2.5" key={question.number}>
                        <p className="whitespace-pre-wrap">
                          <strong>{question.number}.</strong> {question.prompt}
                        </p>
                        {question.options.length > 0 && (
                          <ul className="ml-5 mt-1 list-disc text-slate-700">
                            {question.options.map((option) => (
                              <li key={option}>{option}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}
