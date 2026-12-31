"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apisAi } from "@/utils/api.customize";
import {
  AdminDegradedAiBanner,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  AdminToast,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface KbManifestEntry {
  file: string;
  record_count: number;
  sha256: string;
}

interface KbCollectionParity {
  collection: string;
  status: "SYNCED" | "DRIFT" | string;
  expected_count: number;
  live_count: number;
  exact_count_match: boolean;
  exact_id_match: boolean;
  missing_ids_count: number;
  extra_ids_count: number;
  source_file_sha256: string;
  expected_payload_digest: string;
  live_payload_digest: string | null;
  payload_digest_match: boolean;
  manifest_version: string;
  live_manifest_versions: string[];
  manifest_version_match?: boolean;
}

interface KbStatusResponse {
  manifest: {
    version: string;
    provenance: string;
    license: string;
    collections: Record<string, KbManifestEntry>;
    reference_packs?: Record<string, KbManifestEntry>;
  } | null;
  qdrant_available: boolean;
  counts: Record<string, number>;
  collections_parity?: Record<string, KbCollectionParity>;
  overall_status?: "SYNCED" | "DRIFT" | "OFFLINE" | string;
}

export default function AdminKbPage() {
  const [status, setStatus] = useState<KbStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reingesting, setReingesting] = useState(false);
  const [reingestResult, setReingestResult] = useState<Record<string, number> | null>(null);
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);

  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 4000);
  };

  const loadKbStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apisAi.get<KbStatusResponse>("/v1/kb/status");
      setStatus(res.data);
    } catch (err) {
      setError(extractApiError(err, "Unable to reach /api-ai/v1/kb/status"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKbStatus();
  }, [loadKbStatus]);

  const handleReingest = async () => {
    setReingesting(true);
    setReingestResult(null);
    try {
      const res = await apisAi.post<{ counts?: Record<string, number> }>("/v1/kb/reingest");
      setReingestResult(res.data?.counts ?? {});
      showToast("Knowledge Base reingestion completed and verified", "success");
      await loadKbStatus();
    } catch (err) {
      showToast(extractApiError(err, "KB reingestion failed"), "error");
    } finally {
      setReingesting(false);
    }
  };

  const collections = status?.manifest?.collections
    ? Object.entries(status.manifest.collections)
    : [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Editorial • RAG Knowledge Base"
        title="RAG KB Status & MANIFEST Verification"
        description="Verify packaged MANIFEST.json chunk counts against live Qdrant vector collections and trigger clean reingestion."
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadKbStatus()}
              className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
            >
              Verify Status
            </button>
            <button
              type="button"
              disabled={reingesting}
              onClick={() => void handleReingest()}
              className="duo-btn-primary h-10 px-4 text-xs cursor-pointer disabled:opacity-60"
            >
              {reingesting ? "Reingesting..." : "Trigger KB Reingest"}
            </button>
          </>
        }
      />

      {status && !status.qdrant_available && (
        <AdminDegradedAiBanner
          message="Qdrant vector store is currently unavailable. RAG retrieval is running in degraded fallback mode."
          detail="MANIFEST metadata can still be inspected below; retry reingest once Qdrant & embeddings recover."
          onRetry={() => void loadKbStatus()}
        />
      )}

      {loading ? (
        <AdminLoadingState label="Querying /api-ai/v1/kb/status..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadKbStatus()} />
      ) : !status || !status.manifest ? (
        <AdminEmptyState
          title="KB Manifest Unavailable"
          description="No packaged MANIFEST.json was returned by ai-service."
          action={
            <button type="button" onClick={() => void loadKbStatus()} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
              Retry
            </button>
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="duo-card p-4">
                <div className="text-xs font-bold text-[#64748B]">Qdrant Status</div>
                <div className={`mt-1 text-xl font-bold ${status.qdrant_available ? "text-[#15803D]" : "text-[#B91C1C]"}`}>
                  {status.qdrant_available ? "Online" : "Unavailable"}
                </div>
              </div>
              <div className="duo-card p-4">
                <div className="text-xs font-bold text-[#64748B]">Manifest Version</div>
                <div className="mt-1 text-xl font-bold text-[#0F172A] font-mono">
                  {status.manifest.version}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="duo-card p-4 lg:col-span-2">
                <div className="text-xs font-bold text-[#64748B]">Provenance</div>
                <p className="mt-1 text-xs font-medium text-[#334155] leading-relaxed break-words">
                  {status.manifest.provenance}
                </p>
              </div>
              <div className="duo-card p-4">
                <div className="text-xs font-bold text-[#64748B]">License</div>
                <p className="mt-1 text-xs font-medium text-[#334155] leading-relaxed break-words">
                  {status.manifest.license}
                </p>
              </div>
            </div>
          </div>

          {reingestResult && (
            <div className="duo-card !border-[#58CC02] !bg-[#F0FDF4] p-4 text-xs text-[#15803D]">
              <div className="font-bold mb-1">Latest Reingest Counts Verified:</div>
              <div className="font-mono">
                {Object.entries(reingestResult)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" · ")}
              </div>
            </div>
          )}

          <div className="duo-card overflow-hidden">
            <div className="md:hidden px-4 py-2 text-[11px] font-semibold text-[#64748B] bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
              <span>Swipe horizontally to inspect all columns →</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] font-bold uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 xl:px-5 py-3">Collection Stem</th>
                    <th className="hidden xl:table-cell px-3 xl:px-5 py-3">Corpus File</th>
                    <th className="px-3 xl:px-5 py-3">Manifest Records</th>
                    <th className="px-3 xl:px-5 py-3">Live Qdrant Chunks</th>
                    <th className="px-3 xl:px-5 py-3">Parity (Count/ID/Digest/Ver)</th>
                    <th className="px-3 xl:px-5 py-3">Source File SHA-256</th>
                    <th className="hidden lg:table-cell px-3 xl:px-5 py-3">Live Payload Digest</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {collections.map(([stem, entry]) => {
                    const live = status.counts?.[stem] ?? 0;
                    const parity = status.collections_parity?.[stem];
                    const matched = status.qdrant_available
                      ? parity
                        ? parity.status === "SYNCED"
                        : live === entry.record_count
                      : false;
                    return (
                      <tr key={stem} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 xl:px-5 py-3.5">
                          <div className="font-bold text-[#0F172A]">{stem}</div>
                          <div className="xl:hidden font-mono text-[11px] text-[#64748B] mt-0.5">{entry.file}</div>
                        </td>
                        <td className="hidden xl:table-cell px-3 xl:px-5 py-3.5 font-mono text-[#334155]">{entry.file}</td>
                        <td className="px-3 xl:px-5 py-3.5 font-bold tabular-nums">{entry.record_count}</td>
                        <td className="px-3 xl:px-5 py-3.5 font-bold tabular-nums text-[#1D4ED8]">
                          {status.qdrant_available ? live : "—"}
                        </td>
                        <td className="px-3 xl:px-5 py-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              !status.qdrant_available
                                ? "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
                                : matched
                                ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]"
                                : "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
                            }`}
                          >
                            {!status.qdrant_available ? "OFFLINE" : matched ? "SYNCED" : "DRIFT"}
                          </span>
                          {status.qdrant_available && parity && !matched && (
                            <div className="mt-1 text-[10px] font-semibold text-[#B91C1C]">
                              {parity.missing_ids_count > 0 ? `-${parity.missing_ids_count} missing ` : ""}
                              {parity.extra_ids_count > 0 ? `+${parity.extra_ids_count} extra ` : ""}
                              {!parity.payload_digest_match ? "digest mismatch " : ""}
                              {parity.manifest_version_match === false ? "version mismatch" : ""}
                            </div>
                          )}
                        </td>
                        <td
                          className="px-3 xl:px-5 py-3.5 font-mono text-[11px] text-[#64748B] whitespace-nowrap"
                          title={entry.sha256}
                        >
                          <span className="xl:hidden">{entry.sha256.slice(0, 10)}…</span>
                          <span className="hidden xl:inline">{entry.sha256.slice(0, 16)}…</span>
                        </td>
                        <td
                          className="hidden lg:table-cell px-3 xl:px-5 py-3.5 font-mono text-[11px] text-[#64748B] whitespace-nowrap"
                          title={parity?.live_payload_digest ?? "Unavailable"}
                        >
                          {parity?.live_payload_digest
                            ? `${parity.live_payload_digest.slice(0, 12)}…${parity.payload_digest_match ? " ✓" : " ≠"}`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <AdminToast toast={toast} />
    </div>
  );
}
