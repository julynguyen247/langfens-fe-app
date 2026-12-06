"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { getBookmarks, deleteBookmark } from "@/services/bookmarks";
import { EmptyState } from "@/components/ui/EmptyState";

type Bookmark = {
  id: string;
  questionId: string;
  attemptId?: string | null;
  skill?: string | null;
  questionType?: string | null;
  questionContent?: string | null;
  note?: string | null;
  createdAt: string;
  attemptStatus?: string | null;
  examTitle?: string | null;
};

function isInProgressAttempt(status?: string | null): boolean {
  const upper = (status ?? "").trim().toUpperCase();
  return Boolean(upper && upper !== "GRADED" && upper !== "SUBMITTED");
}

function getBookmarkHref(bookmark: Bookmark): string {
  const skillUpper = (bookmark.skill ?? "").trim().toUpperCase();
  if (isInProgressAttempt(bookmark.attemptStatus)) {
    if (skillUpper === "PLACEMENT") return `/placement/${bookmark.attemptId}`;
    if (skillUpper === "GRAMMAR") return `/grammar/practice/${bookmark.attemptId}`;
    const slug = ["reading", "listening", "writing", "speaking"].includes(
      skillUpper.toLowerCase()
    )
      ? skillUpper.toLowerCase()
      : "reading";
    return `/do-test/${slug}/${bookmark.attemptId}`;
  }
  if (skillUpper === "PLACEMENT") return `/placement/${bookmark.attemptId}/result`;
  if (skillUpper === "WRITING" || skillUpper === "SPEAKING") {
    return `/attempts/${bookmark.attemptId}?source=${skillUpper.toLowerCase()}`;
  }
  return `/attempts/${bookmark.attemptId}`;
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  TRUE_FALSE_NOT_GIVEN: "True / False / Not Given",
  YES_NO_NOT_GIVEN: "Yes / No / Not Given",
  MCQ_SINGLE: "Multiple Choice",
  MCQ_MULTIPLE: "Multiple Selection",
  MATCHING_HEADING: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  SENTENCE_COMPLETION: "Sentence Completion",
  DIAGRAM_LABEL: "Diagram Labelling",
  SHORT_ANSWER: "Short Answer",
  MAP_LABEL: "Map Labelling",
  FLOW_CHART: "Flow Chart Completion",
};

