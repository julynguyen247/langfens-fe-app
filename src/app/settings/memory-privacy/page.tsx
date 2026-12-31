"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  deleteAssistantMemoryFact,
  formatAssistantError,
  listAssistantMemory,
  patchAssistantMemory,
  wipeAssistantMemory,
  type LearnerMemoryFact,
} from "@/services/assistant";
import {
  deleteRoleplaySession,
  listRoleplaySessions,
  type RoleplaySessionSummary,
} from "@/services/roleplay";
import {
  deletePronunciation,
  listPronunciationSummaries,
  type PronunciationDiagnosticSummary,
} from "@/services/pronunciation";
import {
  deleteMe,
  updateMeProfile,
  wipeAllClientAuthAndStorage,
} from "@/services/auth";
import { clearAllRoleplayOutboxes } from "@/utils/roleplayOutbox";
import { clearAssistantSessionForUser } from "@/utils/assistantSessionStorage";
import { useUserStore } from "@/stores/userStore";

const STATUS_OPTIONS: LearnerMemoryFact["status"][] = [
  "OBSERVED",
  "RECURRING",
  "RESOLVED_SKILL",
];

const STATUS_BADGE: Record<LearnerMemoryFact["status"], string> = {
  OBSERVED: "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]",
  RECURRING: "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]",
  RESOLVED_SKILL: "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]",
};

const STATUS_LABELS: Record<LearnerMemoryFact["status"], string> = {
  OBSERVED: "Observed",
  RECURRING: "Recurring",
  RESOLVED_SKILL: "Resolved Skill",
};

