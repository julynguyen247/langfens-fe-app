"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  approveExamRevision,
  getExamReviewStatus,
  getFullExamForEditor,
  getQuestionsBySection,
  getSectionsByExam,
  updateExam,
  createSection,
  updateSection,
  deleteSection,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  createOption,
  updateOption,
  deleteOption,
  uploadSectionAudio,
} from "@/app/admin/_lib/adminApi";
import { getStoredAdminUser, isAdminRole } from "@/app/admin/_lib/adminAuth";
import {
  AdminExamUpdate,
  AdminQuestionUpdate,
  AdminQuestionUpsert,
  AdminSectionUpdate,
  AdminSectionUpsert,
  ExamCategory,
  ExamLevel,
  ExamReviewInfo,
  ExamStatus,
  InternalDeliveryExam,
  InternalDeliveryQuestion,
  InternalDeliverySection,
  QuestionSkill,
  QuestionType,
} from "@/app/admin/_lib/types";
import { QuestionEditor } from "./_components/QuestionEditor";
import { SectionEditorModal } from "./_components/SectionEditorModal";
import { QuestionTypeCardPicker } from "./_components/QuestionTypeCardPicker";
import { QuestionImporter } from "./_components/QuestionImporter";
import { AiAuthorModal } from "./_components/AiAuthorModal";
import { validateSection } from "@/app/admin/_lib/validation";
import { resolveSectionPassage } from "@/app/admin/_lib/questionGeneration";
import {
  acceptPaper,
  publishPaper,
  rejectPaper,
} from "@/app/admin/exams/reading-paper/readingPaperApi";
import { FeedbackModal } from "@/app/admin/exams/reading-paper/FeedbackModal";
import Modal from "@/components/Modal";
function extractErrorStatus(err: unknown): number | null {
  if (err && typeof err === "object" && "response" in err && err.response && typeof err.response === "object") {
    const status = (err.response as { status?: unknown }).status;
    return typeof status === "number" ? status : null;
  }
  return null;
}

function extractErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    if ("response" in err && err.response && typeof err.response === "object") {
      const resp = err.response;
      if ("data" in resp && resp.data && typeof resp.data === "object") {
        const data = resp.data;
        if ("message" in data && typeof data.message === "string") {
          return data.message;
        }
      }
    } else if ("message" in err && typeof err.message === "string") {
      return err.message;
    }
  }
  return "An unexpected error occurred";
}

function normalizeExamStatus(status?: string | null): string {
  if (!status || !status.trim()) return ExamStatus.Draft;
  const upper = status.trim().toUpperCase();
  const valid = Object.values(ExamStatus) as string[];
  return valid.includes(upper) ? upper : ExamStatus.Draft;
}

function normalizeExamLevel(level?: string | null): string {
  if (!level || !level.trim()) return ExamLevel.B2;
  const trimmed = level.trim();
  const matched = (Object.values(ExamLevel) as string[]).find(
    (v) => v.toUpperCase() === trimmed.toUpperCase()
  );
  return matched ?? trimmed;
}

function normalizeExamCategory(category?: string | null): string {
  if (!category || !category.trim()) return ExamCategory.IELTS;
  const trimmed = category.trim();
  const matched = (Object.values(ExamCategory) as string[]).find(
    (v) => v.toUpperCase() === trimmed.toUpperCase()
  );
  return matched ?? trimmed;
}

