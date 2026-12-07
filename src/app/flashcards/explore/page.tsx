"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getPublicHandler, getUserSubscriptions } from "@/services/vocabulary";
import DeckCard, { type PublicDeck } from "./components/DeckCard";
import { useUserStore } from "@/stores/userStore";

const CATEGORIES = [
  { value: "", label: "All" },
  { value: "IELTS", label: "IELTS" },
  { value: "Speaking", label: "Speaking" },
  { value: "TOEIC", label: "TOEIC" },
  { value: "VSTEP", label: "VSTEP" },
] as const;

export default function ExploreDecksPage() {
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

  const trimmedQuery = query.trim();
  const hasActiveFilters = Boolean(trimmedQuery || category);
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
        <Link
          href="/flashcards"
          className="duo-btn-secondary inline-flex items-center h-10 px-4 text-[13.5px]"
        >
          &larr; Back to Flashcards
        </Link>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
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
            className="duo-input w-full h-11 pl-10 pr-10 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              title="Clear search"
              className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6]"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          )}
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
          className="duo-input h-11 px-3.5 text-sm font-bold text-[#334155] sm:hidden"
        >
          <option value="">All categories</option>
          <option value="IELTS">IELTS</option>
          <option value="Speaking">Speaking</option>
          <option value="TOEIC">TOEIC</option>
          <option value="VSTEP">VSTEP</option>
        </select>

        <div
          role="group"
          aria-label="Filter by category"
          className="hidden sm:flex flex-wrap items-center gap-2"
        >
          {CATEGORIES.map((c) => {
            const active = category === c.value;
            return (
              <button
                key={c.value || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(c.value)}
                className={`inline-flex min-h-[40px] items-center rounded-[12px] border-2 px-4 text-sm font-bold transition-all active:translate-y-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
                  active
                    ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:shadow-[0_1px_0_#38BDF8]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F8FAFC] active:shadow-[0_1px_0_#CBD5E1]"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      {!loading && !error && (
        <p aria-live="polite" className="mb-4 text-xs font-bold text-[#64748B]">
          Showing {filteredDecks.length}{" "}
          {filteredDecks.length === 1 ? "deck" : "decks"}
          {category ? ` in ${category}` : ""}
          {trimmedQuery ? ` matching "${trimmedQuery}"` : ""}
        </p>
      )}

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
        <div className="duo-card p-8 text-center space-y-4">
          {hasActiveFilters ? (
            <>
              <p className="text-sm font-semibold text-[#475569]">
                {trimmedQuery && category
                  ? `No decks match "${trimmedQuery}" in ${category}.`
                  : trimmedQuery
                  ? `No decks match "${trimmedQuery}".`
                  : `No decks available in ${category}.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory("");
                }}
                className="duo-btn-secondary inline-flex h-10 items-center px-5 text-sm"
              >
                Clear filters
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-[#64748B]">
                You&apos;ve already subscribed to all available decks (or none are published yet).
              </p>
              <Link
                href="/flashcards"
                className="duo-btn-primary inline-flex h-10 items-center px-5 text-sm"
              >
                Back to My Flashcards
              </Link>
            </>
          )}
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
