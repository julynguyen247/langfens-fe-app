"use client";

import { useEffect, useState } from "react";
import { getPublicHandler, getUserSubscriptions } from "@/services/vocabulary";
import { useRouter } from "next/navigation";
import DeckCard, { type PublicDeck } from "./components/DeckCard";
import { useUserStore } from "@/stores/userStore";

export default function ExploreDecksPage() {
  const router = useRouter();
  const { user } = useUserStore();

  const [decks, setDecks] = useState<PublicDeck[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const status = "PUBLISHED";

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const subsPromise = user?.id
      ? getUserSubscriptions(user.id).catch(() => ({ data: [] }))
      : Promise.resolve({ data: [] });

    getPublicHandler({ status, category: category || undefined, pageSize: 50 })
      .then((pubRes) => {
        if (cancelled) return;
        const rawDecks = Array.isArray(pubRes.data)
          ? pubRes.data
          : pubRes.data?.data ?? [];
        setDecks(rawDecks as PublicDeck[]);
        setLoading(false);

        return subsPromise.then((subRes) => {
          if (cancelled) return;
          const subsPayload = Array.isArray(subRes.data)
            ? subRes.data
            : subRes.data?.data ?? [];
          const subscribedIds: Record<string, true> = {};
          for (const s of subsPayload as Array<{ deckId?: string; id?: string }>) {
            const key = String(s.deckId ?? s.id ?? "");
            if (key) subscribedIds[key] = true;
          }
          if (Object.keys(subscribedIds).length > 0) {
            setDecks((prev) =>
              prev.filter((d) => !subscribedIds[String(d.id)])
            );
          }
        });
      })
      .catch(() => {
        if (cancelled) return;
        setError("Failed to load decks. Please try again.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [status, category, user?.id, reloadNonce]);

  const filteredDecks = decks.filter((d) =>
    d.title?.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Explore Decks
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Discover published vocabulary decks created by the community.
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.back()}
          className="duo-btn-secondary h-10 px-4 text-[13.5px]"
        >
          &larr; Back
        </button>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[240px] max-w-md flex-1">
          <svg
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search decks..."
            aria-label="Search decks"
            className="duo-input w-full h-11 pl-10 pr-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
          className="duo-input h-11 px-3.5 text-sm font-bold text-[#334155]"
        >
          <option value="">All categories</option>
          <option value="IELTS">IELTS</option>
          <option value="Speaking">Speaking</option>
          <option value="TOEIC">TOEIC</option>
          <option value="VSTEP">VSTEP</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="duo-card animate-pulse p-5 sm:p-6"
            >
              <div className="h-5 bg-[#E2E8F0] rounded-[8px] w-3/4 mb-3" />
              <div className="h-4 bg-[#F1F5F9] rounded-[8px] w-full mb-2" />
              <div className="h-4 bg-[#F1F5F9] rounded-[8px] w-2/3 mb-4" />
              <div className="flex gap-2 mb-5">
                <div className="h-7 bg-[#F1F5F9] rounded-full w-24" />
                <div className="h-7 bg-[#F1F5F9] rounded-full w-16" />
              </div>
              <div className="h-10 bg-[#E2E8F0] rounded-[14px]" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center shadow-[0_4px_0_#FECDD3] space-y-4">
          <p className="text-sm font-bold text-[#B91C1C]">{error}</p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="duo-btn-secondary h-10 px-5 text-sm text-[#B91C1C]"
          >
            Retry
          </button>
        </div>
      ) : filteredDecks.length === 0 ? (
        <div className="duo-card p-8 text-center">
          <p className="text-sm font-semibold text-[#64748B]">
            No matching decks found (or all are already subscribed).
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDecks.map((deck) => (
            <DeckCard key={deck.id} deck={deck} />
          ))}
        </div>
      )}
    </div>
  );
}
