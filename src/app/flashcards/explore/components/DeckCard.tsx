"use client";

import Link from "next/link";
import { useState } from "react";
import { subscribeDeck } from "@/services/vocabulary";
import { useUserStore } from "@/stores/userStore";

export interface PublicDeck {
  id: string;
  title: string;
  description?: string;
  descriptionMd?: string;
  category?: string;
  status?: string;
  creator?: string;
  cardCount?: number;
}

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

export default function DeckCard({ deck }: { deck: PublicDeck }) {
  const { user } = useUserStore();
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [error, setError] = useState("");

  const handleSubscribe = async () => {
    if (!user?.id || !deck.id || subscribed || subscribing) return;

    setSubscribing(true);
    setError("");
    try {
      await subscribeDeck(user.id, deck.id);
      setSubscribed(true);
    } catch {
      setError("Unable to subscribe. Please try again.");
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="duo-card-interactive p-5 sm:p-6 flex flex-col">
      <h2 className="text-base font-extrabold text-[#0F172A] line-clamp-1">
        {deck.title}
      </h2>

      {deck.creator && (
        <p className="mt-1 text-xs font-semibold text-[#64748B]">
          by {deck.creator}
        </p>
      )}

      <p className="mt-2 text-sm text-[#475569] line-clamp-2">
        {deck.description || deck.descriptionMd || "No description."}
      </p>

      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center h-7 px-3 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#93C5FD] font-bold">
          {formatDeckCategory(deck.category)}
        </span>
        {deck.cardCount !== undefined && (
          <span className="inline-flex items-center h-7 px-3 rounded-full bg-[#F8FAFC] text-[#334155] border-2 border-[#E2E8F0] font-bold tabular-nums">
            {deck.cardCount} {deck.cardCount === 1 ? "word" : "words"}
          </span>
        )}
      </div>

      {error && (
        <p className="mt-3 text-xs font-bold text-[#B91C1C]" role="alert">
          {error}
        </p>
      )}

      <div className="mt-auto pt-5 grid grid-cols-2 gap-2.5">
        <Link
          href={`/flashcards/${deck.id}`}
          className="duo-btn-primary inline-flex items-center justify-center h-10 text-[13.5px]"
        >
          Study Now
        </Link>

        <button
          type="button"
          onClick={handleSubscribe}
          disabled={subscribed || subscribing || !user?.id}
          className={
            subscribed
              ? "h-10 rounded-[14px] border-2 border-[#58CC02] bg-[#F0FDF4] text-[13.5px] font-bold text-[#15803D] shadow-[0_3px_0_#86EFAC] disabled:opacity-100"
              : "duo-btn-secondary h-10 text-[13.5px]"
          }
        >
          {subscribed ? "Subscribed" : subscribing ? "Subscribing..." : "Subscribe"}
        </button>
      </div>
    </div>
  );
}
