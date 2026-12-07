"use client";

import { useRouter } from "next/navigation";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { getMasteryColor } from "../utils";

const CATEGORY_ACRONYMS = new Set(["IELTS", "TOEIC", "VSTEP", "CEFR", "AI", "UK", "US"]);

function formatDeckCategory(raw?: string): string {
  if (!raw || !raw.trim()) return "Other";
  return raw
    .trim()
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .map((word) => {
      const upper = word.toUpperCase();
      if (CATEGORY_ACRONYMS.has(upper)) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

export function DeckCard({
  deck,
  type,
  onRemove,
  removingId,
  onPublish,
  publishingId,
  onDelete,
  deletingId,
}: {
  deck: {
    id: string;
    title: string;
    descriptionMd?: string;
    category?: string;
    status?: string;
    cardCount?: number;
    dueCount?: number;
    mastery?: number;
    lastStudied?: string;
  };
  type: "own" | "subscribed";
  onRemove?: (deckId: string) => void;
  removingId?: string | null;
  onPublish?: (deckId: string) => void;
  publishingId?: string | null;
  onDelete?: (deckId: string) => void;
  deletingId?: string | null;
}) {
  const router = useRouter();
  const mastery = deck.mastery ?? 0;
  const isRemoving = removingId != null && removingId === deck.id;
  const isPublishing = publishingId != null && publishingId === deck.id;
  const isDeleting = deletingId != null && deletingId === deck.id;
  const isPublished = (deck.status ?? "").toUpperCase() === "PUBLISHED";

  return (
    <div className="duo-card-interactive p-5 sm:p-6 h-full flex flex-col">
      {/* Top row: Title + Mastery Ring */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-extrabold text-[#0F172A] line-clamp-2">
            {deck.title}
          </h2>
          {deck.descriptionMd && (
            <p className="text-sm text-[#475569] line-clamp-2 mt-1">
              {deck.descriptionMd}
            </p>
          )}
        </div>

        <ProgressRing
          progress={mastery}
          size={50}
          strokeWidth={4.5}
          color={getMasteryColor(mastery)}
        >
          <span className="text-xs font-extrabold tabular-nums text-[#0F172A]">
            {mastery}%
          </span>
        </ProgressRing>
      </div>

      {/* Meta Tags */}
      <div className="flex flex-wrap items-center gap-2 mt-4">
        {deck.category && (
          <span className="inline-flex items-center h-7 px-3 text-xs bg-[#EFF6FF] text-[#1D4ED8] rounded-full border-2 border-[#93C5FD] font-bold">
            {formatDeckCategory(deck.category)}
          </span>
        )}
        <span className="inline-flex items-center h-7 px-3 text-xs tabular-nums bg-[#F8FAFC] text-[#334155] rounded-full border-2 border-[#E2E8F0] font-bold">
          {deck.cardCount ?? 0} {(deck.cardCount ?? 0) === 1 ? "word" : "words"}
        </span>
        {typeof deck.dueCount === "number" && deck.dueCount > 0 && (
          <span className="inline-flex items-center h-7 px-3 text-xs tabular-nums bg-[#FFF7ED] text-[#C2410C] rounded-full border-2 border-[#FDBA74] font-bold">
            {deck.dueCount} due
          </span>
        )}
        {deck.lastStudied && (
          <span className="text-xs font-medium tabular-nums text-[#64748B]">
            Last studied:{" "}
            {new Date(deck.lastStudied).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        )}
      </div>

      {/* Action Row */}
      {type === "own" ? (
        <div className="mt-auto pt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => router.push(`/flashcards/${deck.id}`)}
            className="duo-btn-primary w-full h-10 text-[13.5px] inline-flex items-center justify-center"
          >
            Study Now
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push(`/flashcards/${deck.id}/edit`)}
              className="duo-btn-secondary flex-1 min-w-0 h-10 px-2.5 text-[13px] inline-flex items-center justify-center"
            >
              Edit
            </button>
            {!isPublished && onPublish && (
              <button
                type="button"
                onClick={() => onPublish(deck.id)}
                disabled={isPublishing}
                className="flex-1 min-w-0 h-10 px-2.5 rounded-[14px] bg-[#F0FDF4] text-[#15803D] text-[13px] font-bold border-2 border-[#86EFAC] shadow-[0_3px_0_#BBF7D0] hover:bg-[#16A34A] hover:text-white hover:border-[#15803D] disabled:opacity-60 disabled:cursor-not-allowed transition-all inline-flex items-center justify-center"
              >
                {isPublishing ? "..." : "Publish"}
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(deck.id)}
                disabled={isDeleting}
                className="flex-1 min-w-0 h-10 px-2.5 rounded-[14px] bg-[#FFF1F2] text-[#B91C1C] text-[13px] font-bold border-2 border-[#FDA4AF] shadow-[0_3px_0_#FECDD3] hover:bg-[#DC2626] hover:text-white hover:border-[#B91C1C] disabled:opacity-60 disabled:cursor-not-allowed transition-all inline-flex items-center justify-center"
              >
                {isDeleting ? "..." : "Delete"}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-auto pt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => router.push(`/flashcards/${deck.id}`)}
            className="duo-btn-primary flex-1 min-w-[100px] h-10 text-[13.5px] inline-flex items-center justify-center"
          >
            Study Now
          </button>
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(deck.id)}
              disabled={isRemoving}
              className="h-10 px-3.5 rounded-[14px] bg-[#FFF1F2] text-[#B91C1C] text-[13.5px] font-bold border-2 border-[#FDA4AF] shadow-[0_3px_0_#FECDD3] hover:bg-[#DC2626] hover:text-white hover:border-[#B91C1C] hover:shadow-[0_3px_0_#B91C1C] active:translate-y-[2px] active:shadow-[0_1px_0_#B91C1C] disabled:translate-y-0 disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0] disabled:shadow-none disabled:opacity-100 disabled:cursor-not-allowed transition-all inline-flex items-center justify-center"
            >
              {isRemoving ? "..." : "Remove"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
