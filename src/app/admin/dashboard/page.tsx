"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { listExams, getEditorialAuditLogs } from "@/app/admin/_lib/adminApi";
import { getStoredAdminUser, isAdminRole } from "@/app/admin/_lib/adminAuth";
import { apisAi, apisAnalytics, apisSpeaking, apisWriting } from "@/utils/api.customize";
import { listGenerationRuns } from "@/app/admin/generate/generationApi";
import {
  AdminDegradedAiBanner,
  AdminErrorState,
  AdminLoadingState,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface DashboardMetrics {
  examsTotal: number;
  examsPublished: number;
  examsDraft: number;
  microBankCount: number;
  writingCount: number;
  speakingCount: number;
  kbAvailable: boolean;
  kbTotalVectors: number;
  generationRunsCount: number;
  telemetryCalls: number | null;
  telemetryCostUsd: number | null;
  attemptsLast24h: number | null;
  recentAuditCount: number | null;
}

export default function AdminDashboardPage() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [degradedNotices, setDegradedNotices] = useState<string[]>([]);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const stored = getStoredAdminUser();
    const admin = isAdminRole(stored?.roles);
    setIsAdmin(admin);
    const notices: string[] = [];

    try {
      const [examsRes, writingRes, speakingRes, kbRes, genRes, auditRes, telRes] =
        await Promise.allSettled([
          listExams(),
          apisWriting.get<{ data?: unknown[] }>("/admin/writing/exams"),
          apisSpeaking.get<{ data?: unknown[] }>("/speaking/admin/exams"),
          apisAi.get<{ qdrant_available?: boolean; counts?: Record<string, number> }>("/v1/kb/status"),
          listGenerationRuns(),
          getEditorialAuditLogs({ page: 1, pageSize: 5 }),
          admin
            ? apisAnalytics.get<{
                data?: {
                  attemptStats?: { attemptsLast24h?: number };
                  aiTelemetryStatus?: string;
                  aiUsage?: { total_calls?: number; total_cost_usd?: number };
                };
              }>("/analytics/admin/telemetry", { params: { limit: 50 } })
            : Promise.resolve(null),
        ]);

      if (examsRes.status === "rejected" && writingRes.status === "rejected") {
        throw examsRes.reason;
      }

      const exams = examsRes.status === "fulfilled" ? examsRes.value : [];
      const writingList =
        writingRes.status === "fulfilled" && Array.isArray(writingRes.value?.data?.data)
          ? writingRes.value.data.data
          : [];
      const speakingList =
        speakingRes.status === "fulfilled" && Array.isArray(speakingRes.value?.data?.data)
          ? speakingRes.value.data.data
          : [];

      let kbAvailable = false;
      let kbTotalVectors = 0;
      if (kbRes.status === "fulfilled") {
        kbAvailable = Boolean(kbRes.value?.data?.qdrant_available);
        const counts = kbRes.value?.data?.counts || {};
        kbTotalVectors = Object.values(counts).reduce((sum, v) => sum + (Number(v) || 0), 0);
        if (!kbAvailable) notices.push("Qdrant vector store reports unavailable");
      } else {
        notices.push("AI service (/v1/kb/status) unreachable");
      }

      const runs = genRes.status === "fulfilled" ? genRes.value : [];
      if (genRes.status === "rejected") {
        notices.push("Generation harness offline");
      }

      let telemetryCalls: number | null = null;
      let telemetryCostUsd: number | null = null;
      let attemptsLast24h: number | null = null;
      if (admin && telRes.status === "fulfilled" && telRes.value) {
        const d = telRes.value.data?.data;
        attemptsLast24h = d?.attemptStats?.attemptsLast24h ?? null;
        if (d?.aiTelemetryStatus === "ok" && d.aiUsage) {
          telemetryCalls = d.aiUsage.total_calls ?? 0;
          telemetryCostUsd = d.aiUsage.total_cost_usd ?? 0;
        } else if (d?.aiTelemetryStatus === "unavailable") {
          notices.push("AI usage ledger telemetry degraded");
        }
      }

      setMetrics({
        examsTotal: exams.length,
        examsPublished: exams.filter((e) => e.status?.toUpperCase() === "PUBLISHED").length,
        examsDraft: exams.filter((e) => !e.status || e.status.toUpperCase() === "DRAFT").length,
        microBankCount: exams.filter((e) => e.visibilityScope === "PRE_APPROVED_MICRO_BANK").length,
        writingCount: writingList.length,
        speakingCount: speakingList.length,
        kbAvailable,
        kbTotalVectors,
        generationRunsCount: runs.length,
        telemetryCalls,
        telemetryCostUsd,
        attemptsLast24h,
        recentAuditCount:
          auditRes.status === "fulfilled" ? auditRes.value.totalCount : null,
      });
      setDegradedNotices(notices);
    } catch (err) {
      setError(extractApiError(err, "Unable to fetch dashboard summary"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const editorialLinks = [
    { href: "/admin/ai-workbench", label: "AI Workbench", desc: "8 psychometric gates, UTF-16 evidence spans, 4-arm & RFC 6902 patch" },
    { href: "/admin/generate", label: "AI Generation Harness", desc: "Run Reading & Grammar generation pipelines & import drafts" },
    { href: "/admin/exams", label: "Exams CMS", desc: "Author Reading, Listening & Grammar papers, approve & publish" },
    { href: "/admin/writing", label: "Writing Bank", desc: "Manage Task 1/2 prompts & RQ2 WritingExam imports" },
    { href: "/admin/speaking", label: "Speaking & Roleplay", desc: "Speaking tasks, RQ2 imports & Roleplay scenario CMS" },
    { href: "/admin/questions", label: "Question Bank & KC", desc: "Inspect indexed question types and KC taxonomy tags" },
    { href: "/admin/kb", label: "RAG Knowledge Base", desc: "Inspect MANIFEST chunk counts & trigger Qdrant reingest" },
  ];

  const adminLinks = [
    { href: "/admin/courses", label: "Courses & Lessons", desc: "Build structured learning courses & quiz links" },
    { href: "/admin/vocabulary", label: "Vocabulary & Dictionary", desc: "Manage flashcard decks, dictionary words & import jobs" },
    { href: "/admin/users", label: "Users & RBAC", desc: "Assign USER, CONTENT_REVIEWER, and ADMIN roles" },
    { href: "/admin/telemetry", label: "AI Telemetry & Attempts", desc: "Monitor tokens, USD cost, latency & attempt-db queue" },
    { href: "/admin/audit-logs", label: "Audit Logs", desc: "Inspect editorial_audit_logs and security_audit_logs" },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b-2 border-[#E2E8F0]">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-1">
            {isAdmin ? "Admin • Control Plane" : "Editorial • Dashboard"}
          </p>
          {/* ponytail: inline header instead of AdminPageHeader so mobile 375px wraps instead of truncating with ellipsis */}
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-[#0F172A] break-words">
            Langfens Operations Dashboard
          </h1>
          <p className="mt-1 text-sm font-normal text-[#64748B]">
            Unified KPI overview and role-scoped navigation across all content banks, AI quality gates, and platform telemetry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
          >
            Refresh KPIs
          </button>
        </div>
      </div>

      {degradedNotices.length > 0 && (
        <AdminDegradedAiBanner
          message={degradedNotices.join(" · ")}
          detail="Core CMS databases remain operational; AI-dependent panels show partial/cached status."
          onRetry={() => void loadDashboard()}
        />
      )}

      {loading ? (
        <AdminLoadingState label="Aggregating platform KPIs..." />
      ) : error || !metrics ? (
        <AdminErrorState message={error || "No telemetry available"} onRetry={() => void loadDashboard()} />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {[
              { label: "Total Exams", value: metrics.examsTotal, sub: `${metrics.examsPublished} published · ${metrics.examsDraft} draft`, color: "text-[#0F172A]" },
              { label: "Micro-Bank Items", value: metrics.microBankCount, sub: "Pre-approved micro-bank", color: "text-[#1D4ED8]" },
              { label: "Writing & Speaking", value: `${metrics.writingCount} / ${metrics.speakingCount}`, sub: "Writing / Speaking banks", color: "text-[#B45309]" },
              { label: "RAG KB Vectors", value: metrics.kbAvailable ? metrics.kbTotalVectors : "Degraded", sub: metrics.kbAvailable ? "Qdrant online" : "Qdrant offline", color: metrics.kbAvailable ? "text-[#15803D]" : "text-[#B45309]" },
              { label: "Generation Runs", value: metrics.generationRunsCount, sub: "Harness job history", color: "text-[#7C3AED]" },
              { label: "Editorial Audits", value: metrics.recentAuditCount ?? "—", sub: "Recorded review actions", color: "text-[#0F172A]" },
              ...(isAdmin
                ? [
                    { label: "AI Ledger Calls", value: metrics.telemetryCalls ?? "Degraded", sub: metrics.telemetryCostUsd != null ? `$${metrics.telemetryCostUsd.toFixed(4)} est.` : "Telemetry pending", color: "text-[#2563EB]" },
                    { label: "Attempts (24h)", value: metrics.attemptsLast24h ?? "—", sub: "attempt-db activity", color: "text-[#15803D]" },
                  ]
                : []),
            ].map((kpi) => (
              <div key={kpi.label} className="duo-card min-w-0 p-4 sm:p-5 space-y-1.5">
                <div className="text-xs font-bold text-[#64748B] break-words">{kpi.label}</div>
                <div className={`text-2xl font-bold tracking-tight tabular-nums ${kpi.color}`}>
                  {kpi.value}
                </div>
                <div className="text-[11px] font-medium text-[#64748B] break-words">{kpi.sub}</div>
              </div>
            ))}
          </div>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-[#0F172A]">Editorial &amp; Content Review</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {editorialLinks.map((lnk) => (
                <Link
                  key={lnk.href}
                  href={lnk.href}
                  className="duo-card p-4 sm:p-5 hover:border-[#1CB0F6] transition-colors flex flex-col justify-between gap-2 group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#0F172A] group-hover:text-[#2563EB]">
                      {lnk.label}
                    </span>
                    <span className="text-xs font-bold text-[#2563EB]">→</span>
                  </div>
                  <p className="text-xs text-[#64748B] leading-relaxed">{lnk.desc}</p>
                </Link>
              ))}
            </div>
          </section>

          {isAdmin && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">Platform Administration</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {adminLinks.map((lnk) => (
                  <Link
                    key={lnk.href}
                    href={lnk.href}
                    className="duo-card p-4 sm:p-5 hover:border-[#1CB0F6] transition-colors flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#0F172A] group-hover:text-[#2563EB]">
                        {lnk.label}
                      </span>
                      <span className="text-xs font-bold text-[#2563EB]">→</span>
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed">{lnk.desc}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
