"use client";

import { useState } from "react";
import { createDeckCard } from "@/services/vocabulary";

export default function AddCardForm({
  deckId,
  onSaved,
}: {
  deckId: string;
  onSaved?: () => void;
}) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [hint, setHint] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  const handleCreate = async () => {
    if (loading) return;
    setLoading(true);
    setMsg("");

    try {
      await createDeckCard(deckId, {
        frontMd: front,
        backMd: back,
        hintMd: hint,
      });

      setMsg("Card added!");
      setFront("");
      setBack("");
      setHint("");
      onSaved?.();
    } catch {
      setMsg("Error adding card.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 p-5 rounded-[2rem] border-[3px] border-[var(--border)] bg-white">
      <div>
        <label className="block text-sm font-bold text-[var(--foreground)]">
          Front
        </label>
        <textarea
          value={front}
          onChange={(e) => setFront(e.target.value)}
          className="mt-1 w-full rounded-xl border-[2px] border-[var(--border)] bg-white p-3 text-sm outline-none focus:border-[var(--primary)] transition-colors"
          rows={3}
        />
      </div>

      <div>
        <label className="block text-sm font-bold text-[var(--foreground)]">
          Back
        </label>
        <textarea
          value={back}
          onChange={(e) => setBack(e.target.value)}
          className="mt-1 w-full rounded-xl border-[2px] border-[var(--border)] bg-white p-3 text-sm outline-none focus:border-[var(--primary)] transition-colors"
          rows={3}
        />
      </div>

      <div>
        <label className="block text-sm font-bold text-[var(--foreground)]">
          Hint
        </label>
        <textarea
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          className="mt-1 w-full rounded-xl border-[2px] border-[var(--border)] bg-white p-3 text-sm outline-none focus:border-[var(--primary)] transition-colors"
          rows={2}
        />
      </div>

      <button
        onClick={handleCreate}
        disabled={loading}
        className="w-full rounded-full bg-[var(--primary)] border-[2px] border-[var(--primary-dark)] px-4 py-2.5 text-white font-bold hover:bg-[var(--primary-hover)] active:scale-[0.98] transition-all disabled:opacity-60"
      >
        {loading ? "Adding..." : "Add card"}
      </button>

      {msg && <p className="text-center text-sm font-bold text-[var(--text-muted)]">{msg}</p>}
    </div>
  );
}
