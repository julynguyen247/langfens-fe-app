"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apisAi, apisAnalytics, apisAttempt } from "@/utils/api.customize";
import {
  AdminDegradedAiBanner,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface AiUsageLedgerRecord {
  id: string;
  timestamp: string;
  user_id: string;
  route: string;
  provider: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  latency_ms: number;
  success: boolean;
  error?: string | null;
}

interface AiUsageSummary {
  total_calls: number;
  success_calls: number;
  error_count: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  total_tokens: number;
  total_cost_usd: number;
  avg_latency_ms: number;
  by_provider: Record<string, { calls: number; tokens: number; cost_usd: number; errors: number }>;
  by_route: Record<string, { calls: number; tokens: number; cost_usd: number; errors: number }>;
  recent_records: AiUsageLedgerRecord[];
}

interface AdminTelemetryPayload {
  generatedAtUtc: string;
  attemptStats: {
    attemptsByStatus: Record<string, number>;
    attemptsLast24h: number;
    pendingPlacementCount: number;
    activitiesLast24h: number;
    activitiesBySkill: Record<string, number>;
    activeWeakDiagnosticCount: number;
  };
  aiTelemetryStatus: string;
  aiTelemetryError?: string | null;
  aiUsage?: AiUsageSummary | null;
}

interface AdminAttemptRow {
  attemptId?: string;
  id?: string;
  examId?: string;
  title?: string;
  examTitle?: string;
  userId?: string;
  status: string;
  scorePct?: number | null;
  score?: number | null;
  createdAt?: string;
}

export default function AdminTelemetryPage() {
  const [telemetry, setTelemetry] = useState<AdminTelemetryPayload | null>(null);
  const [aiUsage, setAiUsage] = useState<AiUsageSummary | null>(null);
  const [attempts, setAttempts] = useState<AdminAttemptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiDegradedMsg, setAiDegradedMsg] = useState<string | null>(null);
  const [limit, setLimit] = useState(50);

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAiDegradedMsg(null);
    try {
      const [telRes, directAiRes, attemptListRes] = await Promise.allSettled([
        apisAnalytics.get<{ data?: AdminTelemetryPayload }>("/analytics/admin/telemetry", {
          params: { limit },
        }),
        apisAi.get<AiUsageSummary>("/v1/telemetry/usage", { params: { limit } }),
        apisAttempt.get<{ data?: { items?: AdminAttemptRow[] } | AdminAttemptRow[] }>("/admin/attempt/", {
          params: { page: 1, pageSize: 15 },
        }),
      ]);

      if (telRes.status === "rejected" && directAiRes.status === "rejected") {
        throw telRes.reason;
      }

      const telData = telRes.status === "fulfilled" ? telRes.value.data?.data ?? null : null;
      setTelemetry(telData);

      const resolvedAiUsage =
        telData?.aiUsage ??
        (directAiRes.status === "fulfilled" ? directAiRes.value.data : null) ??
        null;
      setAiUsage(resolvedAiUsage);

      if (!resolvedAiUsage) {
        setAiDegradedMsg(
          telData?.aiTelemetryError || "ai_usage_ledger from ai-service is currently unavailable."
        );
      } else if (telData?.aiTelemetryStatus === "unavailable") {
        setAiDegradedMsg(
          telData.aiTelemetryError ||
            "Attempt-service proxy to ai-service degraded; using direct AI telemetry fallback."
        );
      }

      if (attemptListRes.status === "fulfilled") {
        const raw = attemptListRes.value.data?.data;
        const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
        setAttempts(rows);
      } else {
        setAttempts([]);
      }
    } catch (err) {
      setError(extractApiError(err, "Failed to load admin telemetry"));
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Admin • Observability"
        title="AI Telemetry & Attempt Queue Stats"
        description="Monitor ai_usage_ledger tokens, USD cost, latency, and attempt-db activity queues."
        actions={
          <div className="flex items-center gap-2">
            <select
              aria-label="Ledger record limit"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="duo-input h-10 px-3 text-xs font-semibold"
            >
              <option value={25}>Last 25 calls</option>
              <option value={50}>Last 50 calls</option>
              <option value={100}>Last 100 calls</option>
              <option value={200}>Last 200 calls</option>
            </select>
            <button
              type="button"
              onClick={() => void loadTelemetry()}
              className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
            >
              Refresh
            </button>
          </div>
        }
      />

      {aiDegradedMsg && (
        <AdminDegradedAiBanner
          message={aiDegradedMsg}
          detail="attempt-db stats remain live even when ai-service telemetry is unavailable."
          onRetry={() => void loadTelemetry()}
        />
      )}

      {loading ? (
        <AdminLoadingState label="Loading AI usage ledger & attempt-db telemetry..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadTelemetry()} />
      ) : !telemetry && !aiUsage ? (
        <AdminEmptyState title="No telemetry recorded yet" description="No AI or attempt metrics available." />
      ) : (
        <>
          {/* AI Usage Ledger KPIs */}
          {aiUsage && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">AI Usage Ledger (ai_usage_ledger)</h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Total Calls</div>
                  <div className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">
                    {aiUsage.total_calls}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {aiUsage.success_calls} ok · {aiUsage.error_count} errors
                  </div>
                </div>
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Total Tokens</div>
                  <div className="mt-1 text-2xl font-bold text-[#1D4ED8] tabular-nums">
                    {aiUsage.total_tokens.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    In {aiUsage.total_prompt_tokens.toLocaleString()} · Out {aiUsage.total_completion_tokens.toLocaleString()}
                  </div>
                </div>
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Estimated Cost</div>
                  <div className="mt-1 text-2xl font-bold text-[#15803D] tabular-nums">
                    ${aiUsage.total_cost_usd.toFixed(4)}
                  </div>
                  <div className="text-[11px] text-[#64748B]">USD estimated</div>
                </div>
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Avg Latency</div>
                  <div className="mt-1 text-2xl font-bold text-[#B45309] tabular-nums">
                    {aiUsage.avg_latency_ms.toFixed(0)} ms
                  </div>
                  <div className="text-[11px] text-[#64748B]">Mean provider latency</div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="duo-card p-5 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">By Provider</h3>
                  {Object.keys(aiUsage.by_provider || {}).length === 0 ? (
                    <p className="text-xs text-[#64748B]">No provider breakdown recorded.</p>
                  ) : (
                    Object.entries(aiUsage.by_provider).map(([prov, stats]) => (
                      <div key={prov} className="flex flex-wrap items-center justify-between gap-2 text-xs p-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0]">
                        <span className="font-bold text-[#0F172A]">{prov}</span>
                        <span className="font-mono text-[#334155]">
                          {stats.calls} calls · {stats.tokens.toLocaleString()} tok · ${stats.cost_usd.toFixed(4)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
                <div className="duo-card p-5 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">By Route</h3>
                  {Object.keys(aiUsage.by_route || {}).length === 0 ? (
                    <p className="text-xs text-[#64748B]">No route breakdown recorded.</p>
                  ) : (
                    Object.entries(aiUsage.by_route).slice(0, 8).map(([route, stats]) => (
                      <div key={route} className="flex items-center justify-between gap-2 min-w-0 text-xs p-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0]">
                        <span className="font-mono text-[#1D4ED8] truncate min-w-0" title={route}>{route}</span>
                        <span className="font-mono text-[#334155] shrink-0">
                          {stats.calls} · ${stats.cost_usd.toFixed(4)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Attempt-DB Stats */}
          {telemetry?.attemptStats && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">Attempt-DB Queue &amp; Activity Stats</h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Attempts (24h)</div>
                  <div className="mt-1 text-2xl font-bold text-[#0F172A] tabular-nums">
                    {telemetry.attemptStats.attemptsLast24h}
                  </div>
                </div>
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Pending Placements</div>
                  <div className="mt-1 text-2xl font-bold text-[#B45309] tabular-nums">
                    {telemetry.attemptStats.pendingPlacementCount}
                  </div>
                </div>
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Activities (24h)</div>
                  <div className="mt-1 text-2xl font-bold text-[#15803D] tabular-nums">
                    {telemetry.attemptStats.activitiesLast24h}
                  </div>
                </div>
                <div className="duo-card p-4">
                  <div className="text-xs font-bold text-[#64748B]">Weak KC Diagnostics</div>
                  <div className="mt-1 text-2xl font-bold text-[#7C3AED] tabular-nums">
                    {telemetry.attemptStats.activeWeakDiagnosticCount}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="duo-card p-5 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Attempts By Status</h3>
                  {Object.entries(telemetry.attemptStats.attemptsByStatus || {}).map(([st, cnt]) => (
                    <div key={st} className="flex items-center justify-between text-xs p-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="font-bold">{st}</span>
                      <span className="font-bold tabular-nums text-[#1D4ED8]">{cnt}</span>
                    </div>
                  ))}
                </div>
                <div className="duo-card p-5 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Activities By Skill</h3>
                  {Object.entries(telemetry.attemptStats.activitiesBySkill || {}).map(([sk, cnt]) => (
                    <div key={sk} className="flex items-center justify-between text-xs p-2.5 rounded-[10px] bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="font-bold">{sk}</span>
                      <span className="font-bold tabular-nums text-[#15803D]">{cnt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Recent AI Ledger Calls Table */}
          {aiUsage && aiUsage.recent_records && aiUsage.recent_records.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">Recent AI Ledger Calls</h2>
              <div className="duo-card overflow-hidden">
                <div className="md:hidden px-4 py-2 text-[11px] font-semibold text-[#64748B] bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  Swipe horizontally to inspect all columns →
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                      <tr>
                        <th className="px-2.5 xl:px-4 py-3">Time</th>
                        <th className="px-2.5 xl:px-4 py-3">Route</th>
                        <th className="px-2.5 xl:px-4 py-3">Provider / Model</th>
                        <th className="px-2.5 xl:px-4 py-3">Tokens</th>
                        <th className="px-2.5 xl:px-4 py-3">Cost</th>
                        <th className="px-2.5 xl:px-4 py-3">Latency</th>
                        <th className="px-2.5 xl:px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {aiUsage.recent_records.map((r) => (
                        <tr key={r.id}>
                          <td className="px-2.5 xl:px-4 py-2.5 text-[#64748B] xl:whitespace-nowrap">{r.timestamp?.slice(0, 19).replace("T", " ")}</td>
                          <td className="px-2.5 xl:px-4 py-2.5 font-mono text-[#1D4ED8]">
                            <div className="max-w-[150px] xl:max-w-none truncate" title={r.route}>
                              {r.route}
                            </div>
                          </td>
                          <td className="px-2.5 xl:px-4 py-2.5">
                            <div className="max-w-[105px] xl:max-w-none break-words">
                              {r.provider} {r.model ? `/ ${r.model}` : ""}
                            </div>
                          </td>
                          <td className="px-2.5 xl:px-4 py-2.5 tabular-nums">{r.total_tokens}</td>
                          <td className="px-2.5 xl:px-4 py-2.5 tabular-nums">${r.estimated_cost_usd.toFixed(5)}</td>
                          <td className="px-2.5 xl:px-4 py-2.5 tabular-nums">{r.latency_ms} ms</td>
                          <td className="px-2.5 xl:px-4 py-2.5 font-bold whitespace-nowrap">
                            <span className={r.success ? "text-[#15803D]" : "text-[#B91C1C]"}>
                              {r.success ? "OK" : "ERR"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* Recent Attempt Queue */}
          {attempts.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">Recent Attempts Queue</h2>
              <div className="duo-card overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3">Attempt ID</th>
                      <th className="px-4 py-3">Exam</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {attempts.map((a, idx) => {
                      const rowId = a.attemptId || a.id || `row-${idx}`;
                      const scoreValue = a.scorePct ?? a.score;
                      return (
                        <tr key={rowId}>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#64748B]">
                            {a.attemptId || a.id || "—"}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-[#0F172A]">
                            {a.title || a.examTitle || a.examId || "—"}
                          </td>
                          <td className="px-4 py-2.5 font-bold">{a.status}</td>
                          <td className="px-4 py-2.5 tabular-nums">
                            {scoreValue != null ? `${Math.round(scoreValue)}%` : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