function SelectChevron() {
  return (
    <svg
      className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export default function AdminExamEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const examId = resolvedParams.id;

  const [exam, setExam] = useState<InternalDeliveryExam | null>(null);
  const [reviewInfo, setReviewInfo] = useState<ExamReviewInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvingRevision, setApprovingRevision] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publish409Message, setPublish409Message] = useState<string | null>(null);
  const [uploadingAudioSectionId, setUploadingAudioSectionId] = useState<string | null>(null);
  const [uploadingNewSectionAudio, setUploadingNewSectionAudio] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    const stored = getStoredAdminUser();
    setIsAdminUser(isAdminRole(stored?.roles));
  }, []);

  // Meta edit form state
  const [metaDraft, setMetaDraft] = useState<AdminExamUpdate>({
    Title: "",
    DescriptionMd: "",
    Category: ExamCategory.IELTS,
    Level: ExamLevel.B2,
    DurationMin: 60,
    Status: ExamStatus.Draft,
    ImageUrl: "",
  });
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaSuccess, setMetaSuccess] = useState(false);

  // Add Section Modal State
  const [isAddSectionOpen, setIsAddSectionOpen] = useState(false);
  const [sectionDraft, setSectionDraft] = useState<AdminSectionUpsert>({
    ExamId: examId,
    Title: "",
    InstructionsMd: "",
    PassageMd: "",
    AudioUrl: "",
    TranscriptMd: "",
  });
  const [savingSection, setSavingSection] = useState(false);

  // Edit Section Modal State
  const [editingSection, setEditingSection] = useState<InternalDeliverySection | null>(null);
  const [updatingSection, setUpdatingSection] = useState(false);

  // Add Question Modal State
  const [targetSectionForNewQuestion, setTargetSectionForNewQuestion] = useState<string | null>(null);
  const [newQuestionType, setNewQuestionType] = useState<string>(QuestionType.MultipleChoiceSingle);
  const [newQuestionSkill, setNewQuestionSkill] = useState<string>(QuestionSkill.Reading);

  // Toast notifications
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);
  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  };

  // Question search
  const [questionSearch, setQuestionSearch] = useState("");

  // Bulk import + AI author modals
  const [importSectionId, setImportSectionId] = useState<string | null>(null);
  const [aiModalConfig, setAiModalConfig] = useState<{
    sectionId: string;
    sectionTitle: string;
    sectionPassage: string;
    initialType?: string;
    initialSkill?: string;
    autoGenerate?: boolean;
  } | null>(null);

  // Feedback & curation modal state
  const [curationModalConfig, setCurationModalConfig] = useState<{
    isOpen: boolean;
    mode: "reject" | "accept" | "general" | "edit";
    title: string;
    targetDescription?: string;
    beforeText?: string;
    afterText?: string;
  } | null>(null);
  const [submittingCuration, setSubmittingCuration] = useState(false);

  // Destructive delete confirmation modal state
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: "section"; id: string; title: string }
    | { kind: "question"; id: string; idx?: number }
    | null
  >(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const loadExam = async () => {
    try {
      setLoading(true);
      setError(null);
      const [data, rev] = await Promise.all([
        getFullExamForEditor(examId),
        getExamReviewStatus(examId),
      ]);
      setReviewInfo(rev);
      setPublish409Message(null);
      const sectionsWithFullQuestions = await Promise.all(
        (data.sections || []).map(async (sec) => {
          const fresh = await getQuestionsBySection(sec.id || "").catch(() => []);
          return {
            ...sec,
            questions: (sec.questions || []).map((q) => {
              const full = fresh.find((f) => f.sectionId === q.sectionId && f.idx === q.idx);
              return {
                ...q,
                orderCorrects: full?.orderCorrects ?? q.orderCorrects ?? null,
                shortAnswerAcceptTexts: full?.shortAnswerAcceptTexts ?? q.shortAnswerAcceptTexts ?? null,
                shortAnswerAcceptRegex: full?.shortAnswerAcceptRegex ?? q.shortAnswerAcceptRegex ?? null,
                blankAcceptTexts: full?.blankAcceptTexts ?? q.blankAcceptTexts ?? null,
                blankAcceptRegex: full?.blankAcceptRegex ?? q.blankAcceptRegex ?? null,
                matchPairs: full?.matchPairs ?? q.matchPairs ?? null,
                imageUrl: full?.imageUrl ?? q.imageUrl ?? null,
                groupId: full?.groupId ?? q.groupId ?? null,
                modelAnswers: full?.modelAnswers ?? q.modelAnswers ?? null,
                wordList: full?.wordList ?? q.wordList ?? null,
                kcTag: full?.kcTag ?? q.kcTag ?? null,
                evidenceJson: full?.evidenceJson ?? q.evidenceJson ?? null,
              };
            }),
          };
        })
      );
      const withFull = { ...data, sections: sectionsWithFullQuestions };
      setExam(withFull);
      setMetaDraft({
        Title: data.title || "",
        DescriptionMd: data.descriptionMd || "",
        Category: normalizeExamCategory(data.category),
        Level: normalizeExamLevel(data.level),
        DurationMin: data.durationMin || 60,
        Status: normalizeExamStatus(data.status),
        ImageUrl: data.imageUrl || "",
      });
    } catch (err: unknown) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };


  // Scoped refetch for a single section: co-fetches the section's full
  // question records (including options, blanks, match pairs, ordering,
  // short answers, imageUrl, groupId, modelAnswers, wordList) AND the
  // section-row metadata via `getSectionsByExam`, then splices both into
  // the existing `exam` snapshot so other sections' open question cards
  // don't collapse or flicker. Re-throws on failure so callers can surface
  // a single error toast.
  const loadSection = async (sectionId: string): Promise<void> => {
    const [freshQuestions, adminSections] = await Promise.all([
      getQuestionsBySection(sectionId),
      getSectionsByExam(examId),
    ]);
    setExam((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sections: prev.sections.map((s) => {
          if (s.id !== sectionId) return s;
          const matchingAdminSection = adminSections.find(
            (a) => a.id === sectionId
          );
          const merged = freshQuestions.map((q) => {
            // Carry over OrderCorrects, BlankAcceptTexts, etc. so admin preview
            // and editor see full question data, not just the rendered subset.
            return {
              id: q.id,
              sectionId: q.sectionId,
              idx: q.idx,
              type: q.type,
              skill: q.skill,
              difficulty: q.difficulty,
              promptMd: q.promptMd ?? null,
              explanationMd: q.explanationMd ?? null,
              imageUrl: q.imageUrl ?? null,
              groupId: q.groupId ?? null,
              modelAnswers: q.modelAnswers ?? null,
              wordList: q.wordList ?? null,
              kcTag: q.kcTag ?? null,
              evidenceJson: q.evidenceJson ?? null,
              orderCorrects: q.orderCorrects ?? null,
              shortAnswerAcceptTexts: q.shortAnswerAcceptTexts ?? null,
              shortAnswerAcceptRegex: q.shortAnswerAcceptRegex ?? null,
              blankAcceptTexts: q.blankAcceptTexts ?? null,
              blankAcceptRegex: q.blankAcceptRegex ?? null,
              matchPairs: q.matchPairs ?? null,
              options: q.options ?? [],
            };
          });
          if (!matchingAdminSection) {
            return { ...s, questions: merged };
          }
          return {
            ...s,
            title: matchingAdminSection.title,
            instructionsMd:
              matchingAdminSection.instructionsMd ??
              s.instructionsMd ??
              null,
            passageMd:
              matchingAdminSection.passageMd ?? s.passageMd ?? null,
            sourcePmcid: matchingAdminSection.sourcePmcid ?? s.sourcePmcid ?? null,
            sourceTitle: matchingAdminSection.sourceTitle ?? s.sourceTitle ?? null,
            sourceAuthors: matchingAdminSection.sourceAuthors ?? s.sourceAuthors ?? null,
            sourceDoi: matchingAdminSection.sourceDoi ?? s.sourceDoi ?? null,
            sourceUrl: matchingAdminSection.sourceUrl ?? s.sourceUrl ?? null,
            sourceLicense: matchingAdminSection.sourceLicense ?? s.sourceLicense ?? null,
            audioUrl:
              matchingAdminSection.audioUrl ?? s.audioUrl ?? null,
            transcriptMd:
              matchingAdminSection.transcriptMd ?? s.transcriptMd ?? null,
            questions: merged,
          };
        }),
      };
    });
  };

  useEffect(() => {
    loadExam();
  }, [examId]);

  // ── Exam Meta Save ─────────────────────────────────────────────────────────
  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingMeta(true);
      setPublish409Message(null);
      await updateExam(examId, metaDraft);
      setMetaSuccess(true);
      setTimeout(() => setMetaSuccess(false), 3000);
      if (exam) {
        setExam({
          ...exam,
          title: metaDraft.Title,
          descriptionMd: metaDraft.DescriptionMd,
          category: metaDraft.Category,
          level: metaDraft.Level,
          status: metaDraft.Status,
          durationMin: metaDraft.DurationMin,
          imageUrl: metaDraft.ImageUrl,
        });
      }
      const rev = await getExamReviewStatus(examId);
      setReviewInfo(rev);
      showToast("Exam settings saved", "success");
    } catch (err: unknown) {
      const msg = extractErrorMessage(err);
      if (extractErrorStatus(err) === 409) {
        setPublish409Message(msg);
      }
      showToast(msg, "error");
    } finally {
      setSavingMeta(false);
    }
  };

  // ── Section Actions ────────────────────────────────────────────────────────
  const handleCreateSectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sectionDraft.Title.trim()) {
      showToast("Section title is required", "error");
      return;
    }

    try {
      setSavingSection(true);
      await createSection({
        ...sectionDraft,
        ExamId: examId,
        InstructionsMd: sectionDraft.InstructionsMd?.trim() || null,
        PassageMd: sectionDraft.PassageMd?.trim() || null,
        AudioUrl: sectionDraft.AudioUrl?.trim() || null,
        TranscriptMd: sectionDraft.TranscriptMd?.trim() || null,
      });

      setIsAddSectionOpen(false);
      setSectionDraft({
        ExamId: examId,
        Title: "",
        InstructionsMd: "",
        PassageMd: "",
        AudioUrl: "",
        TranscriptMd: "",
      });

      await loadExam();
      showToast("Section created", "success");
    } catch (err: unknown) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setSavingSection(false);
    }
  };

  const handleDeleteSection = (sectionId?: string, title?: string) => {
    if (!sectionId) {
      showToast("Cannot delete section without a database ID. Please refresh.", "error");
      return;
    }
    setPendingDelete({ kind: "section", id: sectionId, title: title || "Section" });
  };

  // ── Question Actions ───────────────────────────────────────────────────────
  const handleAddQuestionToSection = async (
    sectionId: string,
    overrideType?: string,
    overrideSkill?: string
  ) => {
    try {
      const targetSec = exam?.sections.find((s) => s.id === sectionId);
      const nextIdx =
        targetSec && targetSec.questions.length > 0
          ? Math.max(...targetSec.questions.map((q) => q.idx)) + 1
          : 1;

      const qType = overrideType || newQuestionType;
      const qSkill = overrideSkill || newQuestionSkill;

      // ponytail: attach minimal valid scaffold per question family so BE ValidatePayload accepts creation for all 19 types
      const completionTypes = new Set([
        "SUMMARY_COMPLETION",
        "TABLE_COMPLETION",
        "NOTE_COMPLETION",
        "FORM_COMPLETION",
        "SENTENCE_COMPLETION",
        "DIAGRAM_LABEL",
        "MAP_LABEL",
      ]);
      const matchingTypes = new Set([
        "MATCHING_HEADING",
        "MATCHING_INFORMATION",
        "MATCHING_FEATURES",
        "MATCHING_ENDINGS",
        "CLASSIFICATION",
      ]);

      let promptMd = `Question ${nextIdx} prompt`;
      const upsertDto: AdminQuestionUpsert = {
        SectionId: sectionId,
        Idx: nextIdx,
        Type: qType,
        Skill: qSkill,
        Difficulty: 1,
        PromptMd: promptMd,
        ExplanationMd: null,
        ImageUrl: null,
      };

      if (completionTypes.has(qType)) {
        upsertDto.PromptMd = `Complete the blank [1].`;
        upsertDto.BlankAcceptTexts = { "1": ["answer"] };
      } else if (qType === "SHORT_ANSWER") {
        upsertDto.ShortAnswerAcceptTexts = ["answer"];
      } else if (matchingTypes.has(qType)) {
        upsertDto.MatchPairs = { "1": ["A", "Item 1"] };
      } else if (qType === "FLOW_CHART") {
        upsertDto.OrderCorrects = ["step-one", "step-two"];
      }

      await createQuestion(upsertDto);
      setTargetSectionForNewQuestion(null);
      await loadExam();
      showToast("Question created", "success");
    } catch (err: unknown) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleDuplicateQuestion = async (q: InternalDeliveryQuestion) => {
    const targetSectionId = q.sectionId;
    if (!q.id) {
      showToast("Question lacks database ID — refresh first", "error");
      return;
    }
    if (!targetSectionId) {
      showToast("Section context missing", "error");
      return;
    }
    const section = exam?.sections.find((s) => s.id === targetSectionId);
    if (!section) {
      showToast("Section not found", "error");
      return;
    }
    const nextIdx =
      section.questions.length > 0
        ? Math.max(...section.questions.map((qq) => qq.idx)) + 1
        : 1;

    try {
      const created = await createQuestion({
        SectionId: targetSectionId,
        Idx: nextIdx,
        Type: q.type,
        Skill: q.skill,
        Difficulty: q.difficulty,
        PromptMd: q.promptMd || null,
        ExplanationMd: q.explanationMd || null,
        ImageUrl: q.imageUrl || null,
        BlankAcceptTexts: q.blankAcceptTexts || null,
        BlankAcceptRegex: q.blankAcceptRegex || null,
        MatchPairs: q.matchPairs || null,
        OrderCorrects: q.orderCorrects || null,
        ShortAnswerAcceptTexts: q.shortAnswerAcceptTexts || null,
        ShortAnswerAcceptRegex: q.shortAnswerAcceptRegex || null,
        GroupId: q.groupId ?? null,
        WordList: q.wordList ?? null,
        ModelAnswers: q.modelAnswers ?? null,
        KcTag: q.kcTag ?? null,
        EvidenceJson: q.evidenceJson ?? null,
      });
      if (created?.id && q.options && q.options.length > 0) {
        for (const opt of q.options) {
          await createOption({
            QuestionId: created.id,
            Idx: opt.idx,
            ContentMd: opt.contentMd,
            IsCorrect: Boolean(opt.isCorrect),
            ImageUrl: opt.imageUrl ?? null,
            AltText: opt.altText ?? null,
          });
        }
      }
      await loadExam();
      showToast(`Question duplicated as Q${nextIdx}`, "success");
    } catch (err: unknown) {
      showToast(extractErrorMessage(err), "error");
    }
  };

  const handleSaveQuestion = async (
    sectionId: string,
    updatedQ: InternalDeliveryQuestion,
    feedbackMeta?: { reasons?: string[]; comment?: string; idempotencyKey?: string }
  ) => {
    try {
      if (!updatedQ.id) {
        throw new Error("Question lacks database UUID. Refresh exam paper.");
      }

      const updateDto: AdminQuestionUpdate = {
        SectionId: sectionId,
        Idx: updatedQ.idx,
        Type: updatedQ.type,
        Skill: updatedQ.skill,
        Difficulty: updatedQ.difficulty,
        PromptMd: updatedQ.promptMd || null,
        ExplanationMd: updatedQ.explanationMd || null,
        ImageUrl: updatedQ.imageUrl || null,
        BlankAcceptTexts: updatedQ.blankAcceptTexts || null,
        BlankAcceptRegex: updatedQ.blankAcceptRegex || null,
        MatchPairs: updatedQ.matchPairs || null,
        OrderCorrects: updatedQ.orderCorrects || null,
        ShortAnswerAcceptTexts: updatedQ.shortAnswerAcceptTexts || null,
        ShortAnswerAcceptRegex: updatedQ.shortAnswerAcceptRegex || null,
        GroupId: updatedQ.groupId ?? null,
        WordList: updatedQ.wordList ?? null,
        ModelAnswers: updatedQ.modelAnswers ?? null,
        KcTag: updatedQ.kcTag ?? null,
        EvidenceJson: updatedQ.evidenceJson ?? null,
      };

      await updateQuestion(updatedQ.id, updateDto, feedbackMeta);
      // Delete any options that were removed
      const originalQ = exam?.sections
        .flatMap((s) => s.questions)
        .find((q) => q.id === updatedQ.id);
      const originalOptions = originalQ?.options || [];
      const currentOptionIds = new Set((updatedQ.options || []).map((o) => o.id).filter(Boolean));

      for (const oldOpt of originalOptions) {
        if (oldOpt.id && !currentOptionIds.has(oldOpt.id) && !oldOpt.id.startsWith("temp-") && !oldOpt.id.startsWith("preset-")) {
          await deleteOption(oldOpt.id);
        }
      }

      // If question has options (MCQ / Heading choices), persist option rows
      if (updatedQ.options && updatedQ.options.length > 0) {
        for (const opt of updatedQ.options) {
          if (opt.id && !opt.id.startsWith("temp-") && !opt.id.startsWith("preset-")) {
            await updateOption(opt.id, {
              QuestionId: updatedQ.id,
              Idx: opt.idx,
              ContentMd: opt.contentMd,
              IsCorrect: Boolean(opt.isCorrect),
              ImageUrl: opt.imageUrl ?? null,
              AltText: opt.altText ?? null,
            });
          } else {
            await createOption({
              QuestionId: updatedQ.id,
              Idx: opt.idx,
              ContentMd: opt.contentMd,
              IsCorrect: Boolean(opt.isCorrect),
              ImageUrl: opt.imageUrl ?? null,
              AltText: opt.altText ?? null,
            });
          }
        }
      }

      // User-spec ordering: success toast first, then scoped refetch.
      // `loadSection` rethrows on failure — the outer catch surfaces a
      // single error toast and replaces the success toast immediately
      // (showToast does an immediate setState, no queue). Re-throw so
      // QuestionEditor.handleSave's in-card error message also fires.
      showToast(`Question #${updatedQ.idx} saved`, "success");
      await loadSection(sectionId);
    } catch (err: unknown) {
      showToast(extractErrorMessage(err), "error");
      throw err;
    }
  };

  const handleDeleteQuestion = async (questionId?: string, idx?: number) => {
    if (!questionId) {
      showToast("Question missing database UUID. Refresh exam paper.", "error");
      return;
    }
    setPendingDelete({ kind: "question", id: questionId, idx });
  };

  const executeConfirmedDelete = async () => {
    if (!pendingDelete) return;
    setConfirmingDelete(true);
    try {
      if (pendingDelete.kind === "section") {
        await deleteSection(pendingDelete.id);
        setPendingDelete(null);
        await loadExam();
        showToast("Section deleted", "success");
      } else {
        await deleteQuestion(pendingDelete.id);
        setPendingDelete(null);
        await loadExam();
        showToast("Question deleted", "success");
      }
    } catch (err: unknown) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setConfirmingDelete(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="w-10 h-10 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-medium text-[#64748B]">Loading full exam paper...</span>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div className="p-6 lg:p-8 max-w-4xl mx-auto text-center">
        <div className="duo-card !border-[#FDA4AF] !bg-[#FFF1F2] !shadow-[0_4px_0_#FECDD3] p-6">
          <h2 className="text-base font-bold text-[#B91C1C]">Unable to load exam</h2>
          <p className="mt-2 text-sm text-[#64748B]">{error || "Exam not found"}</p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={loadExam}
              className="duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs cursor-pointer"
            >
              Retry
            </button>
            <Link
              href="/admin/exams"
              className="duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs"
            >
              Back to Exams
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-[#E2E8F0]">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            href="/admin/exams"
            aria-label="Back to Exams"
            title="Back to Exams"
            className="duo-btn-secondary h-10 w-10 shrink-0 inline-flex items-center justify-center"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
                {exam.title || "Untitled Exam"}
              </h1>
              {exam.slug?.trim() && (
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-[#F1F5F9] text-[#64748B] border-2 border-[#E2E8F0]">
                  {exam.slug}
                </span>
              )}
              <span
                className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border-2 ${
                  normalizeExamStatus(exam.status) === ExamStatus.Published
                    ? "bg-[#F0FDF4] text-[#15803D] border-[#58CC02]"
                    : normalizeExamStatus(exam.status) === ExamStatus.Archived
                    ? "bg-[#FFF1F2] text-[#B91C1C] border-[#FDA4AF]"
                    : "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
                }`}
              >
                {normalizeExamStatus(exam.status)}
              </span>
              {reviewInfo && (
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border-2 ${
                    reviewInfo.isApproved
                      ? "bg-[#F0F9FF] text-[#0369A1] border-[#7DD3FC]"
                      : "bg-[#FFFBEB] text-[#B45309] border-[#FCD34D]"
                  }`}
                >
                  {reviewInfo.isApproved ? "Approved Revision" : "Needs Revision Approval"}
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {[
                exam.category?.trim() || null,
                exam.level?.trim() ? `Level ${exam.level.trim()}` : null,
                typeof exam.durationMin === "number" && exam.durationMin > 0
                  ? `${exam.durationMin} mins`
                  : null,
                `${exam.sections.length} ${exam.sections.length === 1 ? "section" : "sections"}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={approvingRevision}
            title="Direct revision approval: approve the current saved exam revision hash immediately for publication"
            onClick={async () => {
              setApprovingRevision(true);
              setPublish409Message(null);
              try {
                const updated = await approveExamRevision(examId);
                setReviewInfo(updated);
                showToast("Current revision approved for publication", "success");
              } catch (err: unknown) {
                showToast(extractErrorMessage(err), "error");
              } finally {
                setApprovingRevision(false);
              }
            }}
            className="duo-btn-secondary h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs !border-[#7DD3FC] !bg-[#F0F9FF] !text-[#0369A1] !shadow-[0_3px_0_#BAE6FD] cursor-pointer disabled:opacity-60"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{approvingRevision ? "Approving..." : "Approve Revision"}</span>
          </button>

          <button
            type="button"
            title="Accept and approve this revision with an editorial curation note and feedback taxonomy"
            onClick={() =>
              setCurationModalConfig({
                isOpen: true,
                mode: "accept",
                title: "Accept & Approve Exam Revision",
                targetDescription: exam.title,
              })
            }
            className="duo-btn-success h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
            <span>Accept</span>
          </button>

          {isAdminUser && (
            <button
              type="button"
              title="Reject and archive this exam with a structured reason taxonomy (Admin only)"
              onClick={() =>
                setCurationModalConfig({
                  isOpen: true,
                  mode: "reject",
                  title: "Reject & Archive Exam with Reason Taxonomy",
                  targetDescription: exam.title,
                })
              }
              className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] hover:bg-[#EF4444] text-white shadow-[0_4px_0_#B91C1C] active:translate-y-[2px] active:shadow-[0_2px_0_#B91C1C] transition-all cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
              <span>Reject</span>
            </button>
          )}

          {isAdminUser && (
            <button
              type="button"
              disabled={publishing}
              title="Publish the approved exam live to learners (Admin only)"
              onClick={async () => {
                setPublishing(true);
                setPublish409Message(null);
                try {
                  await publishPaper(examId, undefined, {
                    title: exam.title,
                    descriptionMd: exam.descriptionMd ?? null,
                    category: exam.category,
                    level: exam.level,
                    durationMin: exam.durationMin,
                    imageUrl: exam.imageUrl ?? null,
                  });
                  showToast("Exam published successfully", "success");
                  await loadExam();
                } catch (err: unknown) {
                  const status = extractErrorStatus(err);
                  const msg = extractErrorMessage(err);
                  if (status === 409) {
                    setPublish409Message(msg);
                  }
                  showToast(msg, "error");
                } finally {
                  setPublishing(false);
                }
              }}
              className="duo-btn-primary h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
              </svg>
              <span>{publishing ? "Publishing..." : "Publish"}</span>
            </button>
          )}

          <button
            type="button"
            title="Add a new section to this exam paper"
            onClick={() => setIsAddSectionOpen(true)}
            className="duo-btn-secondary h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span>Add Section</span>
          </button>
        </div>
      </div>

      {/* Review & Publication Flow Hint Strip */}
      <div className="rounded-[12px] border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs text-[#475569] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
        <p className="leading-snug">
          <strong className="font-bold text-[#0F172A]">Review flow:</strong>{" "}
          1. Edit &amp; save questions &rarr; 2. Approve Revision (quick) or Accept (with curation note) &rarr; 3. Publish live
        </p>
        {!reviewInfo?.isApproved && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#B45309] shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" aria-hidden="true" />
            Any edits require fresh revision approval before publishing.
          </span>
        )}
      </div>

      {publish409Message && (
        <div
          role="alert"
          className="duo-card !border-[#FCD34D] !bg-[#FFFBEB] !shadow-[0_3px_0_#FDE68A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5 text-xs text-[#92400E]">
            <div className="font-bold">Publication Locked (409 Conflict)</div>
            <p>{publish409Message}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={approvingRevision || publishing}
              onClick={async () => {
                setApprovingRevision(true);
                try {
                  await approveExamRevision(examId);
                  if (isAdminUser) {
                    await publishPaper(examId, undefined, {
                      title: exam.title,
                      descriptionMd: exam.descriptionMd ?? null,
                      category: exam.category,
                      level: exam.level,
                      durationMin: exam.durationMin,
                      imageUrl: exam.imageUrl ?? null,
                    });
                    showToast("Revision approved and exam published", "success");
                  } else {
                    showToast("Revision approved. An Admin can now publish.", "success");
                  }
                  setPublish409Message(null);
                  await loadExam();
                } catch (err: unknown) {
                  showToast(extractErrorMessage(err), "error");
                } finally {
                  setApprovingRevision(false);
                }
              }}
              className="duo-btn-primary h-8 px-3 text-xs cursor-pointer"
            >
              Approve Revision &amp; Publish
            </button>
            <button
              type="button"
              onClick={() => setPublish409Message(null)}
              className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {/* Exam Metadata Card */}
      <div className="duo-card p-5 sm:p-6">
        <form onSubmit={handleSaveMeta} className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b-2 border-[#E2E8F0]">
            <h2 className="text-base font-bold text-[#0F172A]">
              Exam Configuration
            </h2>
            <div className="flex items-center gap-3">
              {metaSuccess && (
                <span className="text-xs font-bold text-[#15803D] bg-[#F0FDF4] px-2.5 py-1 rounded-full border-2 border-[#58CC02] shadow-[0_2px_0_#BBF7D0]">
                  Settings saved
                </span>
              )}
              <button
                type="submit"
                disabled={savingMeta}
                className="duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs cursor-pointer disabled:cursor-not-allowed"
              >
                {savingMeta ? "Saving..." : "Save Exam Info"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                Exam Title *
              </label>
              <input
                type="text"
                required
                value={metaDraft.Title}
                onChange={(e) => setMetaDraft({ ...metaDraft, Title: e.target.value })}
                className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                Status
              </label>
              <div className="relative">
                <select
                  value={metaDraft.Status}
                  onChange={(e) => setMetaDraft({ ...metaDraft, Status: e.target.value })}
                  className="duo-input h-10 w-full appearance-none pl-3.5 pr-9 text-sm font-medium text-[#0F172A] cursor-pointer"
                >
                  {Object.values(ExamStatus).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <SelectChevron />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                Category
              </label>
              <div className="relative">
                <select
                  value={metaDraft.Category}
                  onChange={(e) => setMetaDraft({ ...metaDraft, Category: e.target.value })}
                  className="duo-input h-10 w-full appearance-none pl-3.5 pr-9 text-sm font-medium text-[#0F172A] cursor-pointer"
                >
                  {(metaDraft.Category &&
                  !(Object.values(ExamCategory) as string[]).includes(metaDraft.Category)
                    ? [...Object.values(ExamCategory), metaDraft.Category]
                    : Object.values(ExamCategory)
                  ).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <SelectChevron />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                Level
              </label>
              <div className="relative">
                <select
                  value={metaDraft.Level}
                  onChange={(e) => setMetaDraft({ ...metaDraft, Level: e.target.value })}
                  className="duo-input h-10 w-full appearance-none pl-3.5 pr-9 text-sm font-medium text-[#0F172A] cursor-pointer"
                >
                  {(metaDraft.Level &&
                  !(Object.values(ExamLevel) as string[]).includes(metaDraft.Level)
                    ? [...Object.values(ExamLevel), metaDraft.Level]
                    : Object.values(ExamLevel)
                  ).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <SelectChevron />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                Duration (Min)
              </label>
              <input
                type="number"
                min={1}
                max={360}
                value={metaDraft.DurationMin}
                onChange={(e) =>
                  setMetaDraft({ ...metaDraft, DurationMin: Number(e.target.value) || 60 })
                }
                className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A] tabular-nums"
              />
            </div>
          </div>
        </form>
      </div>

      {/* Sections and Questions Area */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#0F172A] tracking-tight tabular-nums">
            Sections &amp; Question Items ({exam.sections.length})
          </h2>
          <div className="relative">
            <input
              type="text"
              value={questionSearch}
              onChange={(e) => setQuestionSearch(e.target.value)}
              placeholder="Search questions by prompt or explanation..."
              className="duo-input h-10 w-72 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B]"
            />
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.9}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
          </div>
        </div>

        {exam.sections.length === 0 ? (
          <div className="duo-card p-12 text-center">
            <p className="text-sm font-medium text-[#64748B]">This exam currently has no sections.</p>
            <button
              type="button"
              onClick={() => setIsAddSectionOpen(true)}
              className="duo-btn-primary mt-4 h-10 px-5 inline-flex items-center justify-center gap-1.5 text-sm cursor-pointer"
            >
              Add First Section
            </button>
          </div>
        ) : (
          exam.sections.map((section) => (
            <div
              key={section.id || section.idx}
              className="duo-card overflow-hidden space-y-4 p-5 sm:p-6"
            >
              {/* Section Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-[#E2E8F0]">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span className="shrink-0 w-8 h-8 rounded-[10px] bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#93C5FD] shadow-[0_2px_0_#BFDBFE] inline-flex items-center justify-center text-xs font-bold leading-none pt-[1px] tabular-nums">
                    S{section.idx}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-sm text-[#0F172A]">{section.title}</h3>
                    <div className="flex items-center gap-3 text-xs text-[#64748B] mt-0.5 flex-wrap tabular-nums">
                      <span>{section.questions.length} question(s)</span>
                      {section.audioUrl ? (
                        <span className="text-emerald-700 font-medium flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Audio attached
                        </span>
                      ) : (
                        <span className="text-[#64748B] italic">No audio recording</span>
                      )}
                      {section.passageMd && (
                        <span>Passage: {section.passageMd.length} chars</span>
                      )}
                      {(() => {
                        const issues = validateSection(
                          { audioUrl: section.audioUrl, passageMd: section.passageMd },
                          section.questions.map((q) => ({ type: q.type, skill: q.skill }))
                        );
                        if (issues.length === 0) return null;
                        const isErr = issues.some((i) => i.level === "error");
                        return (
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              isErr ? "text-rose-600" : "text-amber-700"
                            }`}
                            title={issues.map((i) => i.message).join("\n")}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                              {isErr ? (
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                              ) : (
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                              )}
                            </svg>
                            <span>{issues.length} issue(s)</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="duo-btn-secondary h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="file"
                      accept=".mp3,.wav,.ogg,.m4a,.webm,.mp4,.aac,audio/*"
                      className="hidden"
                      disabled={!section.id || uploadingAudioSectionId === section.id}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file || !section.id) return;
                        setUploadingAudioSectionId(section.id);
                        try {
                          const uploaded = await uploadSectionAudio(file);
                          await updateSection(section.id, {
                            ExamId: examId,
                            Idx: section.idx,
                            Title: section.title,
                            InstructionsMd: section.instructionsMd ?? null,
                            PassageMd: section.passageMd ?? null,
                            AudioUrl: uploaded.audioUrl,
                            TranscriptMd: section.transcriptMd ?? null,
                          });
                          await loadSection(section.id);
                          showToast("Listening audio uploaded & attached", "success");
                        } catch (err: unknown) {
                          showToast(extractErrorMessage(err), "error");
                        } finally {
                          setUploadingAudioSectionId(null);
                          e.target.value = "";
                        }
                      }}
                    />
                    <span>{uploadingAudioSectionId === section.id ? "Uploading..." : "Upload Audio"}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => section.id && setImportSectionId(section.id)}
                    className="duo-btn-secondary h-9 px-3 inline-flex items-center justify-center text-xs cursor-pointer"
                    title="Bulk import questions via JSON"
                  >
                    Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!section.id) return;
                      setAiModalConfig({
                        sectionId: section.id,
                        sectionTitle: section.title,
                        sectionPassage: resolveSectionPassage(section),
                        initialType: "MULTIPLE_CHOICE_SINGLE",
                        initialSkill: section.audioUrl ? "LISTENING" : "READING",
                        autoGenerate: false,
                      });
                    }}
                    className="duo-btn-secondary h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs !border-[#93C5FD] !bg-[#EFF6FF] !text-[#1D4ED8] !shadow-[0_3px_0_#BFDBFE] cursor-pointer"
                    title="Generate questions with AI"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                    </svg>
                    <span>AI Author</span>
                  </button>
                  <Link
                    href={`/admin/ai-workbench?examId=${encodeURIComponent(examId)}`}
                    className="duo-btn-secondary h-9 px-3 inline-flex items-center justify-center text-xs"
                  >
                    AI Workbench
                  </Link>
                  <button
                    type="button"
                    onClick={() => setEditingSection(section)}
                    className="duo-btn-secondary h-9 px-3 inline-flex items-center justify-center text-xs cursor-pointer"
                  >
                    Edit Section Text
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!section.id) {
                        showToast("Section lacks database ID. Please reload.", "error");
                        return;
                      }
                      setTargetSectionForNewQuestion(section.id);
                    }}
                    className="duo-btn-primary h-9 px-3 inline-flex items-center justify-center gap-1 text-xs cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    <span>Add Question</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteSection(section.id, section.title)}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-[12px] border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_3px_0_#E2E8F0] hover:text-[#B91C1C] hover:bg-[#FFF1F2] hover:border-[#FDA4AF] hover:shadow-[0_3px_0_#FECDD3] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
                    title="Delete section"
                    aria-label="Delete section"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Passage preview if available */}
              {section.passageMd && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <span className="font-semibold text-slate-500 block mb-1 uppercase tracking-wider text-[10px]">
                    Passage Excerpt:
                  </span>
                  <p className="line-clamp-3 leading-relaxed text-[#64748B]">
                    {section.passageMd}
                  </p>
                </div>
              )}

              {section.sourceUrl && (
                <p className="text-xs text-slate-500">
                  Source: <a href={section.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#1D4ED8] underline">{section.sourceTitle || section.sourcePmcid}</a>
                  {section.sourceAuthors ? ` · ${section.sourceAuthors}` : ""}
                  {section.sourceDoi ? ` · DOI ${section.sourceDoi}` : ""}
                  {section.sourceLicense && <> · <a href={section.sourceLicense} target="_blank" rel="noopener noreferrer" className="underline">License</a></>}
                </p>
              )}

              {/* Question groups instructions if any */}
              {section.questionGroups &&
                section.questionGroups.map((grp) => (
                  <div
                    key={grp.id}
                    className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-[#1D4ED8]"
                  >
                    <span className="font-bold">
                      Group {grp.idx} (Q{grp.startIdx} - Q{grp.endIdx}):
                    </span>{" "}
                    {grp.instructionMd}
                  </div>
                ))}

              {/* Questions list */}
              <div className="space-y-4 pt-2">
                {(() => {
                  const filtered = questionSearch.trim()
                    ? section.questions.filter((q) => {
                        const term = questionSearch.toLowerCase();
                        const inPrompt = (q.promptMd || "").toLowerCase().includes(term);
                        const inExpl = (q.explanationMd || "").toLowerCase().includes(term);
                        const inType = (q.type || "").toLowerCase().includes(term);
                        const inOptions = (q.options || []).some((o) =>
                          (o.contentMd || "").toLowerCase().includes(term)
                        );
                        const inPairs = q.matchPairs
                          ? Object.entries(q.matchPairs).some(([k, v]) => {
                              if (k.toLowerCase().includes(term)) return true;
                              if (Array.isArray(v) && v.some((x) => (x || "").toLowerCase().includes(term))) return true;
                              return false;
                            })
                          : false;
                        const inBlanks = q.blankAcceptTexts
                          ? Object.values(q.blankAcceptTexts).some((arr) =>
                              Array.isArray(arr) && arr.some((v) => (v || "").toLowerCase().includes(term))
                            )
                          : false;
                        return inPrompt || inExpl || inType || inOptions || inPairs || inBlanks;
                      })
                    : section.questions;
                  if (section.questions.length === 0) {
                    return (
                      <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                        No questions in this section yet. Click &ldquo;Add Question&rdquo; above.
                      </div>
                    );
                  }
                  if (filtered.length === 0) {
                    return (
                      <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                        No questions in this section match &ldquo;{questionSearch}&rdquo;.
                      </div>
                    );
                  }
                  return filtered.map((question) => (
                    <QuestionEditor
                      key={question.id ? `${section.id}-${question.id}-${question.idx}` : `q-${section.id}-${question.idx}`}
                      question={question}
                      sectionId={section.id || ""}
                      sectionPassageMd={resolveSectionPassage(section) || null}
                      sectionAudioUrl={section.audioUrl}
                      onSave={(updated, meta) => handleSaveQuestion(section.id || "", updated, meta)}
                      onDelete={handleDeleteQuestion}
                      onDuplicate={handleDuplicateQuestion}
                    />
                  ));
                })()}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Modal: Add Section */}
      {isAddSectionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="duo-card w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b-2 border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#0F172A]">Add Exam Section</h2>
              <button
                type="button"
                onClick={() => setIsAddSectionOpen(false)}
                aria-label="Close modal"
                className="h-8 w-8 rounded-[10px] inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateSectionSubmit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Section Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Passage 1: The Secret Life of Plants"
                  value={sectionDraft.Title}
                  onChange={(e) => setSectionDraft({ ...sectionDraft, Title: e.target.value })}
                  className="duo-input h-10 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Audio URL or Upload (Required for Listening sections)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="https://.../listening-part1.mp3"
                    value={sectionDraft.AudioUrl || ""}
                    onChange={(e) => setSectionDraft({ ...sectionDraft, AudioUrl: e.target.value })}
                    className="duo-input h-10 flex-1 px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                  />
                  <label className="duo-btn-secondary h-10 px-3.5 inline-flex items-center justify-center text-xs cursor-pointer shrink-0">
                    <input
                      type="file"
                      accept=".mp3,.wav,.ogg,.m4a,.webm,.mp4,.aac,audio/*"
                      className="hidden"
                      disabled={uploadingNewSectionAudio}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingNewSectionAudio(true);
                        try {
                          const uploaded = await uploadSectionAudio(file);
                          setSectionDraft((prev) => ({ ...prev, AudioUrl: uploaded.audioUrl }));
                          showToast("Audio uploaded", "success");
                        } catch (err: unknown) {
                          showToast(extractErrorMessage(err), "error");
                        } finally {
                          setUploadingNewSectionAudio(false);
                          e.target.value = "";
                        }
                      }}
                    />
                    {uploadingNewSectionAudio ? "Uploading..." : "Upload Audio"}
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Reading Passage (Markdown)
                </label>
                <textarea
                  rows={6}
                  placeholder="Full reading passage text..."
                  value={sectionDraft.PassageMd || ""}
                  onChange={(e) => setSectionDraft({ ...sectionDraft, PassageMd: e.target.value })}
                  className="duo-input w-full px-4 py-3 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
                  Instructions (Markdown)
                </label>
                <textarea
                  rows={2}
                  placeholder="Section-level instructions..."
                  value={sectionDraft.InstructionsMd || ""}
                  onChange={(e) => setSectionDraft({ ...sectionDraft, InstructionsMd: e.target.value })}
                  className="duo-input w-full px-4 py-3 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t-2 border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsAddSectionOpen(false)}
                  className="duo-btn-secondary h-10 px-4 inline-flex items-center justify-center text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSection}
                  className="duo-btn-primary h-10 px-5 inline-flex items-center justify-center text-sm cursor-pointer disabled:cursor-not-allowed"
                >
                  {savingSection ? "Creating..." : "Add Section"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Section */}
      {editingSection && (
        <SectionEditorModal
          isOpen={true}
          section={editingSection}
          originalSection={exam?.sections.find((s) => s.id === editingSection.id)}
          isSubmitting={updatingSection}
          onClose={() => setEditingSection(null)}
          onSave={async (updatedData, feedbackMeta) => {
            if (!editingSection?.id) return;
            setUpdatingSection(true);
            try {
              const updateDto: AdminSectionUpdate = {
                ExamId: examId,
                Idx: editingSection.idx,
                Title: updatedData.title,
                InstructionsMd: updatedData.instructionsMd || null,
                PassageMd: updatedData.passageMd || null,
                AudioUrl: updatedData.audioUrl ?? editingSection.audioUrl ?? null,
                TranscriptMd: updatedData.transcriptMd ?? editingSection.transcriptMd ?? null,
              };

              await updateSection(editingSection.id, updateDto, feedbackMeta);
              setEditingSection(null);
              await loadExam();
              showToast("Section updated", "success");
            } catch (err: unknown) {
              showToast(extractErrorMessage(err), "error");
              throw err;
            } finally {
              setUpdatingSection(false);
            }
          }}
        />
      )}
      {/* Modal: New Question Type Picker */}
      {targetSectionForNewQuestion && (() => {
        const targetSec = exam?.sections.find((s) => s.id === targetSectionForNewQuestion);
        const passage = resolveSectionPassage(targetSec);
        return (
          <QuestionTypeCardPicker
            initialType={newQuestionType}
            initialSkill={newQuestionSkill}
            hasSectionPassage={Boolean(passage.trim())}
            sectionTitle={targetSec?.title}
            onConfirm={(type, skill) => {
              setNewQuestionType(type);
              setNewQuestionSkill(skill);
              handleAddQuestionToSection(targetSectionForNewQuestion, type, skill);
            }}
            onConfirmAiGenerate={(type, skill) => {
              const secId = targetSectionForNewQuestion;
              setTargetSectionForNewQuestion(null);
              setAiModalConfig({
                sectionId: secId,
                sectionTitle: targetSec?.title || "",
                sectionPassage: passage,
                initialType: type,
                initialSkill: skill,
                autoGenerate: true,
              });
            }}
            onCancel={() => setTargetSectionForNewQuestion(null)}
          />
        );
      })()}

      {/* Modal: Bulk Import */}
      {importSectionId && (
        <QuestionImporter
          sectionId={importSectionId}
          onImported={(n) => {
            setImportSectionId(null);
            showToast(`Imported ${n} question(s)`, "success");
            loadExam();
          }}
          onCancel={() => setImportSectionId(null)}
        />
      )}

      {/* Modal: AI Author */}
      {aiModalConfig && (
        <AiAuthorModal
          sectionId={aiModalConfig.sectionId}
          sectionTitle={aiModalConfig.sectionTitle}
          sectionPassage={aiModalConfig.sectionPassage}
          initialType={aiModalConfig.initialType}
          initialSkill={aiModalConfig.initialSkill}
          autoGenerate={aiModalConfig.autoGenerate}
          onGenerated={(n) => {
            setAiModalConfig(null);
            showToast(`AI generated ${n} question(s)`, "success");
            loadExam();
          }}
          onCancel={() => setAiModalConfig(null)}
        />
      )}

      {curationModalConfig && (
        <FeedbackModal
          isOpen={curationModalConfig.isOpen}
          onClose={() => setCurationModalConfig(null)}
          title={curationModalConfig.title}
          mode={curationModalConfig.mode}
          targetDescription={curationModalConfig.targetDescription}
          beforeText={curationModalConfig.beforeText}
          afterText={curationModalConfig.afterText}
          onSubmit={async (reasons, comment, idempotencyKey) => {
            setSubmittingCuration(true);
            try {
              if (curationModalConfig.mode === "reject") {
                await rejectPaper(
                  examId,
                  { reasons, comment: comment || undefined, idempotencyKey },
                  {
                    title: exam.title,
                    descriptionMd: exam.descriptionMd ?? null,
                    category: exam.category,
                    level: exam.level,
                    durationMin: exam.durationMin,
                    imageUrl: exam.imageUrl ?? null,
                  }
                );
                showToast("Exam archived with reason taxonomy", "info");
              } else if (curationModalConfig.mode === "accept") {
                await acceptPaper(examId, { reasons, comment: comment || undefined, idempotencyKey });
                showToast("Exam revision accepted", "success");
              }
              setCurationModalConfig(null);
              await loadExam();
            } catch (err: unknown) {
              showToast(extractErrorMessage(err), "error");
            } finally {
              setSubmittingCuration(false);
            }
          }}
          isSubmitting={submittingCuration}
        />
      )}
      <Modal
        open={pendingDelete !== null}
        onClose={() => !confirmingDelete && setPendingDelete(null)}
        title={pendingDelete?.kind === "section" ? "Delete Section?" : "Delete Question?"}
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              disabled={confirmingDelete}
              className="duo-btn-secondary h-9 px-4 inline-flex items-center justify-center text-xs cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void executeConfirmedDelete()}
              disabled={confirmingDelete}
              className="h-9 px-4 inline-flex items-center justify-center text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] hover:bg-[#EF4444] text-white shadow-[0_3px_0_#B91C1C] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {confirmingDelete ? "Deleting..." : "Delete"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#334155]">
          {pendingDelete?.kind === "section"
            ? `Delete section "${pendingDelete.title}" and all its questions? This action cannot be undone.`
            : `Delete Question #${pendingDelete?.kind === "question" ? (pendingDelete.idx ?? "") : ""}? This action cannot be undone.`}
        </p>
      </Modal>
      {/* Toast notifications */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-[60] px-4 py-2.5 rounded-xl shadow-2xl text-xs font-semibold border backdrop-blur-sm animate-in fade-in slide-in-from-bottom-4 ${
            toast.kind === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : toast.kind === "error"
                ? "bg-rose-50 text-rose-800 border-rose-200"
                : "bg-white text-slate-800 border-slate-300"
          }`}
        >
          <div className="flex items-center gap-2">
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              {toast.kind === "success" ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              ) : toast.kind === "error" ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
              )}
            </svg>
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
}
