"use client";

import React, { useCallback, useEffect, useState } from "react";
import { EditorialAuditLogItem, getEditorialAuditLogs } from "@/app/admin/_lib/adminApi";
import { apisAuth } from "@/utils/api.customize";
import {
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface SecurityAuditLogItem {
  id: string;
  actorUserId?: string | null;
  targetUserId?: string | null;
  action: string;
  detail?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAtUtc: string;
}

export default function AdminAuditLogsPage() {
  const [activeTab, setActiveTab] = useState<"editorial" | "security">("editorial");
  const [actionFilter, setActionFilter] = useState("");
  const [targetFilter, setTargetFilter] = useState("");
  const [page, setPage] = useState(1);

  const [editorialLogs, setEditorialLogs] = useState<EditorialAuditLogItem[]>([]);
  const [editorialTotal, setEditorialTotal] = useState(0);
  const [securityLogs, setSecurityLogs] = useState<SecurityAuditLogItem[]>([]);
  const [securityTotal, setSecurityTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === "editorial") {
        const res = await getEditorialAuditLogs({
          page,
          pageSize: 30,
          action: actionFilter.trim() || undefined,
          examId: targetFilter.trim() || undefined,
        });
        setEditorialLogs(res.items);
        setEditorialTotal(res.totalCount);
      } else {
        const res = await apisAuth.get<{
          data?: { items?: SecurityAuditLogItem[]; total?: number };
        }>("/auth/audit-logs", {
          params: {
            page,
            pageSize: 30,
            action: actionFilter.trim() || undefined,
            userId: targetFilter.trim() || undefined,
          },
        });
        setSecurityLogs(res.data?.data?.items ?? []);
        setSecurityTotal(res.data?.data?.total ?? 0);
      }
    } catch (err) {
      setError(extractApiError(err, "Failed to load audit logs"));
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, actionFilter, targetFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const totalCount = activeTab === "editorial" ? editorialTotal : securityTotal;
  const totalPages = Math.max(1, Math.ceil(totalCount / 30));

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Admin • Compliance & Forensics"
        title="Editorial & Security Audit Logs"
        description="Inspect immutable editorial_audit_logs (approvals, publishes, micro-bank batch approvals) and security_audit_logs (RBAC role updates, erasures)."
        actions={
          <div className="duo-card-sm bg-[#F8FAFC] p-1 inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("editorial");
                setPage(1);
              }}
              className={`h-8 px-3 rounded-[10px] text-xs border-2 cursor-pointer ${
                activeTab === "editorial"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                  : "border-transparent text-[#334155] font-semibold"
              }`}
            >
              editorial_audit_logs
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("security");
                setPage(1);
              }}
              className={`h-8 px-3 rounded-[10px] text-xs border-2 cursor-pointer ${
                activeTab === "security"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                  : "border-transparent text-[#334155] font-semibold"
              }`}
            >
              security_audit_logs
            </button>
          </div>
        }
      />

      <div className="duo-card p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          placeholder={
            activeTab === "editorial"
              ? "Filter action (e.g. APPROVE, PUBLISH, BATCH_APPROVE_MICRO)"
              : "Filter action (e.g. USER_ROLES_UPDATED)"
          }
          className="duo-input h-10 w-full sm:flex-1 shrink-0 px-3.5 text-xs"
        />
        <input
          type="text"
          value={targetFilter}
          onChange={(e) => {
            setTargetFilter(e.target.value);
            setPage(1);
          }}
          placeholder={activeTab === "editorial" ? "Filter by Exam UUID..." : "Filter by User ID..."}
          className="duo-input h-10 w-full sm:flex-1 shrink-0 px-3.5 text-xs font-mono"
        />
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
        >
          Apply
        </button>
      </div>

      {loading ? (
        <AdminLoadingState label="Loading audit trail..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadLogs()} />
      ) : activeTab === "editorial" ? (
        editorialLogs.length === 0 ? (
          <AdminEmptyState title="No editorial audit logs found" description="Try clearing your action or Exam ID filter." />
        ) : (
          <div className="duo-card overflow-hidden">
            <div className="md:hidden px-4 py-2 text-[11px] font-semibold text-[#64748B] bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <span>Swipe horizontally to inspect all columns →</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Actor Role</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Revision SHA-256</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {editorialLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{log.createdAtUtc?.slice(0, 19).replace("T", " ")}</td>
                      <td className="px-4 py-3 font-bold text-[#1D4ED8]">{log.action}</td>
                      <td className="px-4 py-3 font-mono">{log.actorRole}</td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        {log.targetType} {log.targetId ? `· ${log.targetId.slice(0, 8)}` : ""}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#64748B]">
                        {log.revisionSha256 ? `${log.revisionSha256.slice(0, 12)}…` : "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#334155] max-w-xs truncate" title={log.detailsJson || ""}>
                        {log.detailsJson || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : securityLogs.length === 0 ? (
        <AdminEmptyState title="No security audit logs found" description="Try clearing your action or User ID filter." />
      ) : (
        <div className="duo-card overflow-hidden">
          <div className="md:hidden px-4 py-2 text-[11px] font-semibold text-[#64748B] bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
            <span>Swipe horizontally to inspect all columns →</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {securityLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{log.createdAtUtc?.slice(0, 19).replace("T", " ")}</td>
                    <td className="px-4 py-3 font-bold text-[#B45309]">{log.action}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">{log.actorUserId?.slice(0, 8) || "—"}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">{log.targetUserId?.slice(0, 8) || "—"}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#64748B]">{log.ipAddress || "—"}</td>
                    <td className="px-4 py-3 text-[#334155] max-w-md">{log.detail || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="duo-btn-secondary h-8 px-3 cursor-pointer disabled:opacity-50"
          >
            Previous
          </button>
          <span className="font-bold text-[#64748B] tabular-nums">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="duo-btn-secondary h-8 px-3 cursor-pointer disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