function formatQuestionType(raw: string): string {
  const key = raw.trim().toUpperCase().replace(/\s+/g, "_");
  if (QUESTION_TYPE_LABELS[key]) return QUESTION_TYPE_LABELS[key];
  return raw
    .trim()
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function formatSkillLabel(raw?: string | null): string {
  if (!raw || !raw.trim()) return "—";
  return raw
    .trim()
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function BookmarkOutlineIcon() {
  return (
    <svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </svg>
  );
}

export default function BookmarksPage() {
  const router = useRouter();
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    loadBookmarks();
  }, [filter]);

  async function loadBookmarks() {
    setLoading(true);
    try {
      const opts = filter !== "all" ? { skill: filter } : undefined;
      const res = await getBookmarks(opts);
      const responseData = (res as { data?: { data?: { items?: Bookmark[] } | Bookmark[] } })?.data?.data ?? (res as { data?: { items?: Bookmark[] } | Bookmark[] })?.data;
      const items = Array.isArray(responseData) ? responseData : responseData?.items ?? [];
      setBookmarks(Array.isArray(items) ? items : []);
    } catch (error) {
      console.error("Failed to load bookmarks:", error);
      setBookmarks([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(questionId: string) {
    setDeletingId(questionId);
    try {
      await deleteBookmark(questionId);
      setBookmarks((prev) => prev.filter((b) => b.questionId !== questionId));
    } catch (error) {
      console.error("Failed to delete bookmark:", error);
    } finally {
      setDeletingId(null);
    }
  }

  function getSkillBadgeStyle(skill?: string | null) {
    const styles: Record<string, string> = {
      reading: "bg-[var(--skill-reading-light)] text-[var(--skill-reading)] border-[var(--skill-reading-border)]",
      listening: "bg-[var(--skill-listening-light)] text-[var(--skill-listening)] border-[var(--skill-listening-border)]",
      writing: "bg-[var(--skill-writing-light)] text-[var(--skill-writing)] border-[var(--skill-writing-border)]",
      speaking: "bg-[var(--skill-speaking-light)] text-[var(--skill-speaking)] border-[var(--skill-speaking-border)]",
    };
    return styles[(skill ?? "").toLowerCase()] || "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]";
  }

  function formatDate(iso: string) {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "—";
    }
  }

  const filters = [
    { id: "all", label: "All" },
    { id: "reading", label: "Reading" },
    { id: "listening", label: "Listening" },
    { id: "writing", label: "Writing" },
    { id: "speaking", label: "Speaking" },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Saved Items
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Questions you have bookmarked for review
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-1.5">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`h-9 px-4 text-sm font-bold rounded-full border-2 transition-all active:translate-y-[1px] whitespace-nowrap ${
              filter === f.id
                ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8]"
                : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F0F9FF] hover:text-[#1D4ED8]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="duo-card p-5 sm:p-6 animate-pulse"
            >
              <div className="flex gap-4">
                <div className="w-10 h-10 bg-[#E2E8F0] rounded-[12px]" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-3/4 bg-[#E2E8F0] rounded-[8px]" />
                  <div className="h-3.5 w-1/2 bg-[#F1F5F9] rounded-[8px]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : bookmarks.length === 0 ? (
        <div className="duo-card">
          <EmptyState
            icon={<BookmarkOutlineIcon />}
            title="No saved items yet"
            subtitle="Bookmark questions during practice to review them later"
            ctaText="Start Practicing"
            ctaHref="/practice"
          />
        </div>
      ) : (
        <div className="space-y-4">
          <AnimatePresence>
            {bookmarks.map((bookmark) => (
              <motion.div
                key={bookmark.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -16 }}
                className="duo-card p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    {bookmark.examTitle && (
                      <p className="text-xs font-semibold text-[#64748B] truncate mb-1">
                        {bookmark.examTitle}
                      </p>
                    )}
                    <p className="text-sm font-bold text-[#0F172A] line-clamp-2">
                      {bookmark.questionContent || "Bookmarked Question"}
                    </p>
                    <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                      <span
                        className={`inline-flex items-center h-7 px-3 text-xs font-bold rounded-full border-2 ${getSkillBadgeStyle(bookmark.skill)}`}
                      >
                        {formatSkillLabel(bookmark.skill)}
                      </span>
                      {bookmark.questionType && (
                        <span className="inline-flex items-center h-7 px-3 text-xs font-bold rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                          {formatQuestionType(bookmark.questionType)}
                        </span>
                      )}
                      {isInProgressAttempt(bookmark.attemptStatus) && (
                        <span className="inline-flex items-center h-7 px-3 text-xs font-bold rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]">
                          In progress
                        </span>
                      )}
                      <span className="text-xs font-semibold tabular-nums text-[#64748B]">
                        {formatDate(bookmark.createdAt)}
                      </span>
                    </div>
                    {bookmark.note && (
                      <p className="mt-3 text-xs font-medium text-[#334155] bg-[#F8FAFC] px-3.5 py-2.5 rounded-[12px] border-2 border-[#E2E8F0]">
                        Note: {bookmark.note}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    {bookmark.attemptId && (
                      <button
                        type="button"
                        onClick={() => router.push(getBookmarkHref(bookmark))}
                        className={
                          isInProgressAttempt(bookmark.attemptStatus)
                            ? "duo-btn-primary h-10 px-4 text-[13.5px]"
                            : "duo-btn-secondary h-10 px-4 text-[13.5px] text-[#1D4ED8]"
                        }
                      >
                        {isInProgressAttempt(bookmark.attemptStatus) ? "Resume Test" : "View"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(bookmark.questionId)}
                      disabled={deletingId === bookmark.questionId}
                      className="h-10 px-4 rounded-[14px] text-[13.5px] font-bold text-[#B91C1C] bg-[#FFF1F2] border-2 border-[#FDA4AF] shadow-[0_3px_0_#FECDD3] hover:bg-[#DC2626] hover:text-white hover:border-[#B91C1C] hover:shadow-[0_3px_0_#B91C1C] active:translate-y-[2px] active:shadow-[0_1px_0_#B91C1C] disabled:translate-y-0 disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:shadow-none disabled:opacity-100 disabled:cursor-not-allowed transition-all"
                    >
                      {deletingId === bookmark.questionId ? "Removing..." : "Remove"}
                    </button>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Stats Footer */}
      {bookmarks.length > 0 && (
        <div className="mt-6 text-center">
          <span className="inline-flex items-center text-xs font-bold tabular-nums text-[#475569] bg-white px-4 py-1.5 rounded-full border-2 border-[#E2E8F0] shadow-[0_2px_0_#E2E8F0]">
            {bookmarks.length} item{bookmarks.length !== 1 ? "s" : ""} saved
          </span>
        </div>
      )}
    </div>
  );
}