function formatMemoryStatus(status: string): string {
  if (status in STATUS_LABELS) {
    return STATUS_LABELS[status as LearnerMemoryFact["status"]];
  }
  return status
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function formatMemoryTopic(topic: string): string {
  if (!topic) return "";
  return topic
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

export default function MemoryPrivacyPage() {
  const router = useRouter();
  const user = useUserStore((s) => s.user);
  const fetchUser = useUserStore((s) => s.fetchUser);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [aiDegraded, setAiDegraded] = useState<string | null>(null);
  const [speakingError, setSpeakingError] = useState<string | null>(null);

  const [facts, setFacts] = useState<LearnerMemoryFact[]>([]);
  const [skillFilter, setSkillFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  const [editingFactId, setEditingFactId] = useState<string | null>(null);
  const [editSummary, setEditSummary] = useState("");
  const [editStatus, setEditStatus] = useState<LearnerMemoryFact["status"]>("OBSERVED");
  const [busyFactId, setBusyFactId] = useState<string | null>(null);
  const [wipeModalOpen, setWipeModalOpen] = useState(false);
  const [wipingMemory, setWipingMemory] = useState(false);

  const [roleplaySessions, setRoleplaySessions] = useState<RoleplaySessionSummary[]>([]);
  const [pronunciationItems, setPronunciationItems] = useState<PronunciationDiagnosticSummary[]>([]);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [busyPronId, setBusyPronId] = useState<string | null>(null);

  const [consentSaving, setConsentSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const [eraseModalOpen, setEraseModalOpen] = useState(false);
  const [eraseConfirmText, setEraseConfirmText] = useState("");
  const [erasingAccount, setErasingAccount] = useState(false);
  const [eraseError, setEraseError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setPageError(null);
    setAiDegraded(null);
    setSpeakingError(null);

    const [userRes, memoryRes, roleplayRes, pronRes] = await Promise.allSettled([
      fetchUser(true),
      listAssistantMemory({
        skill: skillFilter || undefined,
        status_filter: statusFilter || undefined,
      }),
      listRoleplaySessions(20),
      listPronunciationSummaries(),
    ]);

    const currentUser = userRes.status === "fulfilled" ? userRes.value : null;

    if (memoryRes.status === "fulfilled") {
      setFacts(Array.isArray(memoryRes.value?.facts) ? memoryRes.value.facts : []);
    } else {
      setFacts([]);
      setAiDegraded(formatAssistantError(memoryRes.reason));
    }

    let speakingFailed = false;
    if (roleplayRes.status === "fulfilled") {
      setRoleplaySessions(Array.isArray(roleplayRes.value) ? roleplayRes.value : []);
    } else {
      setRoleplaySessions([]);
      speakingFailed = true;
    }

    if (pronRes.status === "fulfilled") {
      setPronunciationItems(Array.isArray(pronRes.value) ? pronRes.value : []);
    } else {
      setPronunciationItems([]);
      speakingFailed = true;
    }

    if (speakingFailed) {
      setSpeakingError("Speaking history service is temporarily unavailable. Please retry.");
    }

    if (
      !currentUser &&
      memoryRes.status === "rejected" &&
      roleplayRes.status === "rejected" &&
      pronRes.status === "rejected"
    ) {
      setPageError(
        "Unable to load your privacy and memory controls right now. Check your connection and retry."
      );
    }

    setLoading(false);
  }, [fetchUser, skillFilter, statusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!wipeModalOpen && !eraseModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (wipeModalOpen && !wipingMemory) {
        setWipeModalOpen(false);
      }
      if (eraseModalOpen && !erasingAccount) {
        setEraseModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [wipeModalOpen, wipingMemory, eraseModalOpen, erasingAccount]);

  const handleToggleConsent = async () => {
    if (consentSaving) return;
    setConsentSaving(true);
    setFeedback(null);
    const nextConsent = !(user?.consentAiMemory ?? false);
    try {
      await updateMeProfile({ consentAiMemory: nextConsent });
      setFeedback({
        type: "success",
        text: nextConsent
          ? "AI learning memory enabled for future sessions."
          : "AI learning memory paused. Existing facts remain editable below.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Failed to update AI memory consent preference. Please retry.",
      });
    } finally {
      setConsentSaving(false);
    }
  };

  const startEditFact = (fact: LearnerMemoryFact) => {
    setEditingFactId(fact.id);
    setEditSummary(fact.summary);
    setEditStatus(fact.status);
    setFeedback(null);
  };

  const handleSaveFact = async (factId: string) => {
    if (busyFactId || !editSummary.trim()) return;
    setBusyFactId(factId);
    setFeedback(null);
    try {
      const updated = await patchAssistantMemory(factId, {
        summary: editSummary.trim(),
        status: editStatus,
      });
      setFacts((prev) => prev.map((f) => (f.id === factId ? updated : f)));
      setEditingFactId(null);
      setFeedback({ type: "success", text: "Memory fact updated." });
    } catch (err) {
      setFeedback({ type: "error", text: formatAssistantError(err) });
    } finally {
      setBusyFactId(null);
    }
  };

  const handleDeleteFact = async (factId: string) => {
    if (busyFactId) return;
    setBusyFactId(factId);
    setFeedback(null);
    try {
      await deleteAssistantMemoryFact(factId);
      setFacts((prev) => prev.filter((f) => f.id !== factId));
      setFeedback({ type: "success", text: "Memory fact deleted." });
    } catch (err) {
      setFeedback({ type: "error", text: formatAssistantError(err) });
    } finally {
      setBusyFactId(null);
    }
  };

  const handleWipeAllAiMemory = async () => {
    if (wipingMemory) return;
    setWipingMemory(true);
    setFeedback(null);
    try {
      await wipeAssistantMemory();
      clearAllRoleplayOutboxes();
      const clientCleared = clearAssistantSessionForUser(user?.id ?? null);
      setFacts([]);
      setWipeModalOpen(false);
      setFeedback(clientCleared ? {
        type: "success",
        text: "All saved AI Tutor memories have been cleared.",
      } : {
        type: "error",
        text: "Server memories were cleared, but browser chat storage could not be fully cleared. Clear this site's browser data to finish.",
      });
    } catch (err) {
      setWipeModalOpen(false);
      setFeedback({ type: "error", text: formatAssistantError(err) });
    } finally {
      setWipingMemory(false);
    }
  };

  const handleDeleteRoleplaySession = async (id: string) => {
    if (busySessionId) return;
    setBusySessionId(id);
    setFeedback(null);
    try {
      await deleteRoleplaySession(id);
      clearAllRoleplayOutboxes();
      setRoleplaySessions((prev) => prev.filter((s) => s.id !== id));
      setFeedback({
        type: "success",
        text: "Speaking session and its AI coaching memory deleted.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Could not delete speaking session and its AI memory. Please retry.",
      });
    } finally {
      setBusySessionId(null);
    }
  };

  const handleDeletePronunciation = async (id: string) => {
    if (busyPronId) return;
    setBusyPronId(id);
    setFeedback(null);
    try {
      await deletePronunciation(id);
      setPronunciationItems((prev) => prev.filter((p) => p.analysisId !== id && p.id !== id));
      setFeedback({ type: "success", text: "Pronunciation record deleted." });
    } catch {
      setFeedback({
        type: "error",
        text: "Could not delete pronunciation record. Please retry.",
      });
    } finally {
      setBusyPronId(null);
    }
  };

  const handleEraseAccount = async () => {
    if (erasingAccount || eraseConfirmText.trim().toUpperCase() !== "DELETE") return;
    setErasingAccount(true);
    setEraseError(null);
    try {
      await deleteMe();
      wipeAllClientAuthAndStorage();
      router.replace("/auth/login?erased=1");
    } catch {
      setEraseError(
        "Account erasure failed on the server. Your account was not deleted — please retry."
      );
      setErasingAccount(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6 animate-pulse">
        <div className="h-9 w-72 rounded-xl bg-[var(--border)]" />
        <div className="h-32 rounded-[2rem] border-[3px] border-[var(--border)] bg-white" />
        <div className="h-64 rounded-[2rem] border-[3px] border-[var(--border)] bg-white" />
      </div>
    );
  }

  if (pageError) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8">
        <div
          role="alert"
          className="rounded-[2rem] border-[3px] border-[#FDA4AF] bg-white p-7 text-center space-y-4"
        >
          <span className="inline-flex items-center rounded-full border-2 border-[#FDA4AF] bg-[#FFF1F2] px-3 py-1 text-xs font-bold text-[#B91C1C]">
            Service Error
          </span>
          <h1 className="text-2xl font-extrabold text-[var(--foreground)]">
            Memory &amp; Privacy unavailable
          </h1>
          <p className="text-sm font-medium text-[var(--text-body)]">{pageError}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[var(--primary-hover)] bg-[var(--primary)] px-6 text-sm font-bold text-white cursor-pointer"
            >
              Retry
            </button>
            <Link
              href="/profile"
              className="inline-flex h-11 items-center justify-center rounded-full border-2 border-[var(--border)] bg-white px-6 text-sm font-bold text-[var(--foreground)]"
            >
              Back to Profile
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const consentEnabled = user?.consentAiMemory ?? false;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold text-[var(--primary)]">
            Privacy &amp; Data Controls
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--foreground)]">
            AI Memory &amp; Privacy
          </h1>
          <p className="mt-1 text-sm text-[var(--text-body)]">
            Inspect, edit, or delete what the AI Tutor remembers about your IELTS study habits, remove speaking session logs, or delete your account.
          </p>
        </div>
        <Link
          href="/profile"
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-full border-2 border-[var(--border)] bg-white px-4 text-sm font-bold text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
        >
          Back to Profile
        </Link>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`rounded-2xl border-2 px-4 py-3 text-sm font-bold ${
            feedback.type === "error"
              ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
              : "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Consent Toggle Card */}
      <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[var(--foreground)]">
            Long-term AI Memory Consent
          </h2>
          <p className="text-sm text-[var(--text-body)]">
            Allow Langfens AI Tutor to save recurring error patterns across sessions for personalized coaching.
          </p>
        </div>
        <button
          type="button"
          onClick={handleToggleConsent}
          disabled={consentSaving}
          aria-pressed={consentEnabled}
          className={`inline-flex h-10 shrink-0 items-center justify-center rounded-full border-2 px-5 text-sm font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
            consentEnabled
              ? "border-[#1D4ED8] bg-[#2563EB] text-white"
              : "border-[var(--border)] bg-[#F1F5F9] text-[#334155]"
          }`}
        >
          {consentSaving
            ? "Saving..."
            : consentEnabled
              ? "Memory Enabled (Pause)"
              : "Memory Paused (Enable)"}
        </button>
      </section>

      {/* AI Tutor Memory Facts */}
      <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[var(--foreground)]">
              What the AI Tutor Remembers
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Observed notes are seen once, Recurring appear across 2+ sessions, and Resolved are skills you&apos;ve mastered.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWipeModalOpen(true)}
            disabled={wipingMemory || Boolean(aiDegraded)}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 text-xs font-bold text-[#DC2626] hover:bg-[#FEE2E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {wipingMemory ? "Clearing..." : "Clear All AI Memory"}
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="memory-skill-filter" className="block text-xs font-bold text-[#334155] mb-1">
              Filter by skill
            </label>
            <select
              id="memory-skill-filter"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              className="duo-input h-10 w-full px-3 text-sm font-semibold text-[#0F172A]"
            >
              <option value="">All skills</option>
              <option value="speaking">Speaking</option>
              <option value="pronunciation">Pronunciation</option>
              <option value="writing">Writing</option>
              <option value="reading">Reading</option>
              <option value="listening">Listening</option>
              <option value="grammar">Grammar</option>
              <option value="vocabulary">Vocabulary</option>
            </select>
          </div>
          <div>
            <label htmlFor="memory-status-filter" className="block text-xs font-bold text-[#334155] mb-1">
              Filter by status
            </label>
            <select
              id="memory-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="duo-input h-10 w-full px-3 text-sm font-semibold text-[#0F172A]"
            >
              <option value="">All statuses</option>
              <option value="OBSERVED">Observed</option>
              <option value="RECURRING">Recurring</option>
              <option value="RESOLVED_SKILL">Resolved Skill</option>
            </select>
          </div>
        </div>

        {aiDegraded ? (
          <div
            role="alert"
            className="rounded-2xl border-2 border-[#FCD34D] bg-[#FFFBEB] p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#92400E]">
                AI Memory service temporarily unavailable
              </p>
              <p className="text-xs text-[#92400E]">{aiDegraded}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border-2 border-[#F59E0B] bg-white px-4 text-xs font-bold text-[#92400E] cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : facts.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--background)] p-8 text-center">
            <p className="text-sm font-bold text-[var(--foreground)]">
              {skillFilter || statusFilter
                ? "No memory facts match the selected filters"
                : "No saved AI memory facts yet"}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {skillFilter || statusFilter
                ? "Try clearing or adjusting your skill and status filters to view other saved memory facts."
                : "As you practice with the AI Tutor, recurring patterns you allow will appear here for full inspection."}
            </p>
            {(skillFilter || statusFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSkillFilter("");
                  setStatusFilter("");
                }}
                className="mt-3 inline-flex h-8 items-center rounded-full border-2 border-[var(--border)] bg-white px-3.5 text-xs font-bold text-[#334155] hover:border-[var(--primary)] hover:text-[var(--primary)] cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {facts.map((fact) => {
              const isEditing = editingFactId === fact.id;
              const isBusy = busyFactId === fact.id;

              return (
                <div
                  key={fact.id}
                  className="rounded-2xl border-2 border-[var(--border)] bg-[var(--background)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border-2 border-[#93C5FD] bg-white px-2.5 py-0.5 text-xs font-bold capitalize text-[#1D4ED8]">
                        {fact.skill}
                      </span>
                      <span
                        className={`rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${
                          STATUS_BADGE[fact.status] ?? STATUS_BADGE.OBSERVED
                        }`}
                      >
                        {formatMemoryStatus(fact.status)}
                      </span>
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        {formatMemoryTopic(fact.topic)}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                      {fact.observation_count === 1
                        ? "Seen once"
                        : `Seen ${fact.observation_count} times`}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="space-y-3">
                      <textarea
                        rows={2}
                        value={editSummary}
                        onChange={(e) => setEditSummary(e.target.value)}
                        aria-label="Edit memory summary"
                        className="duo-input w-full p-3 text-sm text-[#0F172A]"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(e.target.value as LearnerMemoryFact["status"])
                          }
                          aria-label="Edit memory status"
                          className="duo-input h-9 px-3 text-xs font-bold text-[#0F172A]"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {formatMemoryStatus(opt)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleSaveFact(fact.id)}
                          disabled={isBusy || !editSummary.trim()}
                          className="inline-flex h-9 items-center rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] px-4 text-xs font-bold text-white cursor-pointer"
                        >
                          {isBusy ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFactId(null)}
                          className="inline-flex h-9 items-center rounded-full border-2 border-[var(--border)] bg-white px-4 text-xs font-bold text-[#334155] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <p className="text-sm text-[var(--text-body)] leading-relaxed">
                        {fact.summary}
                      </p>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEditFact(fact)}
                          disabled={isBusy}
                          className="inline-flex h-8 items-center rounded-full border-2 border-[var(--border)] bg-white px-3 text-xs font-bold text-[#334155] hover:border-[var(--primary)] hover:text-[var(--primary)] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFact(fact.id)}
                          disabled={isBusy}
                          className="inline-flex h-8 items-center rounded-full border-2 border-[#FDA4AF] bg-white px-3 text-xs font-bold text-[#DC2626] hover:bg-[#FFF1F2] cursor-pointer"
                        >
                          {isBusy ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Speaking Session & Pronunciation Memories */}
      <section className="rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[var(--foreground)]">
            Speaking &amp; Roleplay Session Memories
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Deleting a speaking session permanently removes its saved transcript and AI coaching memory.
          </p>
        </div>

        {speakingError && (
          <div
            role="alert"
            className="rounded-2xl border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 flex items-center justify-between gap-3"
          >
            <span className="text-xs sm:text-sm font-bold text-[#B91C1C]">
              {speakingError}
            </span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="rounded-full border-2 border-[#FDA4AF] bg-white px-3 py-1 text-xs font-bold text-[#B91C1C] cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {!speakingError && roleplaySessions.length === 0 && pronunciationItems.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--background)] p-6 text-center text-xs sm:text-sm text-[var(--text-muted)]">
            No speaking roleplay sessions or pronunciation logs stored.
          </div>
        ) : (
          <div className="space-y-3">
            {roleplaySessions.map((session) => (
              <div
                key={session.id}
                className="rounded-2xl border-2 border-[var(--border)] bg-[var(--background)] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[var(--foreground)]">
                    {session.scenarioTitle || session.scenarioSlug}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Roleplay session · {session.turnCount}{" "}
                    {session.turnCount === 1 ? "turn" : "turns"} · Updated{" "}
                    {new Date(session.updatedAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteRoleplaySession(session.id)}
                  disabled={busySessionId === session.id}
                  className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border-2 border-[#FDA4AF] bg-white px-3.5 text-xs font-bold text-[#DC2626] hover:bg-[#FFF1F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 cursor-pointer disabled:opacity-60"
                >
                  {busySessionId === session.id ? "Deleting..." : "Delete Session"}
                </button>
              </div>
            ))}

            {pronunciationItems.map((item) => {
              const targetId = item.analysisId || item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border-2 border-[var(--border)] bg-[var(--background)] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-[var(--foreground)]">
                      Read-Aloud Diagnostic ({item.accent?.toUpperCase() || "US"})
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {item.phonesAnalyzed}/{item.phonesTotal} speech sounds analyzed ·{" "}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeletePronunciation(targetId)}
                    disabled={busyPronId === targetId}
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border-2 border-[#FDA4AF] bg-white px-3.5 text-xs font-bold text-[#DC2626] hover:bg-[#FFF1F2] cursor-pointer disabled:opacity-60"
                  >
                    {busyPronId === targetId ? "Deleting..." : "Delete Record"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Danger Zone: Delete Account */}
      <section className="rounded-[2rem] border-[3px] border-[#FDA4AF] bg-[#FFF1F2] p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[#991B1B]">
            Delete Account
          </h2>
          <p className="text-sm text-[#7F1D1D]">
            Permanently delete your account, study history, writing/speaking submissions, XP, and all AI memory across every Langfens service. This action cannot be undone.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEraseConfirmText("");
            setEraseError(null);
            setEraseModalOpen(true);
          }}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full border-2 border-[#B91C1C] bg-[#DC2626] px-6 text-sm font-bold text-white hover:bg-[#B91C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 cursor-pointer"
        >
          Delete Account
        </button>
      </section>

      {/* Clear All AI Memory Confirmation Modal */}
      {wipeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wipe-modal-title"
          onClick={() => {
            if (!wipingMemory) setWipeModalOpen(false);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[2rem] border-[3px] border-[#FDA4AF] bg-white p-6 sm:p-7 space-y-4"
          >
            <h3 id="wipe-modal-title" className="text-xl font-extrabold text-[#991B1B]">
              Clear all AI Tutor memory?
            </h3>
            <p className="text-sm text-[var(--text-body)]">
              This permanently removes all saved AI Tutor memory notes and speaking coaching memories. Your test history and scores will stay intact.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setWipeModalOpen(false)}
                disabled={wipingMemory}
                className="inline-flex h-10 items-center rounded-full border-2 border-[var(--border)] bg-white px-5 text-sm font-bold text-[#334155] hover:border-[var(--primary)] hover:text-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleWipeAllAiMemory()}
                disabled={wipingMemory}
                className="inline-flex h-10 items-center rounded-full border-2 border-[#B91C1C] bg-[#DC2626] px-5 text-sm font-bold text-white hover:bg-[#B91C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {wipingMemory ? "Clearing..." : "Clear All Memory"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Account Deletion Confirmation Modal */}
      {eraseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="erase-modal-title"
          onClick={() => {
            if (!erasingAccount) setEraseModalOpen(false);
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/45 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[2rem] border-[3px] border-[#FDA4AF] bg-white p-6 sm:p-7 space-y-4"
          >
            <h3 id="erase-modal-title" className="text-xl font-extrabold text-[#991B1B]">
              Confirm permanent account deletion
            </h3>
            <p className="text-sm text-[var(--text-body)]">
              Type <span className="font-mono font-bold text-[#DC2626]">DELETE</span> below to erase your account and all learning data permanently.
            </p>
            <input
              type="text"
              value={eraseConfirmText}
              onChange={(e) => setEraseConfirmText(e.target.value)}
              placeholder="Type DELETE"
              aria-label="Confirmation text"
              className="duo-input h-11 w-full px-3.5 text-sm font-bold text-[#0F172A]"
            />
            {eraseError && (
              <p role="alert" className="text-xs font-bold text-[#B91C1C]">
                {eraseError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEraseModalOpen(false)}
                disabled={erasingAccount}
                className="inline-flex h-10 items-center rounded-full border-2 border-[var(--border)] bg-white px-5 text-sm font-bold text-[#334155] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleEraseAccount()}
                disabled={
                  erasingAccount || eraseConfirmText.trim().toUpperCase() !== "DELETE"
                }
                className="inline-flex h-10 items-center rounded-full border-2 border-[#B91C1C] bg-[#DC2626] px-5 text-sm font-bold text-white hover:bg-[#B91C1C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {erasingAccount ? "Erasing..." : "Confirm Erase"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
