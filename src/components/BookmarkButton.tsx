"use client";

import { useState } from "react";
import { createBookmark, deleteBookmark } from "@/services/bookmarks";

type BookmarkButtonProps = {
  questionId: string;
  attemptId?: string;
  isBookmarked?: boolean;
  questionContent?: string;
  skill?: string;
  questionType?: string;
  onToggle?: (newState: boolean) => void;
  className?: string;
};

export default function BookmarkButton({
  questionId,
  attemptId,
  isBookmarked = false,
  questionContent,
  skill,
  questionType,
  onToggle,
  className = "",
}: BookmarkButtonProps) {
  const [bookmarked, setBookmarked] = useState(isBookmarked);
  const [loading, setLoading] = useState(false);

  const handleToggle = async () => {
    if (loading) return;

    try {
      setLoading(true);
      if (bookmarked) {
        await deleteBookmark(questionId);
        setBookmarked(false);
        onToggle?.(false);
      } else {
        await createBookmark(questionId, {
          attemptId,
          questionContent,
          skill,
          questionType,
        });
        setBookmarked(true);
        onToggle?.(true);
      }
    } catch (error) {
      console.error("Failed to toggle bookmark:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={loading}
      aria-pressed={bookmarked}
      aria-label={bookmarked ? "Remove bookmark" : "Flag question for review"}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border-2 transition-all active:translate-y-[1px] active:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100 ${
        bookmarked
          ? "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309] shadow-[0_2px_0_#FDE68A] hover:bg-[#FEF3C7]"
          : "border-transparent bg-transparent text-[#94A3B8] hover:border-[#E2E8F0] hover:bg-[#F8FAFC] hover:text-[#475569] hover:shadow-[0_2px_0_#E2E8F0]"
      } ${className}`}
      title={bookmarked ? "Remove flag" : "Flag for review"}
    >
      <svg
        className="h-[15px] w-[15px]"
        viewBox="0 0 24 24"
        fill={bookmarked ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={1.9}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z"
        />
      </svg>
    </button>
  );
}
