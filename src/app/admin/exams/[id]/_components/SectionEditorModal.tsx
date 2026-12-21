import React, { useState, useEffect } from "react";
import { evaluateSmallEditPolicy, FEEDBACK_REASONS } from "@/app/admin/_lib/feedbackTaxonomy";
import { uploadSectionAudio } from "@/app/admin/_lib/adminApi";
import type { InternalDeliverySection } from "@/app/admin/_lib/types";

export interface SectionEditorModalProps {
  section: InternalDeliverySection;
  originalSection?: InternalDeliverySection;
  isOpen: boolean;
  isSubmitting?: boolean;
  errorBanner?: string | null;
  onClose: () => void;
  onSave: (
    updatedSection: {
      title: string;
      passageMd: string;
      instructionsMd: string;
      audioUrl?: string | null;
      transcriptMd?: string | null;
    },
    feedbackMeta?: { reasons: string[]; comment: string; idempotencyKey?: string }
  ) => Promise<void> | void;
}

export const SectionEditorModal: React.FC<SectionEditorModalProps> = ({
  section,
  originalSection,
  isOpen,
  isSubmitting = false,
  errorBanner = null,
  onClose,
  onSave,
}) => {
  const orig = originalSection || section;
  const [title, setTitle] = useState(section.title || "");
  const [audioUrl, setAudioUrl] = useState(section.audioUrl || "");
  const [transcriptMd, setTranscriptMd] = useState(section.transcriptMd || "");
  const [passageMd, setPassageMd] = useState(section.passageMd || "");
  const [instructionsMd, setInstructionsMd] = useState(section.instructionsMd || "");
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [curatorComment, setCuratorComment] = useState("");
  const [currentActionKey, setCurrentActionKey] = useState<string>(() =>
    typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `sec-action-${Date.now()}`
  );
  const [isReviewConfirmOpen, setIsReviewConfirmOpen] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(section.title || "");
    setAudioUrl(section.audioUrl || "");
    setTranscriptMd(section.transcriptMd || "");
    setPassageMd(section.passageMd || "");
    setInstructionsMd(section.instructionsMd || "");
    setSelectedReasons([]);
    setCuratorComment("");
    setCurrentActionKey(typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `sec-action-${Date.now()}`);
    setIsReviewConfirmOpen(false);
    setLocalError(null);
  }, [section]);

  if (!isOpen) return null;

  const origTitle = orig.title || "";
  const origPassage = orig.passageMd || "";
  const origWords = origPassage.trim() ? origPassage.trim().split(/\s+/).length : 0;
  const newWords = passageMd.trim() ? passageMd.trim().split(/\s+/).length : 0;

  const origCombined = `Title: ${origTitle}\nPassage: ${origPassage}`;
  const newCombined = `Title: ${title}\nPassage: ${passageMd}`;
  const policy = evaluateSmallEditPolicy(origCombined, newCombined);

  const isTitleChanged = origTitle !== title;
  const isPassageChanged = origPassage !== passageMd;

  const handleInitialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setIsReviewConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    setLocalError(null);
    try {
      await onSave(
        {
          title,
          passageMd,
          instructionsMd,
          audioUrl: audioUrl.trim() || null,
          transcriptMd: transcriptMd.trim() || null,
        },
        {
          reasons: selectedReasons,
          comment: curatorComment,
          idempotencyKey: currentActionKey,
        }
      );
    } catch (err) {
      setLocalError((err as Error).message || "Failed to update section");
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit Section Modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
      >
        <div className="w-full max-w-2xl rounded-[14px] bg-white border border-[#E2E8F0] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
            <h2 className="text-base font-bold text-[#0F172A]">Edit Section</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <form onSubmit={handleInitialSubmit} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Section Title *
              </label>
              <input
                type="text"
                required
                aria-label="Section Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Audio URL &amp; Listening Upload
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="Audio URL"
                  placeholder="https://.../listening-part1.mp3 or uploaded object key"
                  value={audioUrl}
                  onChange={(e) => setAudioUrl(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-blue-300"
                />
                <label className="h-9 px-3 inline-flex items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] cursor-pointer shrink-0">
                  <input
                    type="file"
                    accept=".mp3,.wav,.ogg,.m4a,.webm,.mp4,.aac,audio/*"
                    className="hidden"
                    disabled={uploadingAudio}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingAudio(true);
                      setLocalError(null);
                      try {
                        const uploaded = await uploadSectionAudio(file);
                        setAudioUrl(uploaded.audioUrl);
                      } catch (err) {
                        setLocalError((err as Error).message || "Audio upload failed");
                      } finally {
                        setUploadingAudio(false);
                        e.target.value = "";
                      }
                    }}
                  />
                  {uploadingAudio ? "Uploading..." : "Upload Audio"}
                </label>
              </div>
              {audioUrl && (
                <audio controls src={audioUrl} className="mt-2 w-full h-8" />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Instructions (Markdown)
              </label>
              <textarea
                rows={2}
                aria-label="Instructions Markdown"
                value={instructionsMd}
                onChange={(e) => setInstructionsMd(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-300 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Passage (Markdown)
              </label>
              <textarea
                rows={6}
                aria-label="Passage Markdown"
                value={passageMd}
                onChange={(e) => setPassageMd(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-900 focus:outline-none focus:border-blue-300 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1">
                Transcript (Markdown, optional for Listening)
              </label>
              <textarea
                rows={3}
                aria-label="Transcript Markdown"
                value={transcriptMd}
                onChange={(e) => setTranscriptMd(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-900 focus:outline-none focus:border-blue-300 font-mono"
              />
            </div>

            {/* Inline Diff & Small-Edit Policy Summary */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      policy.isSmallEdit ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  <span className="font-semibold text-slate-800">
                    {policy.isSmallEdit
                      ? "Small Edit Policy Met (Reasons Optional)"
                      : "Substantive Edit (Reasons Recommended)"}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    Δ {policy.characterDiff} chars (Words: {origWords} → {newWords})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold text-[#334155] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-[10px] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-4 inline-flex items-center justify-center text-xs font-semibold rounded-[10px] border border-transparent bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:opacity-100"
              >
                Review &amp; Save
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Confirm-Before-Save Section Review Modal */}
      {isReviewConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Review Substantive Section Edit"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <div className="relative w-full max-w-2xl rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-xl space-y-5 text-[#0F172A] my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0F172A] tracking-tight">
                  Review Section Edit Confirmation
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Target: <span className="text-[#1D4ED8] font-medium">{origTitle || "Section"}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReviewConfirmOpen(false)}
                aria-label="Close modal"
                className="h-8 w-8 inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] rounded-[8px] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {(localError || errorBanner) && (
              <div className="p-3 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <svg className="w-4 h-4 shrink-0 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
                <span>{localError || errorBanner}</span>
              </div>
            )}

            {/* Title Diff */}
            {isTitleChanged && (
              <div className="space-y-1 text-xs">
                <span className="text-[10px] uppercase font-semibold text-[#64748B]">Section Title Diff:</span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-[8px] bg-rose-50 border border-rose-200 text-rose-800">
                    <div className="text-[9px] uppercase font-semibold text-rose-600 mb-0.5">Original Title</div>
                    <div>{origTitle || "(empty)"}</div>
                  </div>
                  <div className="p-2 rounded-[8px] bg-emerald-50 border border-emerald-200 text-emerald-800">
                    <div className="text-[9px] uppercase font-semibold text-emerald-700 mb-0.5">Edited Title</div>
                    <div>{title || "(empty)"}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Passage Diff */}
            {isPassageChanged && (
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between text-[10px] uppercase font-semibold text-[#64748B]">
                  <span>Passage Text Diff</span>
                  <span className="tabular-nums text-amber-700">Words: {origWords} → {newWords}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
                  <div className="p-3 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-800 font-mono overflow-x-auto max-h-36">
                    <div className="text-[9px] uppercase font-semibold text-rose-600 mb-1">Original Passage ({origWords} words)</div>
                    <div className="whitespace-pre-wrap">{origPassage || "(empty)"}</div>
                  </div>
                  <div className="p-3 rounded-[10px] bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono overflow-x-auto max-h-36">
                    <div className="text-[9px] uppercase font-semibold text-emerald-700 mb-1">Edited Passage ({newWords} words)</div>
                    <div className="whitespace-pre-wrap">{passageMd || "(empty)"}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Taxonomy Reasons */}
            <div className="space-y-2 text-xs">
              <span className="text-[10px] font-semibold text-[#64748B] uppercase tracking-wider block">
                Select Reason Taxonomy Tags:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FEEDBACK_REASONS.map((r) => {
                  const isChecked = selectedReasons.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-[10px] border transition-colors cursor-pointer ${
                        isChecked
                          ? "bg-[#EFF6FF] border-[#2563EB] ring-1 ring-[#2563EB]/25"
                          : "bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#CBD5E1]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() =>
                          setSelectedReasons((prev) =>
                            prev.includes(r.id) ? prev.filter((id) => id !== r.id) : [...prev, r.id]
                          )
                        }
                        className="mt-0.5 rounded border-[#CBD5E1] bg-white accent-[#2563EB]"
                      />
                      <div className="space-y-0.5">
                        <div className="font-semibold text-[#0F172A] text-xs">{r.label}</div>
                        <div className="text-[10px] text-[#64748B] leading-tight">{r.description}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Curator Comments */}
            <div className="space-y-1 text-xs">
              <label className="text-[10px] font-semibold text-[#64748B] uppercase tracking-wider block">
                Curator Justification / Comment (Optional):
              </label>
              <textarea
                rows={2}
                value={curatorComment}
                onChange={(e) => setCuratorComment(e.target.value)}
                placeholder="Describe reason for passage/title revision..."
                className="w-full rounded-[10px] border border-[#CBD5E1] bg-white p-2.5 text-xs text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#2563EB] font-sans"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E2E8F0] text-xs">
              <button
                type="button"
                onClick={() => setIsReviewConfirmOpen(false)}
                className="h-9 px-4 inline-flex items-center justify-center font-semibold text-[#334155] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] rounded-[10px] transition-colors cursor-pointer"
              >
                Back to Edit
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmSave}
                className="h-9 px-4 inline-flex items-center justify-center font-semibold rounded-[10px] border border-transparent bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:opacity-100"
              >
                {isSubmitting ? "Saving..." : "Confirm & Save Section"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
