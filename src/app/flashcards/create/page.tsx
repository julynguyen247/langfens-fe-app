"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CopilotDrawer from "@/components/copilot/CopilotDrawer";
import { useRouter } from "next/navigation";
import { createDeck, createDeckCard, publishDeck } from "@/services/vocabulary";
import { useUserStore } from "@/stores/userStore";

function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

type SingleCard = {
  term: string;
  meaning: string;
  example?: string;
};

const INPUT_BASE =
  "duo-input w-full h-11 px-3.5 text-sm font-medium text-[#0F172A] placeholder:font-normal placeholder:text-[#64748B]";

const TEXTAREA_BASE =
  "duo-input w-full resize-none py-3 px-4 text-sm font-medium text-[#0F172A] placeholder:font-normal placeholder:text-[#64748B]";

export default function CreateDeckPage() {
  const router = useRouter();
  const { user } = useUserStore();

  const [deckTitle, setDeckTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("draft");

  const [cards, setCards] = useState<SingleCard[]>([
    { term: "", meaning: "", example: "" },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const titleErr = deckTitle.trim().length > 0 && deckTitle.trim().length < 3;
  const titleReady = deckTitle.trim().length >= 3;
  const categoryReady = Boolean(category.trim());

  const isValidCard = (c: SingleCard) => Boolean(c.term.trim() && c.meaning.trim());

  const totalValidCards = useMemo(
    () => cards.filter(isValidCard).length,
    [cards]
  );

  const canSubmit = titleReady && categoryReady && totalValidCards >= 1 && !submitting;

  const addCard = () => {
    setCards((prev) => [...prev, { term: "", meaning: "", example: "" }]);
  };

  const removeCard = (index: number) => {
    setCards((prev) => prev.filter((_, i) => i !== index));
  };

  const updateCard = (index: number, patch: Partial<SingleCard>) => {
    setCards((prev) =>
      prev.map((c, i) => (i === index ? { ...c, ...patch } : c))
    );
  };

  const handleSubmit = async () => {
    if (!user || !canSubmit) return;
    setError("");

    try {
      setSubmitting(true);

      const deckRes = await createDeck({
        slug: slugify(deckTitle.trim()) || `deck-${Date.now()}`,
        title: deckTitle.trim(),
        descriptionMd: description.trim(),
        category: category.trim(),
        status,
        userId: user.id,
      });

      const resData = (deckRes as any)?.data ?? deckRes;
      const deckId =
        resData?.data?.id ??
        resData?.id ??
        resData?.deckId ??
        resData?.data?.deckId;

      if (!deckId) {
        throw new Error("Could not create deck. Please try again.");
      }

      const validCards = cards.filter(isValidCard);

      for (const card of validCards) {
        await createDeckCard(deckId, {
          frontMd: card.term.trim(),
          backMd: card.meaning.trim(),
          hintMd: card.example?.trim() || undefined,
        });
      }

      if (status === "published") {
        await publishDeck(deckId);
      }

      router.push("/flashcards");
    } catch (e: any) {
      const status = e?.response?.status;
      setError(
        status === 409
          ? "A deck with this name already exists. Please choose another name."
          : "Could not create deck. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 pb-24 sm:px-6 sm:pb-12 lg:px-8 space-y-6">
      <div>
        <Link
          href="/flashcards"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
        >
          ← Back to Flashcards
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Create Deck
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Add deck metadata and at least one flashcard to save your deck.
          </p>
        </div>
        <span className="inline-flex items-center h-8 px-3.5 rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] text-xs font-bold tabular-nums text-[#1D4ED8] shadow-[0_2px_0_#DBEAFE]">
          Valid cards: {totalValidCards}/{cards.length}
        </span>
        <CopilotDrawer launcherLayout="inline" />
      </div>

      {/* Deck Info */}
      <section className="duo-card p-5 sm:p-6">
        <h2 className="text-base font-extrabold text-[#0F172A] mb-4">
          Deck Details
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Deck Name *
            </label>
            <input
              className={`${INPUT_BASE} ${
                titleErr ? "!border-[#DC2626]" : ""
              }`}
              value={deckTitle}
              onChange={(e) => setDeckTitle(e.target.value)}
              placeholder="Enter deck name (at least 3 characters)..."
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Category *
            </label>
            <select
              className={INPUT_BASE}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Select category</option>
              <option value="IELTS">IELTS</option>
              <option value="Speaking">Speaking</option>
              <option value="TOEIC">TOEIC</option>
              <option value="VSTEP">VSTEP</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Status
            </label>
            <select
              className={INPUT_BASE}
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as "draft" | "published")
              }
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#334155] mb-1.5">
              Description
            </label>
            <textarea
              className={`${TEXTAREA_BASE} min-h-[88px]`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe this deck..."
            />
          </div>
        </div>
      </section>

      {/* Cards */}
      <section className="duo-card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#0F172A]">Cards</h2>
          <button
            type="button"
            onClick={addCard}
            className="duo-btn-secondary h-10 px-4 text-[13.5px]"
          >
            + Add card
          </button>
        </div>

        <div className="space-y-4">
          {cards.map((card, i) => (
            <div
              key={i}
              className="duo-card-sm bg-[#F8FAFC] p-4"
            >
              <div className="mb-3 flex justify-between items-center">
                <span className="inline-flex items-center h-7 px-3 rounded-full border-2 border-[#E2E8F0] bg-white text-xs font-bold tabular-nums text-[#334155]">
                  Card #{i + 1}
                </span>
                {cards.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeCard(i)}
                    className="h-8 px-3 rounded-[10px] border-2 border-[#FDA4AF] bg-[#FFF1F2] text-xs font-bold text-[#B91C1C] hover:bg-[#DC2626] hover:border-[#B91C1C] hover:text-white transition-colors"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <input
                  placeholder="Term *"
                  className={INPUT_BASE}
                  value={card.term}
                  onChange={(e) => updateCard(i, { term: e.target.value })}
                />
                <input
                  placeholder="Meaning *"
                  className={INPUT_BASE}
                  value={card.meaning}
                  onChange={(e) => updateCard(i, { meaning: e.target.value })}
                />
                <textarea
                  placeholder="Example (optional)"
                  rows={2}
                  className={`md:col-span-2 ${TEXTAREA_BASE}`}
                  value={card.example || ""}
                  onChange={(e) => updateCard(i, { example: e.target.value })}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <section className="duo-card p-5 sm:p-6">
        {error && (
          <div
            role="alert"
            className="mb-3 rounded-[14px] bg-[#FFF1F2] border-2 border-[#FDA4AF] px-4 py-2.5 text-sm font-bold text-[#B91C1C]"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs font-bold text-[#64748B]">
            Minimum 1 valid card required
          </span>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="duo-btn-primary h-10 px-6 text-sm"
          >
            {submitting ? "Creating..." : "Save Deck"}
          </button>
        </div>
      </section>
    </div>
  );
}
