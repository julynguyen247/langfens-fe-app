"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apisAi, apisSpeaking } from "@/utils/api.customize";
import { getStoredAdminUser, isAdminRole } from "@/app/admin/_lib/adminAuth";
import Modal from "@/components/Modal";
import {
  AdminDegradedAiBanner,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  AdminToast,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface SpeakingExamItem {
  id: string;
  title: string;
  taskText: string;
  examType: number | string;
  level?: string | null;
  tag?: string | null;
  imageUrl?: string | null;
  createdAt: string;
}

interface RoleplayScenarioCms {
  id: string;
  slug: string;
  title: string;
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  ielts_part: "PART_1" | "PART_2" | "PART_3" | "SITUATIONAL";
  context: string;
  user_role: string;
  agent_role: string;
  opening_prompt: string;
  target_vocabulary: string[];
  target_grammar: string[];
  suggested_topics: string[];
  duration_min: number;
  turn_count_target: number;
  is_active: boolean;
}

const SPEAKING_TYPES = [
  { value: 1, label: "SPEAKING_PART1 (Part 1)" },
  { value: 2, label: "SPEAKING_PART2 (Part 2 Cue Card)" },
  { value: 3, label: "SPEAKING_PART3 (Part 3 Discussion)" },
  { value: 0, label: "TOEIC Speaking" },
] as const;

function formatSpeakingType(val: number | string): string {
  if (val === 1 || val === "SPEAKING_PART1") return "SPEAKING_PART1";
  if (val === 2 || val === "SPEAKING_PART2") return "SPEAKING_PART2";
  if (val === 3 || val === "SPEAKING_PART3") return "SPEAKING_PART3";
  if (val === 0 || val === "TOEIC") return "TOEIC";
  return String(val);
}

function normalizeSpeakingTypeNum(val: number | string): number {
  if (val === 2 || val === "SPEAKING_PART2") return 2;
  if (val === 3 || val === "SPEAKING_PART3") return 3;
  if (val === 0 || val === "TOEIC") return 0;
  return 1;
}

const SAMPLE_RQ2_SPEAKING = JSON.stringify(
  {
    exams: [
      {
        title: "Part 2: Describe a Memorable Technological Innovation",
        taskText:
          "Describe a piece of technology you find particularly useful. You should say: what it is, when you started using it, how it helps you, and explain why it is important.",
        examType: 2,
        level: "B2",
        tag: "technology",
      },
    ],
  },
  null,
  2
);

export default function AdminSpeakingPage() {
  const [activeTab, setActiveTab] = useState<"speaking_exams" | "roleplay_cms">("speaking_exams");
  const [isAdmin, setIsAdmin] = useState(false);

  const [exams, setExams] = useState<SpeakingExamItem[]>([]);
  const [scenarios, setScenarios] = useState<RoleplayScenarioCms[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiDegraded, setAiDegraded] = useState(false);
  const [search, setSearch] = useState("");

  // Speaking Exam modal
  const [editingExam, setEditingExam] = useState<SpeakingExamItem | null>(null);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [savingExam, setSavingExam] = useState(false);
  const [examForm, setExamForm] = useState({
    title: "",
    taskText: "",
    examType: 1,
    level: "B2",
    tag: "",
    imageUrl: "",
  });

  // RQ2 Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importJson, setImportJson] = useState(SAMPLE_RQ2_SPEAKING);
  const [importing, setImporting] = useState(false);

  // Roleplay Scenario CMS modal
  const [editingScenario, setEditingScenario] = useState<RoleplayScenarioCms | null>(null);
  const [scenarioModalOpen, setScenarioModalOpen] = useState(false);
  const [savingScenario, setSavingScenario] = useState(false);
  const [scenarioForm, setScenarioForm] = useState({
    slug: "",
    title: "",
    difficulty: "INTERMEDIATE" as "BEGINNER" | "INTERMEDIATE" | "ADVANCED",
    ieltsPart: "PART_1" as "PART_1" | "PART_2" | "PART_3" | "SITUATIONAL",
    context: "",
    userRole: "",
    agentRole: "",
    openingPrompt: "",
    targetVocabulary: "",
    targetGrammar: "",
    suggestedTopics: "",
    durationMin: 6,
    turnCountTarget: 8,
    isActive: true,
  });

  const [pendingDelete, setPendingDelete] = useState<
    | { kind: "exam"; id: string; title: string }
    | { kind: "scenario"; id: string; title: string }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);

  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const admin = isAdminRole(getStoredAdminUser()?.roles);
    setIsAdmin(admin);
    try {
      const [examsRes, scenariosRes, aiHealthRes] = await Promise.allSettled([
        apisSpeaking.get<{ data?: SpeakingExamItem[] }>("/speaking/admin/exams"),
        apisSpeaking.get<{ scenarios?: RoleplayScenarioCms[] }>(
          admin ? "/speaking/admin/scenarios" : "/speaking/roleplay/scenarios"
        ),
        apisAi.get("/health"),
      ]);
      if (examsRes.status === "rejected" && scenariosRes.status === "rejected") {
        throw examsRes.reason;
      }
      setExams(
        examsRes.status === "fulfilled" && Array.isArray(examsRes.value?.data?.data)
          ? examsRes.value.data.data
          : []
      );
      setScenarios(
        scenariosRes.status === "fulfilled" && Array.isArray(scenariosRes.value?.data?.scenarios)
          ? scenariosRes.value.data.scenarios
          : []
      );
      setAiDegraded(aiHealthRes.status === "rejected");
    } catch (err) {
      setError(extractApiError(err, "Failed to load Speaking & Roleplay CMS"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.taskText.toLowerCase().includes(q) ||
        (e.tag || "").toLowerCase().includes(q)
    );
  }, [exams, search]);

  const filteredScenarios = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return scenarios;
    return scenarios.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.context.toLowerCase().includes(q)
    );
  }, [scenarios, search]);

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExam(true);
    try {
      const createdBy = getStoredAdminUser()?.id || "00000000-0000-0000-0000-000000000000";
      if (editingExam) {
        await apisSpeaking.put(`/speaking/admin/exams/${editingExam.id}`, {
          title: examForm.title.trim(),
          taskText: examForm.taskText.trim(),
          examType: examForm.examType,
          level: examForm.level.trim() || "B2",
          tag: examForm.tag.trim() || null,
          imageUrl: examForm.imageUrl.trim() || null,
        });
        showToast("Speaking exam updated", "success");
      } else {
        await apisSpeaking.post("/speaking/admin/exams", {
          title: examForm.title.trim(),
          taskText: examForm.taskText.trim(),
          examType: examForm.examType,
          level: examForm.level.trim() || "B2",
          tag: examForm.tag.trim() || null,
          imageUrl: examForm.imageUrl.trim() || "",
          createdAt: new Date().toISOString(),
          createdBy,
        });
        showToast("Speaking exam created", "success");
      }
      setExamModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err, "Failed to save speaking exam"), "error");
    } finally {
      setSavingExam(false);
    }
  };

  const handleImportRq2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    try {
      const parsed = JSON.parse(importJson);
      const body = Array.isArray(parsed) ? { exams: parsed } : parsed;
      await apisSpeaking.post("/speaking/admin/exams/import", body);
      showToast("RQ2 SpeakingExam batch imported", "success");
      setImportOpen(false);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err, "RQ2 Speaking import failed"), "error");
    } finally {
      setImporting(false);
    }
  };

  const handleSaveScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingScenario(true);
    try {
      const splitList = (s: string) =>
        s
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
      const payload = {
        slug: scenarioForm.slug.trim().toLowerCase(),
        title: scenarioForm.title.trim(),
        difficulty: scenarioForm.difficulty,
        ieltsPart: scenarioForm.ieltsPart,
        context: scenarioForm.context.trim(),
        userRole: scenarioForm.userRole.trim(),
        agentRole: scenarioForm.agentRole.trim(),
        openingPrompt: scenarioForm.openingPrompt.trim(),
        targetVocabulary: splitList(scenarioForm.targetVocabulary),
        targetGrammar: splitList(scenarioForm.targetGrammar),
        suggestedTopics: splitList(scenarioForm.suggestedTopics),
        durationMin: Number(scenarioForm.durationMin) || 6,
        turnCountTarget: Number(scenarioForm.turnCountTarget) || 8,
        isActive: scenarioForm.isActive,
      };
      if (editingScenario) {
        await apisSpeaking.put(`/speaking/admin/scenarios/${editingScenario.id}`, payload);
        showToast("Roleplay scenario updated", "success");
      } else {
        await apisSpeaking.post("/speaking/admin/scenarios", payload);
        showToast("Roleplay scenario created", "success");
      }
      setScenarioModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err, "Failed to save roleplay scenario"), "error");
    } finally {
      setSavingScenario(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "exam") {
        await apisSpeaking.delete(`/speaking/admin/exams/${pendingDelete.id}`);
        showToast("Speaking exam deleted", "success");
      } else {
        await apisSpeaking.delete(`/speaking/admin/scenarios/${pendingDelete.id}`);
        showToast("Roleplay scenario deleted", "success");
      }
      setPendingDelete(null);
      await loadData();
    } catch (err) {
      showToast(extractApiError(err, "Delete failed"), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Editorial • Speaking & Roleplay CMS"
        title="Speaking Bank & Roleplay Scenarios"
        description="Manage IELTS Speaking Part 1/2/3 tasks, RQ2 SpeakingExam imports, and AI Roleplay scenario CMS."
        actions={
          <>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
            >
              Import RQ2 SpeakingExam JSON
            </button>
            {activeTab === "speaking_exams" ? (
              <button
                type="button"
                onClick={() => {
                  setEditingExam(null);
                  setExamForm({ title: "", taskText: "", examType: 1, level: "B2", tag: "", imageUrl: "" });
                  setExamModalOpen(true);
                }}
                className="duo-btn-primary h-10 px-4 text-xs cursor-pointer"
              >
                New Speaking Task
              </button>
            ) : (
              isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingScenario(null);
                    setScenarioForm({
                      slug: "",
                      title: "",
                      difficulty: "INTERMEDIATE",
                      ieltsPart: "PART_1",
                      context: "",
                      userRole: "IELTS Candidate",
                      agentRole: "IELTS Examiner",
                      openingPrompt: "",
                      targetVocabulary: "",
                      targetGrammar: "",
                      suggestedTopics: "",
                      durationMin: 6,
                      turnCountTarget: 8,
                      isActive: true,
                    });
                    setScenarioModalOpen(true);
                  }}
                  className="duo-btn-primary h-10 px-4 text-xs cursor-pointer"
                >
                  New Roleplay Scenario
                </button>
              )
            )}
          </>
        }
      />

      {aiDegraded && (
        <AdminDegradedAiBanner
          message="AI Speaking / Pronunciation / Roleplay runtime is currently degraded."
          detail="Speaking Bank & Roleplay Scenario CMS records in PostgreSQL remain editable."
          onRetry={() => void loadData()}
        />
      )}

      <div className="duo-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="duo-card-sm bg-[#F8FAFC] p-1 grid grid-cols-2 sm:inline-flex items-center gap-1 w-full sm:w-auto sm:self-start">
          <button
            type="button"
            onClick={() => setActiveTab("speaking_exams")}
            className={`min-h-9 py-1.5 px-2.5 sm:px-3 leading-tight text-center rounded-[10px] text-xs border-2 cursor-pointer ${
              activeTab === "speaking_exams"
                ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                : "border-transparent text-[#334155] font-semibold"
            }`}
          >
            Speaking Exams ({exams.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("roleplay_cms")}
            className={`min-h-9 py-1.5 px-2.5 sm:px-3 leading-tight text-center rounded-[10px] text-xs border-2 cursor-pointer ${
              activeTab === "roleplay_cms"
                ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                : "border-transparent text-[#334155] font-semibold"
            }`}
          >
            Roleplay Scenarios ({scenarios.length})
          </button>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tasks or scenarios..."
          className="duo-input h-10 w-full sm:w-80 px-3.5 text-sm"
        />
      </div>

      {loading ? (
        <AdminLoadingState label="Loading Speaking & Roleplay CMS..." />
      ) : error ? (
        <AdminErrorState message={error} onRetry={() => void loadData()} />
      ) : activeTab === "speaking_exams" ? (
        filteredExams.length === 0 ? (
          <AdminEmptyState
            title="No speaking prompts found"
            description="Create a Speaking task or import an RQ2 SpeakingExam batch."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredExams.map((ex) => (
              <div key={ex.id} className="duo-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F5F3FF] text-[#7C3AED] border-2 border-[#C4B5FD]">
                      {formatSpeakingType(ex.examType)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {ex.level && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                          {ex.level}
                        </span>
                      )}
                      {ex.tag && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]">
                          {ex.tag}
                        </span>
                      )}
                    </div>
                  </div>
                  <h2 className="text-base font-bold text-[#0F172A]">{ex.title}</h2>
                  <p className="text-xs text-[#334155] line-clamp-3 leading-relaxed">{ex.taskText}</p>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExam(ex);
                      setExamForm({
                        title: ex.title,
                        taskText: ex.taskText,
                        examType: normalizeSpeakingTypeNum(ex.examType),
                        level: ex.level || "B2",
                        tag: ex.tag || "",
                        imageUrl: ex.imageUrl || "",
                      });
                      setExamModalOpen(true);
                    }}
                    className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
                  >
                    Edit
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ kind: "exam", id: ex.id, title: ex.title })}
                      className="h-8 px-3 text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] border-2 border-[#FDA4AF] cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {!isAdmin && (
            <div className="p-3 rounded-[14px] bg-[#EFF6FF] border-2 border-[#93C5FD] text-xs text-[#1D4ED8] font-semibold">
              Read-only view: Roleplay Scenario CMS mutations require the ADMIN role.
            </div>
          )}
          {filteredScenarios.length === 0 ? (
            <AdminEmptyState
              title="No roleplay scenarios found"
              description="Create a Roleplay Scenario to make it available in the Speaking Practice hub."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredScenarios.map((sc) => (
                <div key={sc.id} className="duo-card p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD]">
                          {sc.ielts_part}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1]">
                          {sc.difficulty}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          sc.is_active !== false
                            ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]"
                            : "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
                        }`}
                      >
                        {sc.is_active !== false ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[#0F172A]">{sc.title}</h2>
                    <p className="text-[11px] font-mono text-[#64748B]">{sc.slug}</p>
                    <p className="text-xs text-[#334155] line-clamp-2">{sc.context}</p>
                    <div className="text-[11px] text-[#64748B]">
                      Roles: <strong>{sc.user_role}</strong> ↔ <strong>{sc.agent_role}</strong> ·{" "}
                      {sc.duration_min}m · {sc.turn_count_target} turns
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingScenario(sc);
                          setScenarioForm({
                            slug: sc.slug,
                            title: sc.title,
                            difficulty: sc.difficulty,
                            ieltsPart: sc.ielts_part,
                            context: sc.context,
                            userRole: sc.user_role,
                            agentRole: sc.agent_role,
                            openingPrompt: sc.opening_prompt,
                            targetVocabulary: (sc.target_vocabulary || []).join(", "),
                            targetGrammar: (sc.target_grammar || []).join(", "),
                            suggestedTopics: (sc.suggested_topics || []).join(", "),
                            durationMin: sc.duration_min,
                            turnCountTarget: sc.turn_count_target,
                            isActive: sc.is_active !== false,
                          });
                          setScenarioModalOpen(true);
                        }}
                        className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ kind: "scenario", id: sc.id, title: sc.title })}
                        className="h-8 px-3 text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] border-2 border-[#FDA4AF] cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Speaking Exam Modal */}
      {examModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="duo-card w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editingExam ? "Edit Speaking Task" : "Create Speaking Task"}
              </h2>
              <button
                type="button"
                onClick={() => setExamModalOpen(false)}
                className="text-xs font-bold text-[#64748B] cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveExam} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Title *</label>
                <input
                  required
                  value={examForm.title}
                  onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                  className="duo-input h-9 w-full px-3 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Part</label>
                  <select
                    value={examForm.examType}
                    onChange={(e) => setExamForm({ ...examForm, examType: Number(e.target.value) })}
                    className="duo-input h-9 w-full px-2.5 text-xs"
                  >
                    {SPEAKING_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Level</label>
                  <input
                    value={examForm.level}
                    onChange={(e) => setExamForm({ ...examForm, level: e.target.value })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Tag</label>
                  <input
                    value={examForm.tag}
                    onChange={(e) => setExamForm({ ...examForm, tag: e.target.value })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Cue Card / Prompt *</label>
                <textarea
                  required
                  rows={4}
                  value={examForm.taskText}
                  onChange={(e) => setExamForm({ ...examForm, taskText: e.target.value })}
                  className="duo-input w-full p-3 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setExamModalOpen(false)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={savingExam} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">
                  {savingExam ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Roleplay Scenario Modal */}
      {scenarioModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="duo-card w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editingScenario ? "Edit Roleplay Scenario" : "Create Roleplay Scenario"}
              </h2>
              <button
                type="button"
                onClick={() => setScenarioModalOpen(false)}
                className="text-xs font-bold text-[#64748B] cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleSaveScenario} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Slug *</label>
                  <input
                    required
                    value={scenarioForm.slug}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, slug: e.target.value })}
                    placeholder="e.g. airport-check-in"
                    className="duo-input h-9 w-full px-3 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Title *</label>
                  <input
                    required
                    value={scenarioForm.title}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, title: e.target.value })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Difficulty</label>
                  <select
                    value={scenarioForm.difficulty}
                    onChange={(e) =>
                      setScenarioForm({
                        ...scenarioForm,
                        difficulty: e.target.value as "BEGINNER" | "INTERMEDIATE" | "ADVANCED",
                      })
                    }
                    className="duo-input h-9 w-full px-3 text-xs"
                  >
                    <option value="BEGINNER">BEGINNER</option>
                    <option value="INTERMEDIATE">INTERMEDIATE</option>
                    <option value="ADVANCED">ADVANCED</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">IELTS Part</label>
                  <select
                    value={scenarioForm.ieltsPart}
                    onChange={(e) =>
                      setScenarioForm({
                        ...scenarioForm,
                        ieltsPart: e.target.value as "PART_1" | "PART_2" | "PART_3" | "SITUATIONAL",
                      })
                    }
                    className="duo-input h-9 w-full px-3 text-xs"
                  >
                    <option value="PART_1">PART_1</option>
                    <option value="PART_2">PART_2</option>
                    <option value="PART_3">PART_3</option>
                    <option value="SITUATIONAL">SITUATIONAL</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">User Role *</label>
                  <input
                    required
                    value={scenarioForm.userRole}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, userRole: e.target.value })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Agent Role *</label>
                  <input
                    required
                    value={scenarioForm.agentRole}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, agentRole: e.target.value })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Context *</label>
                <textarea
                  required
                  rows={2}
                  value={scenarioForm.context}
                  onChange={(e) => setScenarioForm({ ...scenarioForm, context: e.target.value })}
                  className="duo-input w-full p-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Opening Prompt *</label>
                <textarea
                  required
                  rows={2}
                  value={scenarioForm.openingPrompt}
                  onChange={(e) => setScenarioForm({ ...scenarioForm, openingPrompt: e.target.value })}
                  className="duo-input w-full p-2.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Target Vocab (CSV)</label>
                  <input
                    value={scenarioForm.targetVocabulary}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, targetVocabulary: e.target.value })}
                    className="duo-input h-9 w-full px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Target Grammar (CSV)</label>
                  <input
                    value={scenarioForm.targetGrammar}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, targetGrammar: e.target.value })}
                    className="duo-input h-9 w-full px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Suggested Topics (CSV)</label>
                  <input
                    value={scenarioForm.suggestedTopics}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, suggestedTopics: e.target.value })}
                    className="duo-input h-9 w-full px-2.5 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 items-center">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Duration (Min)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={scenarioForm.durationMin}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, durationMin: Number(e.target.value) })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Target Turns</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={scenarioForm.turnCountTarget}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, turnCountTarget: Number(e.target.value) })}
                    className="duo-input h-9 w-full px-3 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-[#334155] pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scenarioForm.isActive}
                    onChange={(e) => setScenarioForm({ ...scenarioForm, isActive: e.target.checked })}
                  />
                  <span>Active in catalog</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button type="button" onClick={() => setScenarioModalOpen(false)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={savingScenario} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">
                  {savingScenario ? "Saving..." : "Save Scenario"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RQ2 Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">Import RQ2 SpeakingExam JSON</h2>
              <button type="button" onClick={() => setImportOpen(false)} className="text-xs font-bold text-[#64748B] cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleImportRq2} className="space-y-3">
              <textarea
                rows={12}
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                className="duo-input w-full p-3 text-xs font-mono"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setImportOpen(false)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={importing} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">
                  {importing ? "Importing..." : "Import SpeakingExams"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Modal
        open={pendingDelete !== null}
        onClose={() => !deleting && setPendingDelete(null)}
        title={pendingDelete?.kind === "exam" ? "Delete Speaking Task?" : "Delete Roleplay Scenario?"}
        footer={
          <>
            <button type="button" onClick={() => setPendingDelete(null)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteConfirm()}
              className="h-9 px-4 text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] text-white cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#334155]">
          Delete &ldquo;{pendingDelete?.title}&rdquo;? This cannot be undone.
        </p>
      </Modal>

      <AdminToast toast={toast} />
    </div>
  );
}
