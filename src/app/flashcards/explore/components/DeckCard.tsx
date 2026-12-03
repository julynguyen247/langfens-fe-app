"use client";

import Link from "next/link";
import { useState } from "react";
import { subscribeDeck } from "@/services/vocabulary";
import { useUserStore } from "@/stores/userStore";

export interface PublicDeck {
  id: string;
  title: string;
  description?: string;
  category?: string;
  status?: string;
  creator?: string;
  cardCount?: number;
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to subscribe.");
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="group bg-white border-[3px] border-[var(--border)] rounded-[2rem] hover:border-[var(--primary)] transition-all duration-200 p-6 flex flex-col">
      <h2
        className="text-lg font-bold text-[var(--foreground)] line-clamp-1 group-hover:text-[var(--primary)] transition-colors"
        style={{ fontFamily: "var(--font-heading)" }}
      >
        {deck.title}
      </h2>

      {deck.creator && (
        <p className="mt-1 text-xs font-bold text-[var(--text-muted)]">
          by {deck.creator}
        </p>
      )}

      <p className="mt-2 text-sm text-[var(--text-muted)] line-clamp-2">
        {deck.description || "No description."}
      </p>

      <div className="mt-3 flex items-center gap-2 text-xs">
        <span className="rounded-full bg-[var(--primary-light)] text-[var(--primary)] px-3 py-1 border-[2px] border-[var(--primary)]/20 font-bold">
          {deck.category || "other"}
        </span>
        {deck.cardCount !== undefined && (
          <span
            className="rounded-full bg-[var(--background)] text-[var(--text-body)] px-3 py-1 border-[2px] border-[var(--border)] font-bold"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {deck.cardCount} words
          </span>
        )}
      </div>

      {error && (
        <p className="mt-3 text-xs font-semibold text-[var(--destructive)]" role="alert">
          {error}
        </p>
      )}

      <div className="mt-auto pt-5 grid grid-cols-2 gap-2">
        <Link
          href={`/flashcards/${deck.id}`}
          className="flex items-center justify-center h-10 rounded-full bg-[var(--primary)] text-white text-sm font-bold border-[2px] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)] active:scale-[0.98] transition-all"
        >
          Study Now
        </Link>

        <button
          type="button"
          onClick={handleSubscribe}
          disabled={subscribed || subscribing || !user?.id}
          className={`h-10 rounded-full text-sm font-bold transition-all active:scale-[0.98] ${
            subscribed
              ? "bg-[var(--primary)] text-white border-[2px] border-[var(--primary-dark)]"
              : "bg-white text-[var(--primary)] border-[2px] border-[var(--border)] hover:border-[var(--primary)]"
          } disabled:opacity-60 disabled:cursor-not-allowed`}
        >
          {subscribed ? "Subscribed" : subscribing ? "Subscribing..." : "Clone"}
        </button>
      </div>
    </div>
  );
}
