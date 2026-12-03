"use client";

import { useState } from "react";
import { updateCard } from "@/services/vocabulary";

type Props = {
  cardId: string;
  initialFront?: string;
  initialBack?: string;
  initialHint?: string;
  onSaved?: () => void;
};

export default function EditCardForm({
  cardId,
  initialFront = "",
  initialBack = "",
  initialHint = "",
  onSaved,
}: Props) {
  const [front, setFront] = useState(initialFront);
  const [back, setBack] = useState(initialBack);
  const [hint, setHint] = useState(initialHint);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  const handleSave = async () => {
    if (loading) return;

    setLoading(true);
    setMsg("");

    try {
      await updateCard(cardId, {
        frontMd: front,
        backMd: back,
        hintMd: hint,
      });

      setMsg("Card saved!");
      onSaved?.();
    } catch (e: any) {
      setMsg("Error saving card.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-[var(--foreground)]">
      <div>
        <label className="block text-sm font-bold text-[var(--foreground)]">Front</label>
        <textarea
          value={front}
          onChange={(e) => setFront(e.target.value)}
          className="mt-1 w-full rounded-xl border-[2px] border-[var(--border)] bg-white p-3 text-sm focus:border-[var(--primary)] outline-none transition-colors"
          rows={4}
        />
      </div>

      <div>
        <label className="block text-sm font-bold text-[var(--foreground)]">Back</label>
        <textarea
          value={back}
          onChange={(e) => setBack(e.target.value)}
          className="mt-1 w-full rounded-xl border-[2px] border-[var(--border)] bg-white p-3 text-sm focus:border-[var(--primary)] outline-none transition-colors"
          rows={4}
        />
      </div>

      <div>
        <label className="block text-sm font-bold text-[var(--foreground)]">Hint</label>
        <textarea
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          className="mt-1 w-full rounded-xl border-[2px] border-[var(--border)] bg-white p-3 text-sm focus:border-[var(--primary)] outline-none transition-colors"
          rows={3}
        />
      </div>

      <button
        onClick={handleSave}
        disabled={loading}
        className="w-full rounded-full bg-[var(--primary)] border-[2px] border-[var(--primary-dark)] px-4 py-2.5 text-white font-bold hover:bg-[var(--primary-hover)] active:scale-[0.98] transition-all disabled:opacity-60"
      >
        {loading ? "Saving..." : "Save card"}
      </button>

      {msg && <p className="text-center text-sm font-bold text-[var(--text-muted)]">{msg}</p>}
    </div>
  );
}
