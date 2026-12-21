"use client";

import { isAxiosError } from "axios";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MicPreflightCheck } from "@/components/roleplay/MicPreflightCheck";
import { RoleplayHistory } from "@/components/roleplay/RoleplayHistory";
import AudioRecorderBar from "./roleplay/AudioRecorderBar";
import {
  getRoleplayScenarios,
  type RoleplayScenario,
} from "@/services/roleplay";
import {
  listPronunciationSummaries,
  type PronunciationDiagnosticSummary,
} from "@/services/pronunciation";
import {
  extractSpeakingJobOverallBand,
  extractSpeakingJobSubmissionId,
  getSpeakingExams,
  getSpeakingJob,
  gradeSpeakingAsync,
  listSpeakingJobs,
  type SpeakingAccent,
  type SpeakingJobDetail,
  type SpeakingJobSummary,
} from "@/services/speaking";
import { validateAudioBlob } from "@/utils/audio";

type SpeakingTab = "roleplay" | "read_aloud" | "ielts_mock";

type SpeakingExamItem = {
  id: string;
  title: string;
  description?: string;
  taskText?: string;
  examType?: string | number;
  level?: string;
};

const DIFFICULTY_ORDER: Record<string, number> = {
  BEGINNER: 0,
  INTERMEDIATE: 1,
  ADVANCED: 2,
};

const DIFFICULTY_BADGE_CLASS: Record<string, string> = {
  BEGINNER: "border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D]",
  INTERMEDIATE: "border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]",
  ADVANCED: "border-2 border-[#C4B5FD] bg-[#F5F3FF] text-[#7C3AED]",
};

const DIFFICULTY_LABEL: Record<string, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

