"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useUserStore } from "@/stores/userStore";
import {
  createDeckCard,
  deleteCard,
  getDeckCards,
  getOwnDecks,
  publishDeck,
  updateCard,
  updateDeck,
} from "@/services/vocabulary";
import { pickArray } from "../../utils";
import type { ApiDeck } from "../../types";

type EditableCard = {
  id?: string;
  frontMd: string;
  backMd: string;
  hintMd: string;
  dirty?: boolean;
};

const INPUT_CLASS =
  "duo-input w-full h-11 px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]";

export default function EditDeckPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const router = useRouter();
  const { user } = useUserStore();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [title, setTitle] = useState("");
  const [descriptionMd, setDescriptionMd] = useState("");
  const [category, setCategory] = useState("IELTS");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">("DRAFT");

  const [cards, setCards] = useState<EditableCard[]>([]);
  const [removedCardIds, setRemovedCardIds] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!deckId || !user?.id) {
      if (!user?.id) setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    Promise.all([getOwnDecks(user.id), getDeckCards(String(deckId))])
      .then(([ownRes, cardsRes]) => {
        if (cancelled) return;
        const own = pickArray<ApiDeck>(ownRes).find((d) => String(d.id) === String(deckId));
        if (!own) {
          setLoadError("Custom deck not found or you do not have permission to edit it.");
          return;
        }
        setTitle(own.title ?? "");
        setDescriptionMd(own.descriptionMd ?? "");
        const upperCat = (own.category ?? "").toUpperCase();
        setCategory(
          upperCat === "TOEIC" || upperCat === "VSTEP" || upperCat === "IELTS"
            ? upperCat
            : "IELTS"
        );
        setStatus((own.status ?? "").toUpperCase() === "PUBLISHED" ? "PUBLISHED" : "DRAFT");

        const rawCards = Array.isArray(cardsRes.data)
          ? cardsRes.data
          : cardsRes.data?.data ?? [];
        setCards(
          (rawCards as Array<Record<string, unknown>>).map((c) => ({
            id: String(c.id ?? c.cardId ?? ""),
            frontMd: String(c.frontMd ?? ""),
            backMd: String(c.backMd ?? ""),
            hintMd: String(c.hintMd ?? ""),
          }))
        );
        setRemovedCardIds([]);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load deck details. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [deckId, user?.id, reloadNonce]);

  const handleCardChange = (idx: number, patch: Partial<EditableCard>) => {
    setCards((prev) =>
      prev.map((c, i) => (i === idx ? { ...c, ...patch, dirty: true } : c))
    );
  };

  const handleAddCard = () => {
    setCards((prev) => [...prev, { frontMd: "", backMd: "", hintMd: "", dirty: true }]);
  };

  const handleRemoveCard = (idx: number) => {
    const target = cards[idx];
    if (target?.id) {
      setRemovedCardIds((prev) => [...prev, target.id!]);
    }
    setCards((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    if (!deckId || saving || publishing) return;
    if (title.trim().length < 3) {
      setSaveError("Deck name must be at least 3 characters.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSaveNotice(null);

    try {
      await updateDeck(String(deckId), {
        title: title.trim(),
        descriptionMd: descriptionMd.trim(),
        category,
        status,
      });

      for (const removedId of removedCardIds) {
        await deleteCard(removedId);
      }

      const validCards = cards.filter((c) => c.frontMd.trim() && c.backMd.trim());
      for (const card of validCards) {
        if (card.id && card.dirty) {
          await updateCard(card.id, {
            frontMd: card.frontMd.trim(),
            backMd: card.backMd.trim(),
            hintMd: card.hintMd.trim() || undefined,
          });
        } else if (!card.id) {
          await createDeckCard(String(deckId), {
            frontMd: card.frontMd.trim(),
            backMd: card.backMd.trim(),
            hintMd: card.hintMd.trim() || undefined,
          });
        }
      }

      setRemovedCardIds([]);
      setSaveNotice("Deck changes saved.");
      router.push("/flashcards");
    } catch {
      setSaveError("Could not save deck changes. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!deckId || publishing || saving) return;
    setPublishing(true);
    setSaveError(null);
    setSaveNotice(null);
    try {
      await publishDeck(String(deckId));
      setStatus("PUBLISHED");
      setSaveNotice("Deck published to the community store.");
    } catch {
      setSaveError("Could not publish this deck. Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="duo-card p-8 text-center">
          <p className="text-sm font-bold text-[#64748B]">Loading deck editor...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div role="alert" className="duo-card border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center space-y-4">
          <p className="text-sm font-bold text-[#B91C1C]">{loadError}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="duo-btn-primary h-10 px-5 text-sm"
            >
              Retry
            </button>
            <Link href="/flashcards" className="duo-btn-secondary inline-flex items-center h-10 px-5 text-sm">
              Back to Decks
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Edit Custom Deck
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Update deck details, manage cards, or publish to the community store.
          </p>
        </div>
        <Link href="/flashcards" className="duo-btn-secondary inline-flex items-center h-10 px-4 text-sm">
          Back to Decks
        </Link>
      </div>

      {saveError && (
        <div role="alert" className="rounded-[16px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-3 text-sm font-bold text-[#B91C1C]">
          {saveError}
        </div>
      )}
      {saveNotice && (
        <div role="status" className="rounded-[16px] border-2 border-[#86EFAC] bg-[#F0FDF4] px-4 py-3 text-sm font-bold text-[#15803D]">
          {saveNotice}
        </div>
      )}

      <section className="duo-card p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Deck Name *
            </label>
            <input
              className={INPUT_CLASS}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter deck name"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Category *
            </label>
            <select
              className={INPUT_CLASS}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="IELTS">IELTS</option>
              <option value="TOEIC">TOEIC</option>
              <option value="VSTEP">VSTEP</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Description
            </label>
            <textarea
              className="duo-input w-full min-h-[84px] p-3 text-sm font-medium text-[#0F172A]"
              value={descriptionMd}
              onChange={(e) => setDescriptionMd(e.target.value)}
              placeholder="Describe this deck..."
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-[#F1F5F9]">
          <span className="text-xs font-bold text-[#64748B]">
            Status: <span className="text-[#0F172A]">{status === "PUBLISHED" ? "Published" : "Draft"}</span>
          </span>
          {status !== "PUBLISHED" && (
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing || saving}
              className="h-9 px-4 rounded-[12px] border-2 border-[#86EFAC] bg-[#F0FDF4] text-xs font-bold text-[#15803D] hover:bg-[#16A34A] hover:text-white disabled:opacity-60 transition-colors"
            >
              {publishing ? "Publishing..." : "Publish to Store"}
            </button>
          )}
        </div>
      </section>

      <section className="duo-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#0F172A]">
            Cards ({cards.length})
          </h2>
          <button
            type="button"
            onClick={handleAddCard}
            className="duo-btn-secondary h-9 px-4 text-xs"
          >
            Add card
          </button>
        </div>

        {cards.length === 0 ? (
          <p className="text-sm font-medium text-[#64748B] py-4 text-center">
            No cards in this deck yet. Click Add card to create one.
          </p>
        ) : (
          <div className="space-y-3">
            {cards.map((card, i) => (
              <div key={card.id || `new-${i}`} className="duo-card-sm bg-[#F8FAFC] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#334155]">Card #{i + 1}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCard(i)}
                    className="h-7 px-3 rounded-[10px] border-2 border-[#FDA4AF] bg-[#FFF1F2] text-xs font-bold text-[#B91C1C]"
                  >
                    Remove
                  </button>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <input
                    className={INPUT_CLASS}
                    placeholder="Term *"
                    value={card.frontMd}
                    onChange={(e) => handleCardChange(i, { frontMd: e.target.value })}
                  />
                  <input
                    className={INPUT_CLASS}
                    placeholder="Meaning *"
                    value={card.backMd}
                    onChange={(e) => handleCardChange(i, { backMd: e.target.value })}
                  />
                  <input
                    className={`md:col-span-2 ${INPUT_CLASS}`}
                    placeholder="Hint / example (optional)"
                    value={card.hintMd}
                    onChange={(e) => handleCardChange(i, { hintMd: e.target.value })}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || publishing}
          className="duo-btn-primary h-11 px-6 text-sm"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </div>
  );
}
