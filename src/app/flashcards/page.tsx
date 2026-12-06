"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useUserStore } from "@/stores/userStore";
import { deleteDeck, getOwnDecks, getUserSubscriptions, publishDeck, unsubscribeDeck } from "@/services/vocabulary";

import { type TabKey, type ApiDeck, type Subscription } from "./types";
import { pickArray } from "./utils";
import { SkeletonCard } from "./components/SkeletonCard";
import { DeckCard } from "./components/DeckCard";
import { EmptyState } from "./components/EmptyState";
import Modal from "@/components/Modal";

export default function FlashcardsPage() {
  const { user } = useUserStore();
  const [activeTab, setActiveTab] = useState<TabKey>("own");
  const [ownDecks, setOwnDecks] = useState<ApiDeck[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [loadingTab, setLoadingTab] = useState<TabKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteDeck, setConfirmDeleteDeck] = useState<ApiDeck | null>(null);

  const loadOwn = async () => {
    if (!user?.id) return;
    setLoadingTab("own");
    setError(null);
    try {
      const res = await getOwnDecks(user.id);
      const data = pickArray<ApiDeck>(res);
      setOwnDecks(data);
    } catch {
      setError("Could not load your decks. Please try again.");
    } finally {
      setLoadingTab(null);
    }
  };

  const loadSubs = async () => {
    if (!user?.id) return;
    setLoadingTab("subs");
    setError(null);
    try {
      const res = await getUserSubscriptions(user.id);
      setSubs((res as { data?: { data?: Subscription[] } })?.data?.data ?? []);
    } catch {
      setError("Could not load subscribed decks. Please try again.");
    } finally {
      setLoadingTab(null);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    loadOwn();
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    if (activeTab === "own" && ownDecks.length === 0) loadOwn();
    if (activeTab === "subs" && subs.length === 0) loadSubs();
  }, [activeTab, user?.id]);

  const handleUnsubscribe = async (deckId: string) => {
    if (!user?.id || removingId) return;
    setRemovingId(deckId);
    setError(null);
    try {
      await unsubscribeDeck(user.id, deckId);
      setSubs((prev) => prev.filter((s) => s.deckId !== deckId));
    } catch {
      setError("Could not unsubscribe from this deck. Please try again.");
    } finally {
      setRemovingId(null);
    }
  };

  const handlePublishDeck = async (deckId: string) => {
    if (!user?.id || publishingId) return;
    setPublishingId(deckId);
    setError(null);
    try {
      await publishDeck(deckId);
      setOwnDecks((prev) =>
        prev.map((d) => (d.id === deckId ? { ...d, status: "PUBLISHED" } : d))
      );
    } catch {
      setError("Could not publish this deck. Please try again.");
    } finally {
      setPublishingId(null);
    }
  };

  const handleRequestDeleteDeck = (deckId: string) => {
    const target = ownDecks.find((d) => d.id === deckId) ?? null;
    if (target) setConfirmDeleteDeck(target);
  };

  const handleConfirmDeleteDeck = async () => {
    if (!user?.id || !confirmDeleteDeck || deletingId) return;
    const deckId = confirmDeleteDeck.id;
    setDeletingId(deckId);
    setError(null);
    try {
      await deleteDeck(deckId);
      setOwnDecks((prev) => prev.filter((d) => d.id !== deckId));
      setSubs((prev) => prev.filter((s) => s.deckId !== deckId));
      setConfirmDeleteDeck(null);
    } catch {
      setError("Could not delete this deck. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const isLoading = loadingTab === activeTab;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Vocabulary Decks
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Manage your collections or discover new topics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/flashcards/create"
            className="duo-btn-primary inline-flex items-center justify-center h-10 px-5 text-sm"
          >
            Create Deck
          </Link>
          <Link
            href="/flashcards/explore"
            className="duo-btn-secondary inline-flex items-center justify-center h-10 px-5 text-sm"
          >
            Explore Store
          </Link>
        </div>
      </div>

      {/* TABS */}
      <div className="flex items-center gap-2.5 mb-6">
        <button
          type="button"
          onClick={() => setActiveTab("own")}
          aria-pressed={activeTab === "own"}
          className={`h-10 px-5 rounded-full font-bold text-sm border-2 transition-all active:translate-y-[1px] ${
            activeTab === "own"
              ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8]"
              : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F0F9FF] hover:text-[#1D4ED8]"
          }`}
        >
          My Decks
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("subs")}
          aria-pressed={activeTab === "subs"}
          className={`h-10 px-5 rounded-full font-bold text-sm border-2 transition-all active:translate-y-[1px] ${
            activeTab === "subs"
              ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8]"
              : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#7DD3FC] hover:bg-[#F0F9FF] hover:text-[#1D4ED8]"
          }`}
        >
          Subscribed
        </button>
      </div>

      {/* INLINE ERROR BANNER */}
      {error && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-sm text-[#B91C1C] shadow-[0_3px_0_#FECDD3]"
        >
          <span className="font-bold">{error}</span>
          <button
            type="button"
            onClick={() => (activeTab === "own" ? loadOwn() : loadSubs())}
            className="duo-btn-secondary h-8 px-3 text-xs text-[#B91C1C]"
          >
            Retry
          </button>
        </div>
      )}

      {/* DECK CARDS GRID */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : (
        <>
          {/* Own Decks */}
          {activeTab === "own" && ownDecks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <Link
                href="/flashcards/create"
                className="group flex flex-col items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-[#93C5FD] bg-white shadow-[0_4px_0_#E2E8F0] hover:-translate-y-[1px] hover:bg-[#F0F9FF] hover:border-[#1CB0F6] hover:shadow-[0_5px_0_#BAE6FD] active:translate-y-[2px] active:shadow-[0_2px_0_#BAE6FD] transition-all min-h-[210px]"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-[14px] border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] shadow-[0_3px_0_#E2E8F0] group-hover:border-[#93C5FD] group-hover:bg-white group-hover:text-[#1D4ED8] group-hover:shadow-[0_3px_0_#BAE6FD] transition-all">
                  <svg
                    width={18}
                    height={18}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14" />
                    <path d="M5 12h14" />
                  </svg>
                </span>
                <span className="text-sm font-bold text-[#475569] group-hover:text-[#1D4ED8] transition-colors">
                  Create Deck
                </span>
              </Link>
              {ownDecks.map((deck) => (
                <DeckCard
                  key={deck.id}
                  deck={deck}
                  type="own"
                  onPublish={handlePublishDeck}
                  publishingId={publishingId}
                  onDelete={handleRequestDeleteDeck}
                  deletingId={deletingId}
                />
              ))}
            </div>
          )}

          {/* Subscribed Decks */}
          {activeTab === "subs" && subs.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {subs.map((s) => (
                <DeckCard
                  key={s.deckId}
                  deck={{
                    id: s.deckId,
                    title: s.title,
                    descriptionMd: s.descriptionMd,
                    category: s.category,
                    cardCount: s.cardCount,
                    dueCount: s.dueCount,
                    mastery: s.mastery,
                    lastStudied: s.lastStudied,
                  }}
                  type="subscribed"
                  onRemove={handleUnsubscribe}
                  removingId={removingId}
                />
              ))}
            </div>
          )}

          {/* Empty State - Own (header already displays Create Deck CTA) */}
          {activeTab === "own" && ownDecks.length === 0 && !error && (
            <EmptyState
              title="You haven't created any decks yet"
              subtitle="Use Create Deck above to build your first vocabulary collection."
            />
          )}

          {/* Empty State - Subscribed */}
          {activeTab === "subs" && subs.length === 0 && !error && (
            <EmptyState
              title="No subscribed decks yet"
              subtitle="Browse the community store to add curated IELTS vocabulary decks."
              actionLabel="Explore Store"
              actionHref="/flashcards/explore"
            />
          )}
        </>
      )}
      <Modal
        open={Boolean(confirmDeleteDeck)}
        onClose={() => {
          if (!deletingId) setConfirmDeleteDeck(null);
        }}
        title="Delete Deck?"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDeleteDeck(null)}
              disabled={Boolean(deletingId)}
              className="duo-btn-secondary h-10 px-4 text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteDeck()}
              disabled={Boolean(deletingId)}
              className="h-10 px-4 rounded-[14px] bg-[#DC2626] text-white text-sm font-bold border-2 border-[#B91C1C] shadow-[0_3px_0_#991B1B] hover:bg-[#B91C1C] disabled:opacity-60 transition-all"
            >
              {deletingId ? "Deleting..." : "Delete Deck"}
            </button>
          </>
        }
      >
        <p className="text-sm font-medium text-[#475569]">
          Are you sure you want to permanently delete{" "}
          <span className="font-extrabold text-[#0F172A]">
            {confirmDeleteDeck?.title}
          </span>
          ? All flashcards and review history in this deck will be removed.
        </p>
      </Modal>
    </div>
  );
}