function formatDifficulty(value?: string): string {
  if (!value) return "General";
  const upper = value.toUpperCase();
  return (
    DIFFICULTY_LABEL[upper] ??
    value
      .replace(/[_-]+/g, " ")
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

function sortScenariosByDifficulty(items: RoleplayScenario[]): RoleplayScenario[] {
  return [...items].sort(
    (a, b) =>
      (DIFFICULTY_ORDER[a.difficulty?.toUpperCase() ?? ""] ?? 99) -
      (DIFFICULTY_ORDER[b.difficulty?.toUpperCase() ?? ""] ?? 99)
  );
}

function formatSpeakingExamOptionLabel(ex: SpeakingExamItem): string {
  const title = ex.title?.trim() || "Speaking Prompt";
  const rawType = ex.examType != null ? String(ex.examType).trim() : "";
  if (!rawType) return title;
  const partMatch = rawType.match(/^(?:part[\s_-]*)?([123])$/i);
  if (partMatch) {
    const partNum = partMatch[1];
    const alreadyHasPart = new RegExp(`\\bpart\\s*${partNum}\\b`, "i").test(title);
    return alreadyHasPart ? title : `${title} (Part ${partNum})`;
  }
  if (title.toLowerCase().includes(rawType.toLowerCase())) {
    return title;
  }
  return `${title} (${rawType})`;
}

function describeError(err: unknown, fallback: string): { msg: string; degraded: boolean } {
  if (isAxiosError(err)) {
    const status = err.response?.status;
    const degraded = status === 503 || status === 502 || status === 504 || !err.response;
    const detail = (err.response?.data as { detail?: string; message?: string })?.detail ??
      (err.response?.data as { message?: string })?.message;
    return {
      msg:
        typeof detail === "string" && detail.trim()
          ? detail
          : degraded
          ? "Speaking AI service is temporarily unavailable (503). Please retry."
          : fallback,
      degraded,
    };
  }
  if (err instanceof Error && err.message) return { msg: err.message, degraded: false };
  return { msg: fallback, degraded: false };
}

export default function SpeakingHubPage() {
  const [activeTab, setActiveTab] = useState<SpeakingTab>("roleplay");
  const [micOpen, setMicOpen] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");

  // Tab 1: Roleplay scenarios preview + history
  const [scenarios, setScenarios] = useState<RoleplayScenario[]>([]);
  const [loadingScenarios, setLoadingScenarios] = useState(true);
  const [scenariosError, setScenariosError] = useState("");
  const [scenariosDegraded, setScenariosDegraded] = useState(false);

  // Tab 2: Pronunciation summaries
  const [summaries, setSummaries] = useState<PronunciationDiagnosticSummary[]>([]);
  const [loadingSummaries, setLoadingSummaries] = useState(false);
  const [summariesError, setSummariesError] = useState("");

  // Tab 3: IELTS Mock & Async 202 Grading
  const [exams, setExams] = useState<SpeakingExamItem[]>([]);
  const [loadingExams, setLoadingExams] = useState(false);
  const [examsError, setExamsError] = useState("");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [accent, setAccent] = useState<SpeakingAccent>("us");
  const [submittingJob, setSubmittingJob] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [activeJob, setActiveJob] = useState<SpeakingJobDetail | null>(null);
  const [recentJobs, setRecentJobs] = useState<SpeakingJobSummary[]>([]);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function refreshRecentJobs() {
    void listSpeakingJobs()
      .then((rows) => {
        if (mountedRef.current) setRecentJobs(rows);
      })
      .catch(() => {});
  }

  useEffect(() => {
    let active = true;
    setLoadingScenarios(true);
    setScenariosError("");
    void getRoleplayScenarios()
      .then((res) => {
        if (!active) return;
        const payload = (res.data?.scenarios ? res.data : res.data?.data) ?? {};
        setScenarios(Array.isArray(payload.scenarios) ? payload.scenarios : []);
        setScenariosDegraded(false);
      })
      .catch((err) => {
        if (!active) return;
        const info = describeError(err, "Could not load roleplay scenarios.");
        setScenariosError(info.msg);
        setScenariosDegraded(info.degraded);
      })
      .finally(() => {
        if (active) setLoadingScenarios(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab !== "read_aloud") return;
    const abort = new AbortController();
    setLoadingSummaries(true);
    setSummariesError("");
    void listPronunciationSummaries(abort.signal)
      .then((rows) => {
        if (!abort.signal.aborted) setSummaries(rows ?? []);
      })
      .catch((err) => {
        if (!abort.signal.aborted) {
          setSummariesError(
            describeError(err, "Could not load pronunciation summaries.").msg
          );
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoadingSummaries(false);
      });
    return () => abort.abort();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "ielts_mock") return;
    const abort = new AbortController();
    setLoadingExams(true);
    setExamsError("");
    void Promise.all([
      getSpeakingExams(),
      listSpeakingJobs(abort.signal).catch(() => []),
    ])
      .then(([examsRes, jobsList]) => {
        if (abort.signal.aborted) return;
        const raw = examsRes.data?.data ?? examsRes.data;
        const items: SpeakingExamItem[] = Array.isArray(raw) ? raw : [];
        setExams(items);
        if (items.length > 0) {
          setSelectedExamId((prev) => prev || items[0].id);
        }
        setRecentJobs(jobsList);
      })
      .catch((err) => {
        if (!abort.signal.aborted) {
          setExamsError(describeError(err, "Could not load speaking exams.").msg);
        }
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoadingExams(false);
      });
    return () => abort.abort();
  }, [activeTab]);

  // Poll active speaking grading job
  useEffect(() => {
    if (
      !activeJob ||
      (activeJob.status !== "queued" && activeJob.status !== "processing")
    ) {
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const updated = await getSpeakingJob(activeJob.id, abort.signal);
        if (!abort.signal.aborted) {
          setActiveJob(updated);
          if (updated.status === "completed" || updated.status === "failed") {
            // Do not pass the poll effect's AbortSignal: setActiveJob triggers cleanup immediately.
            refreshRecentJobs();
          }
        }
      } catch (err) {
        if (!abort.signal.aborted) {
          setSubmitError(
            describeError(err, "Could not refresh grading job status.").msg
          );
        }
      }
    }, 2000);

    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [activeJob]);

  async function submitAsyncSpeaking(audio: File) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmittingJob(true);
    setSubmitError("");
    try {
      validateAudioBlob(audio);
      const accepted = await gradeSpeakingAsync({
        examId: selectedExamId || undefined,
        timeSpentSeconds: 30,
        speech: audio,
        accent,
      });
      const detail = await getSpeakingJob(accepted.jobId);
      setActiveJob(detail);
      setUploadedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      refreshRecentJobs();
    } catch (err) {
      setSubmitError(
        describeError(
          err,
          "Could not submit speaking grading job. Your recording is preserved."
        ).msg
      );
      throw err;
    } finally {
      submittingRef.current = false;
      setSubmittingJob(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center rounded-full border-2 border-[var(--skill-speaking-border)] bg-[var(--skill-speaking-light)] px-3 py-0.5 text-xs font-extrabold text-[var(--skill-speaking)] shadow-[0_2px_0_#DDD6FE]">
            Speaking Studio Hub
          </span>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Speaking &amp; Pronunciation Practice
          </h1>
          <p className="mt-1 max-w-2xl text-sm font-medium text-[#64748B]">
            Switch between conversational Roleplay, phoneme-level Read-Aloud
            diagnostics, and IELTS Mock speaking grading.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMicOpen((v) => !v)}
            className="duo-btn-secondary inline-flex h-10 items-center px-4 text-sm"
          >
            {micOpen ? "Hide Mic Check" : "Mic Preflight Check"}
          </button>
          <Link
            href="/assistant?mode=ielts_mock"
            className="duo-btn-primary inline-flex h-10 items-center px-4 text-sm"
          >
            Interactive Voice Assistant
          </Link>
        </div>
      </div>

      {micOpen && (
        <MicPreflightCheck
          selectedDeviceId={selectedDeviceId}
          onDeviceChange={setSelectedDeviceId}
        />
      )}

      {/* 3-Tab Mode Cards */}
      <div className="space-y-2.5 border-b-2 border-[#E2E8F0] pb-4">
        <div
          role="tablist"
          aria-label="Speaking Studio modes"
          className="grid gap-2.5 sm:grid-cols-3"
        >
          {(
            [
              {
                id: "roleplay",
                label: "1. Roleplay & History",
                badge: "Start here",
                description:
                  "Interactive voice or text conversations with instant coaching.",
              },
              {
                id: "read_aloud",
                label: "2. Read-Aloud & Phonemes",
                badge: null,
                description:
                  "Sound-by-sound pronunciation check (practice tool, not an IELTS band).",
              },
              {
                id: "ielts_mock",
                label: "3. IELTS Mock & Grading",
                badge: null,
                description:
                  "Record or upload an answer for an estimated IELTS band score.",
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-start gap-1 rounded-[16px] border-2 px-4 py-3 text-left transition-all ${
                  active
                    ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#93C5FD]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_2px_0_#E2E8F0] hover:border-[#93C5FD] hover:bg-[#F8FAFC]"
                }`}
              >
                <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
                  <span className="text-sm font-extrabold">{tab.label}</span>
                  {tab.badge && (
                    <span className="rounded-full border border-[#86EFAC] bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-extrabold text-[#15803D]">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-xs font-medium leading-snug ${
                    active ? "text-[#1E40AF]" : "text-[#64748B]"
                  }`}
                >
                  {tab.description}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs font-medium text-[#64748B]">
          Looking for the full timed prompt catalog?{" "}
          <Link
            href="/practice/speaking"
            className="font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
          >
            Browse Speaking Exam Bank →
          </Link>
        </p>
      </div>

      {/* TAB 1: ROLEPLAY */}
      {activeTab === "roleplay" && (
        <div className="space-y-6">
          <section className="duo-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  Roleplay Scenarios
                </h2>
                <p className="text-xs font-medium text-[#64748B]">
                  Practice realistic spoken conversations with instant grammar,
                  vocabulary, and fluency coaching. Beginner scenarios appear first.
                </p>
              </div>
              <Link
                href="/speaking/roleplay"
                className="duo-btn-primary inline-flex h-10 items-center px-5 text-sm"
              >
                Open Roleplay Studio
              </Link>
            </div>

            {loadingScenarios && (
              <p role="status" className="text-sm text-[#64748B]">
                Loading scenarios…
              </p>
            )}

            {scenariosError && (
              <div
                role="alert"
                className={`rounded-[12px] border-2 p-3 text-sm font-semibold ${
                  scenariosDegraded
                    ? "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
                    : "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
                }`}
              >
                {scenariosError}
              </div>
            )}

            {!loadingScenarios && !scenariosError && scenarios.length === 0 && (
              <p className="text-sm text-[#64748B]">
                No roleplay scenarios available yet.
              </p>
            )}

            {scenarios.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {sortScenariosByDifficulty(scenarios).slice(0, 6).map((s) => (
                  <Link
                    key={s.id}
                    href={`/speaking/roleplay?scenario=${encodeURIComponent(s.id)}`}
                    className="duo-choice block p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[#0F172A]">
                        {s.title}
                      </h3>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          DIFFICULTY_BADGE_CLASS[s.difficulty?.toUpperCase() ?? ""] ??
                          "border border-[#CBD5E1] bg-white text-[#475569]"
                        }`}
                      >
                        {formatDifficulty(s.difficulty)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-xs text-[#64748B]">
                      {s.context}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <RoleplayHistory title="Saved Roleplay Sessions" allowDelete />
        </div>
      )}

      {/* TAB 2: READ-ALOUD */}
      {activeTab === "read_aloud" && (
        <div className="space-y-6">
          <section className="duo-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Read-Aloud &amp; Phoneme Diagnostics
              </h2>
              <p className="text-sm text-[#475569]">
                Analyze your recording across US, UK, or AU accents with
                sound-by-sound feedback, 1.0× / 0.75× model audio, and speaking
                fluency metrics (pace, pauses, and flow).
              </p>
            </div>
            <Link
              href="/speaking/read-aloud"
              className="duo-btn-primary inline-flex h-10 items-center px-5 text-sm"
            >
              Launch Read-Aloud Analyzer
            </Link>
          </section>

          <section className="duo-card p-5 sm:p-6 space-y-3">
            <div className="space-y-0.5">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Long-Term Diagnostic History
              </h3>
              <p className="text-xs font-medium text-[#64748B]">
                Click any card below to open the detailed sound report.
              </p>
            </div>
            {loadingSummaries && (
              <p role="status" className="text-sm text-[#64748B]">
                Loading diagnostic summaries…
              </p>
            )}
            {summariesError && (
              <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
                {summariesError}
              </p>
            )}
            {!loadingSummaries && !summariesError && summaries.length === 0 && (
              <p className="text-sm text-[#64748B]">
                No diagnostic summaries recorded yet. Complete a Read-Aloud
                session to populate your history.
              </p>
            )}
            {summaries.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {summaries.map((sum) => (
                  <Link
                    key={sum.id}
                    href={`/speaking/read-aloud?analysisId=${encodeURIComponent(
                      sum.analysisId
                    )}`}
                    className="group rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-1.5 transition-colors hover:border-[#93C5FD] hover:bg-white"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                      <span className="text-[#0F172A]">
                        {sum.mode === "read_aloud" ? "Read-Aloud" : "Free Speech"} ·{" "}
                        {sum.accent?.toUpperCase() ?? "US"}
                      </span>
                      <span className="text-[#64748B] tabular-nums">
                        {new Date(sum.createdAt).toLocaleDateString("en-US")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <p className="text-xs font-semibold text-[#334155] tabular-nums">
                        Sounds checked: {sum.phonesAnalyzed}/{sum.phonesTotal} ·{" "}
                        {sum.substitutionsCount} substituted · {sum.omissionsCount} missed ·{" "}
                        {sum.insertionsCount} extra
                        {sum.fluencyMetrics
                          ? ` · ${sum.fluencyMetrics.wpm.toFixed(0)} words/min`
                          : ""}
                      </p>
                      <span className="shrink-0 text-xs font-extrabold text-[#2563EB] group-hover:underline">
                        View →
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: IELTS MOCK & ASYNC 202 GRADING */}
      {activeTab === "ielts_mock" && (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <section className="duo-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Speaking Exam Grading
              </h2>
              <Link
                href="/assistant?mode=ielts_mock"
                className="text-xs font-bold text-[#2563EB] underline"
              >
                Or try Interactive P1–P3 Mock Examiner
              </Link>
            </div>

            {loadingExams && (
              <p role="status" className="text-sm text-[#64748B]">
                Loading speaking exams…
              </p>
            )}
            {examsError && (
              <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
                {examsError}
              </p>
            )}

            {exams.length > 0 && (
              <label className="block space-y-1.5 text-sm font-bold text-[#0F172A]">
                <span>Select Speaking Prompt</span>
                <select
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="duo-input block h-10 w-full px-3 text-sm font-semibold text-[#0F172A]"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {formatSpeakingExamOptionLabel(ex)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {selectedExamId && (
              <div className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#334155]">
                {exams.find((e) => e.id === selectedExamId)?.taskText ||
                  exams.find((e) => e.id === selectedExamId)?.description ||
                  "Speak clearly for 1–2 minutes addressing the prompt."}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-[#0F172A]">
                Accent:
              </span>
              {(["us", "uk", "au"] as const).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => setAccent(acc)}
                  className={`rounded-lg border-2 px-3 py-1 text-xs font-bold uppercase ${
                    accent === acc
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                      : "border-[#E2E8F0] bg-white text-[#475569]"
                  }`}
                >
                  {acc}
                </button>
              ))}
            </div>

            <AudioRecorderBar
              disabled={submittingJob}
              deviceId={selectedDeviceId || undefined}
              submitLabel="Grade Recording"
              onSendAudio={submitAsyncSpeaking}
            />

            <div className="flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
              <span className="h-px flex-1 bg-[#E2E8F0]" aria-hidden="true" />
              <span>OR upload an audio file</span>
              <span className="h-px flex-1 bg-[#E2E8F0]" aria-hidden="true" />
            </div>

            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                if (uploadedFile) void submitAsyncSpeaking(uploadedFile).catch(() => {});
              }}
            >
              <label className="block w-full min-w-0 sm:flex-1 space-y-1 text-xs font-bold text-[#0F172A]">
                Audio file (WAV/WebM/MP3, max 25 MiB)
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".wav,.webm,.mp3,.ogg,.m4a,audio/*"
                  disabled={submittingJob}
                  onChange={(e) =>
                    setUploadedFile(e.currentTarget.files?.[0] ?? null)
                  }
                  className="duo-input block w-full px-3 py-2 text-xs font-normal text-[#334155] file:mr-3 file:rounded-[10px] file:border-2 file:border-[#93C5FD] file:bg-[#EFF6FF] file:px-3 file:py-1 file:text-xs file:font-bold file:text-[#1D4ED8]"
                />
              </label>
              <button
                type="submit"
                disabled={submittingJob || !uploadedFile}
                className="duo-btn-primary h-10 w-full sm:w-auto shrink-0 px-4 text-xs"
              >
                {submittingJob ? "Submitting…" : "Submit for Grading"}
              </button>
            </form>

            {submitError && (
              <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
                {submitError}
              </p>
            )}
          </section>

          {/* Job status & recent async jobs */}
          <aside className="duo-card p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Grading Job Status
            </h2>

            {!activeJob ? (
              <p className="text-sm text-[#64748B]">
                Record or upload your answer on the left to get an estimated
                IELTS band score, transcript, and pronunciation report.
              </p>
            ) : (
              <div className="rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#0F172A]">
                    Job {activeJob.id.slice(0, 8)}…
                  </span>
                  <span className="rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-xs font-extrabold uppercase text-[#1D4ED8]">
                    {activeJob.status}
                  </span>
                </div>
                {activeJob.error && (
                  <p role="alert" className="text-xs font-semibold text-[#B91C1C]">
                    {activeJob.error}
                  </p>
                )}
                {(() => {
                  const overallBand = extractSpeakingJobOverallBand(activeJob);
                  const submissionId = extractSpeakingJobSubmissionId(activeJob);
                  const pronId =
                    activeJob.pronunciationAnalysisId ??
                    activeJob.result?.pronunciationAnalysisId ??
                    null;
                  const hasResultDetails =
                    activeJob.status === "completed" ||
                    overallBand !== null ||
                    Boolean(submissionId) ||
                    Boolean(activeJob.result?.transcript) ||
                    Boolean(pronId);
                  if (!hasResultDetails) return null;
                  const bandColor =
                    overallBand === null
                      ? "text-[#334155]"
                      : overallBand < 3.5
                      ? "text-[#B91C1C]"
                      : overallBand < 4.5
                      ? "text-[#B45309]"
                      : overallBand < 6.0
                      ? "text-[#1D4ED8]"
                      : "text-[#15803D]";
                  return (
                    <div className="space-y-2 text-xs text-[#334155]">
                      <p className={`text-base font-extrabold tabular-nums ${bandColor}`}>
                        Overall Band:{" "}
                        {overallBand !== null ? overallBand.toFixed(1) : "—"}
                      </p>
                      {activeJob.result?.transcript && (
                        <p className="italic text-[#475569]">
                          “{activeJob.result.transcript}”
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {submissionId && (
                          <Link
                            href={`/attempts/${encodeURIComponent(submissionId)}?source=speaking`}
                            className="inline-flex items-center rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-1.5 font-bold text-[#1D4ED8] hover:bg-[#DBEAFE]"
                          >
                            View full speaking report
                          </Link>
                        )}
                        {pronId && (
                          <Link
                            href={`/speaking/read-aloud?analysisId=${encodeURIComponent(
                              pronId
                            )}`}
                            className="inline-block font-bold text-[#2563EB] underline"
                          >
                            Open phoneme report
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                Recent Grading Jobs
              </h3>
              {recentJobs.length === 0 ? (
                <p className="text-xs text-[#64748B]">No recent jobs.</p>
              ) : (
                <ul className="space-y-1.5">
                  {recentJobs.slice(0, 6).map((j) => {
                    const isActive = activeJob?.id === j.id;
                    return (
                      <li key={j.id}>
                        <button
                          type="button"
                          onClick={() => void getSpeakingJob(j.id).then(setActiveJob)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border-2 px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            isActive
                              ? "border-[#2563EB] bg-[#EFF6FF] text-[#0F172A]"
                              : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#93C5FD] hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <span className="tabular-nums">
                            {new Date(j.createdAt).toLocaleString("en-US")}
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="uppercase font-extrabold text-[#2563EB]">
                              {j.status}
                            </span>
                            <span className="font-bold text-[#475569]">
                              View →
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
