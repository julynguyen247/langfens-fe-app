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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listRoleplaySessions().then((sessions) => {
      if (!cancelled) {
        const list = Array.isArray(sessions)
          ? sessions
          : Array.isArray((sessions as unknown as { data?: unknown })?.data)
            ? ((sessions as unknown as { data: RoleplaySessionSummary[] }).data)
            : [];
        setRows(list);
        setListError(false);
      }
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
    if (deleting) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await deleteRoleplaySession(row.id);
      if (selected === row.id) review(null);
      setConfirmDeleteId(null);
      setRows((current) => current?.filter((session) => session.id !== row.id) ?? []);
      setRevision((value) => value + 1);
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section aria-labelledby={titleId} className="space-y-3 rounded-[14px] border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <h2 id={titleId} className="text-base font-bold text-[#0F172A]">{title}</h2>
      {listError ? (
        <p role="status" className="text-sm text-[#64748B]">
          Could not load saved sessions. <button type="button" className="font-semibold text-[#2563EB] hover:underline" onClick={() => setRevision(revision + 1)}>Retry</button>
        </p>
      ) : rows === null ? <p role="status" className="text-sm text-[#64748B]">Loading roleplay history…</p>
        : rows.length === 0 && <p className="text-sm text-[#64748B]">No saved roleplay sessions yet.</p>}
      {deleteError && <p role="status" className="text-sm text-[#DC2626]">Could not delete this saved session. Please try again.</p>}
      {!!rows?.length && (
        <ul className="max-h-60 divide-y divide-[#E2E8F0] overflow-y-auto">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="break-words text-sm font-semibold text-[#0F172A]">{row.scenarioTitle}</p>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {new Date(row.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · {row.turnCount} learner turns · {row.completedAt ? "Completed" : "Active"}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button type="button" aria-expanded={selected === row.id} aria-label={`Review ${row.scenarioTitle}`}
                  disabled={deleting} className="inline-flex h-8 items-center rounded-[8px] border border-[#E2E8F0] bg-white px-3 font-semibold text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] transition-colors disabled:opacity-50"
                  onClick={() => review(selected === row.id ? null : row.id)}>Review</button>
                {allowDelete && row.externalSessionId !== activeSessionId && (
                  confirmDeleteId === row.id ? (
                    <>
                      <button
                        type="button"
                        aria-label={`Confirm delete ${row.scenarioTitle}`}
                        disabled={deleting}
                        className="inline-flex h-8 items-center rounded-[8px] border-2 border-[#B91C1C] bg-[#DC2626] px-3 font-bold text-white shadow-[0_2px_0_#991B1B] transition-all hover:bg-[#B91C1C] disabled:opacity-50"
                        onClick={() => void remove(row)}
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        disabled={deleting}
                        className="inline-flex h-8 items-center rounded-[8px] border-2 border-[#CBD5E1] bg-white px-3 font-bold text-[#334155] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete ${row.scenarioTitle}`}
                      disabled={deleting}
                      className="inline-flex h-8 items-center rounded-[8px] border border-red-200 bg-white px-3 font-semibold text-[#DC2626] hover:bg-red-50 transition-colors disabled:opacity-50"
                      onClick={() => {
                        setDeleteError(false);
                        setConfirmDeleteId(row.id);
                      }}
                    >
                      Delete
                    </button>
                  )
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <div className="space-y-4 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          {detailError ? <p role="status" className="text-sm text-[#64748B]">Could not load this session. Close the review to try again.</p>
            : detail ? (
              <>
                <h3 className="break-words text-sm font-bold text-[#0F172A]">{detail.scenarioTitle}</h3>
                <RoleplayReport report={detail.report} />
                <h3 className="text-sm font-bold text-[#0F172A]">Transcript</h3>
                <ol className="max-h-80 space-y-2 overflow-y-auto text-sm">
                  {detail.turns.map((turn) => (
                    <li key={turn.turnIndex} className="whitespace-pre-wrap break-words rounded-[10px] border border-[#E2E8F0] bg-white p-3 text-[#334155]">
                      <strong className="text-[#0F172A]">{turn.speaker === "user" ? "Learner" : "AI"}: </strong>{turn.text}
                    </li>
                  ))}
                </ol>
              </>
            ) : <p role="status" className="text-sm text-[#64748B]">Loading transcript…</p>}
        </div>
      )}
    </section>
  );
}
