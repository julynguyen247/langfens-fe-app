"use client";

import { useEffect, useId, useState } from "react";
import { deleteRoleplaySession, getRoleplaySession, listRoleplaySessions,
  type RoleplaySessionDetail, type RoleplaySessionSummary } from "@/services/roleplay";
import { RoleplayReport } from "./RoleplayReport";

export function RoleplayHistory({ title, allowDelete = false, activeSessionId, refresh = 0 }: {
  title: string;
  allowDelete?: boolean;
  activeSessionId?: string;
  refresh?: number;
}) {
  const titleId = useId();
  const [rows, setRows] = useState<RoleplaySessionSummary[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<RoleplaySessionDetail | null>(null);
  const [listError, setListError] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listRoleplaySessions().then((sessions) => {
      if (!cancelled) { setRows(sessions); setListError(false); }
    }).catch(() => { if (!cancelled) setListError(true); });
    return () => { cancelled = true; };
  }, [refresh, revision]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    getRoleplaySession(selected).then((session) => {
      if (!cancelled) { setDetail(session); setDetailError(false); }
    }).catch(() => { if (!cancelled) setDetailError(true); });
    return () => { cancelled = true; };
  }, [selected, refresh]);

  function review(id: string | null) {
    setDetail(null);
    setDetailError(false);
    setSelected(id);
  }

  async function remove(row: RoleplaySessionSummary) {
    if (deleting || !window.confirm(`Delete the saved “${row.scenarioTitle}” transcript and report?`)) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await deleteRoleplaySession(row.id);
      if (selected === row.id) review(null);
      setRows((current) => current?.filter((session) => session.id !== row.id) ?? []);
      setRevision((value) => value + 1);
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section aria-labelledby={titleId} className="space-y-3 rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-5">
      <h2 id={titleId} className="font-serif text-xl font-bold text-slate-900">{title}</h2>
      {listError ? (
        <p role="status" className="text-sm text-slate-600">
          Could not load saved sessions. <button type="button" className="underline" onClick={() => setRevision(revision + 1)}>Retry</button>
        </p>
      ) : rows === null ? <p role="status" className="text-sm">Loading roleplay history…</p>
        : rows.length === 0 && <p className="text-sm text-slate-600">No saved roleplay sessions yet.</p>}
      {deleteError && <p role="status" className="text-sm text-red-700">Could not delete this saved session. Please try again.</p>}
      {!!rows?.length && (
        <ul className="max-h-60 divide-y divide-slate-200 overflow-y-auto">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="break-words text-sm font-semibold">{row.scenarioTitle}</p>
                <p className="text-xs text-slate-600">
                  {new Date(row.updatedAt).toLocaleDateString()} · {row.turnCount} learner turns · {row.completedAt ? "Completed" : "Active"}
                </p>
              </div>
              <div className="flex gap-3 text-sm">
                <button type="button" aria-expanded={selected === row.id} aria-label={`Review ${row.scenarioTitle}`}
                  disabled={deleting} className="font-semibold text-blue-700 underline"
                  onClick={() => review(selected === row.id ? null : row.id)}>Review</button>
                {allowDelete && row.externalSessionId !== activeSessionId && (
                  <button type="button" aria-label={`Delete ${row.scenarioTitle}`} disabled={deleting}
                    className="text-red-700 underline" onClick={() => void remove(row)}>Delete</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <div className="space-y-4 rounded-xl border border-slate-200 p-4">
          {detailError ? <p role="status">Could not load this session. Close the review to try again.</p>
            : detail ? (
              <>
                <h3 className="break-words font-semibold text-slate-900">{detail.scenarioTitle}</h3>
                <RoleplayReport report={detail.report} />
                <h3 className="font-semibold text-slate-900">Transcript</h3>
                <ol className="max-h-80 space-y-2 overflow-y-auto text-sm">
                  {detail.turns.map((turn) => (
                    <li key={turn.turnIndex} className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3">
                      <strong>{turn.speaker === "user" ? "Learner" : "AI"}: </strong>{turn.text}
                    </li>
                  ))}
                </ol>
              </>
            ) : <p role="status">Loading transcript…</p>}
        </div>
      )}
    </section>
  );
}
