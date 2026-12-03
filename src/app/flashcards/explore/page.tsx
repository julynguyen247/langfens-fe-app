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

    getPublicHandler({ status, category: category || undefined })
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
      .catch((e: unknown) => {
        if (cancelled) return;
        const errMessage = e instanceof Error ? e.message : "Failed to load decks.";
        setError(errMessage);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [status, category, user?.id]);

  const filteredDecks = decks.filter((d) =>
    d.title?.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <main className="min-h-screen w-full bg-[var(--background)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center gap-4">
          <button
            onClick={() => router.back()}
            className="inline-flex items-center self-start px-5 py-2.5 rounded-full bg-white text-[var(--foreground)] font-bold border-[2px] border-[var(--border)] hover:border-[var(--primary)] active:scale-[0.98] transition-all"
          >
            Back
          </button>
          <h1
            className="text-3xl sm:text-4xl font-extrabold text-[var(--foreground)]"
            style={{ fontFamily: "var(--font-heading)" }}
          >
            Explore Decks
          </h1>
        </div>

        {/* Filters */}
        <div className="mb-8 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[250px] flex-1">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search decks..."
              className="w-full rounded-xl border-[2px] border-[var(--border)] bg-white py-2.5 px-4 text-[var(--foreground)] font-medium outline-none transition-colors focus:border-[var(--primary)]"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border-[2px] border-[var(--border)] bg-white px-4 py-2.5 text-[var(--foreground)] font-medium outline-none transition-colors focus:border-[var(--primary)]"
          >
            <option value="">All categories</option>
            <option value="study">Study</option>
            <option value="vocab">Vocabulary</option>
            <option value="grammar">Grammar</option>
          </select>
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="animate-pulse bg-white border-[3px] border-[var(--border)] rounded-[2rem] p-6"
              >
                <div className="h-5 bg-[var(--border)] rounded-full w-3/4 mb-3" />
                <div className="h-4 bg-[var(--background)] rounded-full w-full mb-2" />
                <div className="h-4 bg-[var(--background)] rounded-full w-2/3 mb-4" />
                <div className="flex gap-2 mb-5">
                  <div className="h-6 bg-[var(--background)] rounded-full w-20" />
                  <div className="h-6 bg-[var(--background)] rounded-full w-16" />
                </div>
                <div className="h-10 bg-[var(--border)] rounded-full" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-white border-[3px] border-[var(--destructive)]/30 rounded-[2rem] p-8 text-center">
            <p className="text-[var(--destructive)] font-bold">{error}</p>
          </div>
        ) : filteredDecks.length === 0 ? (
          <div className="bg-white border-[3px] border-[var(--border)] rounded-[2rem] p-8 text-center">
            <p className="text-[var(--text-muted)] font-bold">
              No matching decks found (or all are already subscribed).
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredDecks.map((deck) => (
              <DeckCard key={deck.id} deck={deck} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
