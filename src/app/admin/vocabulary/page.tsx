"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apisAi, apisDictionary, apisVocabulary } from "@/utils/api.customize";
import { getStoredAdminUser } from "@/app/admin/_lib/adminAuth";
import Modal from "@/components/Modal";
import {
  AdminDegradedAiBanner,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingState,
  AdminPageHeader,
  AdminToast,
  extractApiError,
} from "@/components/admin/AdminStateViews";

interface DeckListItem {
  id: string;
  slug: string;
  title: string;
  category?: string | null;
  status: string;
}

interface CardItem {
  id: string;
  idx: number;
  frontMd: string;
  backMd: string;
  hintMd?: string | null;
}

interface DictWordSummary {
  id: number;
  word: string;
  wordNorm: string;
  pos: string;
  importedAt: string;
}

interface DictImportJob {
  id: string;
  fileName: string;
  status: string;
  totalRead: number;
  importedCount: number;
  skippedCount: number;
  errorMessage?: string | null;
  startedAt: string;
  completedAt?: string | null;
}

function formatCardPreviewText(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\n{2,}/g, " · ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export default function AdminVocabularyPage() {
  const [activeTab, setActiveTab] = useState<"decks" | "dictionary" | "import_jobs">("decks");
  const [aiDegraded, setAiDegraded] = useState(false);

  // Decks state
  const [decks, setDecks] = useState<DeckListItem[]>([]);
  const [selectedDeck, setSelectedDeck] = useState<DeckListItem | null>(null);
  const [cards, setCards] = useState<CardItem[]>([]);
  const [decksLoading, setDecksLoading] = useState(true);
  const [decksError, setDecksError] = useState<string | null>(null);

  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [editingDeck, setEditingDeck] = useState<DeckListItem | null>(null);
  const [deckForm, setDeckForm] = useState({ slug: "", title: "", descriptionMd: "", category: "IELTS", status: "DRAFT" });
  const [savingDeck, setSavingDeck] = useState(false);

  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CardItem | null>(null);
  const [cardForm, setCardForm] = useState({ idx: 1, frontMd: "", backMd: "", hintMd: "" });
  const [savingCard, setSavingCard] = useState(false);

  // Dictionary state
  const [dictQuery, setDictQuery] = useState("");
  const [dictWords, setDictWords] = useState<DictWordSummary[]>([]);
  const [dictTotal, setDictTotal] = useState(0);
  const [dictPage, setDictPage] = useState(1);
  const [dictLoading, setDictLoading] = useState(false);
  const [dictError, setDictError] = useState<string | null>(null);

  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [editingWordId, setEditingWordId] = useState<number | null>(null);
  const [wordForm, setWordForm] = useState({
    word: "",
    pos: "noun",
    ipa: "",
    definitionEn: "",
    vietnameseTerms: "",
    examples: "",
  });
  const [savingWord, setSavingWord] = useState(false);

  // Import jobs state
  const [importJobs, setImportJobs] = useState<DictImportJob[]>([]);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [uploadingDictFile, setUploadingDictFile] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<
    | { kind: "deck"; id: string; label: string }
    | { kind: "card"; id: string; label: string }
    | { kind: "word"; id: number; label: string }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: "success" | "error" | "info" } | null>(null);

  const showToast = (text: string, kind: "success" | "error" | "info" = "info") => {
    setToast({ text, kind });
    setTimeout(() => setToast(null), 3500);
  };

  const loadCards = useCallback(async (deckId: string) => {
    try {
      const res = await apisVocabulary.get<CardItem[]>(`/decks/deck:${deckId}/cards`);
      setCards(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      showToast(extractApiError(err, "Failed to load flashcards"), "error");
    }
  }, []);

  const loadDecks = useCallback(async () => {
    setDecksLoading(true);
    setDecksError(null);
    try {
      const [pubRes, draftRes, aiRes] = await Promise.allSettled([
        apisVocabulary.get<DeckListItem[]>("/decks/", { params: { status: "PUBLISHED", page: 1, pageSize: 100 } }),
        apisVocabulary.get<DeckListItem[]>("/decks/", { params: { status: "DRAFT", page: 1, pageSize: 100 } }),
        apisAi.get("/health"),
      ]);
      if (pubRes.status === "rejected" && draftRes.status === "rejected") throw pubRes.reason;
      const map = new Map<string, DeckListItem>();
      for (const r of [pubRes, draftRes]) {
        if (r.status === "fulfilled" && Array.isArray(r.value?.data)) {
          for (const d of r.value.data) map.set(d.id, d);
        }
      }
      const list = Array.from(map.values());
      setDecks(list);
      setAiDegraded(aiRes.status === "rejected");
      if (list.length > 0) {
        const target = selectedDeck && map.has(selectedDeck.id) ? selectedDeck : list[0];
        setSelectedDeck(target);
        await loadCards(target.id);
      } else {
        setSelectedDeck(null);
        setCards([]);
      }
    } catch (err) {
      setDecksError(extractApiError(err, "Failed to load vocabulary decks"));
    } finally {
      setDecksLoading(false);
    }
  }, [loadCards, selectedDeck]);

  const loadDictionaryWords = useCallback(async () => {
    setDictLoading(true);
    setDictError(null);
    try {
      const res = await apisDictionary.get<{
        items: DictWordSummary[];
        total: number;
        page: number;
        pageSize: number;
      }>("/dictionary/admin/words", {
        params: { q: dictQuery.trim() || undefined, page: dictPage, pageSize: 20 },
      });
      setDictWords(res.data?.items ?? []);
      setDictTotal(res.data?.total ?? 0);
    } catch (err) {
      setDictError(extractApiError(err, "Failed to load dictionary words"));
    } finally {
      setDictLoading(false);
    }
  }, [dictQuery, dictPage]);

  const loadImportJobs = useCallback(async () => {
    setJobsLoading(true);
    setJobsError(null);
    try {
      const res = await apisDictionary.get<{ items: DictImportJob[] }>("/dictionary/admin/import-jobs", {
        params: { page: 1, pageSize: 30 },
      });
      setImportJobs(res.data?.items ?? []);
    } catch (err) {
      setJobsError(extractApiError(err, "Failed to load dictionary_import_jobs"));
    } finally {
      setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDecks();
  }, []);

  useEffect(() => {
    if (activeTab === "dictionary") void loadDictionaryWords();
    else if (activeTab === "import_jobs") void loadImportJobs();
  }, [activeTab, loadDictionaryWords, loadImportJobs]);

  const handleSaveDeck = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDeck(true);
    try {
      const userId = getStoredAdminUser()?.id || "00000000-0000-0000-0000-000000000000";
      const slug =
        deckForm.slug.trim() ||
        deckForm.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (editingDeck) {
        await apisVocabulary.put(`/users/deck/${editingDeck.id}`, {
          slug,
          title: deckForm.title.trim(),
          descriptionMd: deckForm.descriptionMd.trim() || null,
          category: deckForm.category,
          status: deckForm.status,
        });
        showToast("Deck updated", "success");
      } else {
        await apisVocabulary.post("/users/deck", {
          slug,
          title: deckForm.title.trim(),
          descriptionMd: deckForm.descriptionMd.trim() || null,
          category: deckForm.category,
          status: deckForm.status,
          userId,
        });
        showToast("Deck created", "success");
      }
      setDeckModalOpen(false);
      await loadDecks();
    } catch (err) {
      showToast(extractApiError(err, "Failed to save deck"), "error");
    } finally {
      setSavingDeck(false);
    }
  };

  const handlePublishDeck = async (deckId: string) => {
    try {
      await apisVocabulary.post(`/users/deck/${deckId}/publish`);
      showToast("Deck published", "success");
      await loadDecks();
    } catch (err) {
      showToast(extractApiError(err, "Failed to publish deck"), "error");
    }
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeck) return;
    setSavingCard(true);
    try {
      if (editingCard) {
        await apisVocabulary.put(`/users/deck/card/${editingCard.id}`, {
          idx: Number(cardForm.idx) || editingCard.idx,
          frontMd: cardForm.frontMd.trim(),
          backMd: cardForm.backMd.trim(),
          hintMd: cardForm.hintMd.trim() || null,
        });
        showToast("Card updated", "success");
      } else {
        await apisVocabulary.post(`/users/deck/${selectedDeck.id}/card`, {
          idx: Number(cardForm.idx) || undefined,
          frontMd: cardForm.frontMd.trim(),
          backMd: cardForm.backMd.trim(),
          hintMd: cardForm.hintMd.trim() || null,
        });
        showToast("Card added", "success");
      }
      setCardModalOpen(false);
      await loadCards(selectedDeck.id);
    } catch (err) {
      showToast(extractApiError(err, "Failed to save card"), "error");
    } finally {
      setSavingCard(false);
    }
  };

  const handleSaveWord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWord(true);
    try {
      const payload = {
        word: wordForm.word.trim(),
        pos: wordForm.pos.trim() || "noun",
        ipa: wordForm.ipa.trim() || null,
        definitionEn: wordForm.definitionEn.trim() || null,
        vietnameseTerms: wordForm.vietnameseTerms
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        examples: wordForm.examples
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (editingWordId != null) {
        await apisDictionary.put(`/dictionary/admin/words/${editingWordId}`, payload);
        showToast("Dictionary word updated", "success");
      } else {
        await apisDictionary.post("/dictionary/admin/words", payload);
        showToast("Dictionary word created", "success");
      }
      setWordModalOpen(false);
      await loadDictionaryWords();
    } catch (err) {
      showToast(extractApiError(err, "Failed to save dictionary word"), "error");
    } finally {
      setSavingWord(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "deck") {
        await apisVocabulary.delete(`/users/deck/${pendingDelete.id}`);
        showToast("Deck deleted", "success");
        setPendingDelete(null);
        await loadDecks();
      } else if (pendingDelete.kind === "card") {
        await apisVocabulary.delete(`/users/deck/card/${pendingDelete.id}`);
        showToast("Card deleted", "success");
        setPendingDelete(null);
        if (selectedDeck) await loadCards(selectedDeck.id);
      } else {
        await apisDictionary.delete(`/dictionary/admin/words/${pendingDelete.id}`);
        showToast("Dictionary word deleted", "success");
        setPendingDelete(null);
        await loadDictionaryWords();
      }
    } catch (err) {
      showToast(extractApiError(err, "Delete failed"), "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-20">
      <AdminPageHeader
        eyebrow="Admin • Lexicon & Flashcards"
        title="Vocabulary Decks & Dictionary CMS"
        description="Manage SM2 flashcard decks, PostgreSQL dictionary entries, and dictionary_import_jobs."
        actions={
          <div className="duo-card-sm bg-[#F8FAFC] p-1 inline-flex items-center gap-1 flex-wrap">
            {(
              [
                ["decks", `Flashcard Decks (${decks.length})`],
                ["dictionary", "Dictionary Words"],
                ["import_jobs", "Import Jobs"],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveTab(t)}
                className={`h-8 px-3 rounded-[10px] text-xs border-2 cursor-pointer ${
                  activeTab === t
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#1CB0F6] font-bold"
                    : "border-transparent text-[#334155] font-semibold"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {aiDegraded && (
        <AdminDegradedAiBanner
          message="AI vocabulary enrichment (/api-ai) is currently degraded."
          detail="Deck CRUD, dictionary word management, and import jobs continue normally."
          onRetry={() => void loadDecks()}
        />
      )}

      {activeTab === "decks" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingDeck(null);
                setDeckForm({ slug: "", title: "", descriptionMd: "", category: "IELTS", status: "DRAFT" });
                setDeckModalOpen(true);
              }}
              className="duo-btn-primary h-10 px-4 text-xs cursor-pointer"
            >
              New Flashcard Deck
            </button>
          </div>

          {decksLoading ? (
            <AdminLoadingState label="Loading vocabulary decks..." />
          ) : decksError ? (
            <AdminErrorState message={decksError} onRetry={() => void loadDecks()} />
          ) : decks.length === 0 ? (
            <AdminEmptyState title="No flashcard decks" description="Create a deck to begin adding SM2 cards." />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-6 items-start">
              <div className="duo-card p-4 space-y-2 max-h-[70vh] overflow-y-auto">
                {decks.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSelectedDeck(d);
                      void loadCards(d.id);
                    }}
                    className={`w-full text-left p-3 rounded-[12px] border-2 cursor-pointer space-y-1 ${
                      selectedDeck?.id === d.id
                        ? "bg-[#EFF6FF] border-[#1CB0F6]"
                        : "bg-[#F8FAFC] border-transparent hover:border-[#CBD5E1]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-[#0F172A] truncate">{d.title}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#CBD5E1]">
                        {d.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#64748B]">{d.category || "IELTS"}</div>
                  </button>
                ))}
              </div>

              {selectedDeck && (
                <div className="duo-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-[#E2E8F0]">
                    <div>
                      <h2 className="text-base font-bold text-[#0F172A]">{selectedDeck.title}</h2>
                      <p className="text-xs font-mono text-[#64748B]">{selectedDeck.slug}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedDeck.status !== "PUBLISHED" && (
                        <button
                          type="button"
                          onClick={() => void handlePublishDeck(selectedDeck.id)}
                          className="duo-btn-success h-8 px-3 text-xs cursor-pointer"
                        >
                          Publish
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDeck(selectedDeck);
                          setDeckForm({
                            slug: selectedDeck.slug,
                            title: selectedDeck.title,
                            descriptionMd: "",
                            category: selectedDeck.category || "IELTS",
                            status: selectedDeck.status,
                          });
                          setDeckModalOpen(true);
                        }}
                        className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer"
                      >
                        Edit Deck
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCard(null);
                          setCardForm({ idx: cards.length + 1, frontMd: "", backMd: "", hintMd: "" });
                          setCardModalOpen(true);
                        }}
                        className="duo-btn-primary h-8 px-3 text-xs cursor-pointer"
                      >
                        Add Card
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ kind: "deck", id: selectedDeck.id, label: selectedDeck.title })}
                        className="h-8 px-3 text-xs font-bold rounded-[12px] bg-[#FFF1F2] text-[#B91C1C] border-2 border-[#FDA4AF] cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {cards.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-6 text-center">No cards in this deck yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {cards.map((c) => {
                        const frontLabel = formatCardPreviewText(c.frontMd);
                        const backLabel = formatCardPreviewText(c.backMd);
                        return (
                          <div key={c.id} className="p-3 rounded-[12px] bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#0F172A] truncate">
                                #{c.idx} · {frontLabel}
                              </div>
                              <div className="text-xs text-[#334155] truncate">{backLabel}</div>
                            </div>
                            <div className="flex gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCard(c);
                                  setCardForm({ idx: c.idx, frontMd: c.frontMd, backMd: c.backMd, hintMd: c.hintMd || "" });
                                  setCardModalOpen(true);
                                }}
                                className="duo-btn-secondary h-7 px-2.5 text-[11px] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDelete({ kind: "card", id: c.id, label: frontLabel })}
                                className="h-7 px-2.5 text-[11px] font-bold rounded-[10px] bg-[#FFF1F2] text-[#B91C1C] border border-[#FDA4AF] cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === "dictionary" && (
        <div className="space-y-4">
          <div className="duo-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex gap-2 flex-1">
              <input
                type="text"
                value={dictQuery}
                onChange={(e) => {
                  setDictQuery(e.target.value);
                  setDictPage(1);
                }}
                placeholder="Search dictionary word..."
                className="duo-input h-10 flex-1 max-w-md px-3.5 text-sm"
              />
              <button
                type="button"
                onClick={() => void loadDictionaryWords()}
                className="duo-btn-secondary h-10 px-4 text-xs cursor-pointer"
              >
                Search
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingWordId(null);
                setWordForm({ word: "", pos: "noun", ipa: "", definitionEn: "", vietnameseTerms: "", examples: "" });
                setWordModalOpen(true);
              }}
              className="duo-btn-primary h-10 px-4 text-xs cursor-pointer"
            >
              Add Dictionary Word
            </button>
          </div>

          {dictLoading ? (
            <AdminLoadingState label="Querying dictionary entries..." />
          ) : dictError ? (
            <AdminErrorState message={dictError} onRetry={() => void loadDictionaryWords()} />
          ) : dictWords.length === 0 ? (
            <AdminEmptyState title="No dictionary words found" description="Add a word or run a Kaikki JSONL import job." />
          ) : (
            <div className="duo-card overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">Word</th>
                    <th className="px-5 py-3">POS</th>
                    <th className="px-5 py-3">Updated</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {dictWords.map((w) => (
                    <tr key={w.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3 font-bold text-[#0F172A]">{w.word}</td>
                      <td className="px-5 py-3 font-mono text-[#1D4ED8]">{w.pos}</td>
                      <td className="px-5 py-3 text-[#64748B]">{w.importedAt?.slice(0, 10)}</td>
                      <td className="px-5 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const det = await apisDictionary.get<{
                                word: string;
                                pos: string;
                                pronunciations?: Array<{ ipa?: string }>;
                                senses?: Array<{ definitionEn?: string; vietnameseTerms?: string[]; examples?: string[] }>;
                                vietnameseTerms?: string[];
                              }>(`/dictionary/admin/words/${w.id}`);
                              const d = det.data;
                              setEditingWordId(w.id);
                              setWordForm({
                                word: d.word,
                                pos: d.pos,
                                ipa: d.pronunciations?.[0]?.ipa || "",
                                definitionEn: d.senses?.[0]?.definitionEn || "",
                                vietnameseTerms: (d.senses?.[0]?.vietnameseTerms || d.vietnameseTerms || []).join(", "),
                                examples: (d.senses?.[0]?.examples || []).join("\n"),
                              });
                              setWordModalOpen(true);
                            } catch (err) {
                              showToast(extractApiError(err, "Failed to load word"), "error");
                            }
                          }}
                          className="duo-btn-secondary h-7 px-2.5 text-[11px] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete({ kind: "word", id: w.id, label: w.word })}
                          className="h-7 px-2.5 text-[11px] font-bold rounded-[10px] bg-[#FFF1F2] text-[#B91C1C] border border-[#FDA4AF] cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="p-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B]">
                <span>Total: {dictTotal}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={dictPage <= 1}
                    onClick={() => setDictPage((p) => Math.max(1, p - 1))}
                    className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer disabled:opacity-50"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={dictPage * 20 >= dictTotal}
                    onClick={() => setDictPage((p) => p + 1)}
                    className="duo-btn-secondary h-8 px-3 text-xs cursor-pointer disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "import_jobs" && (
        <div className="space-y-4">
          <div className="duo-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">Dictionary Import Jobs (dictionary_import_jobs)</h2>
              <p className="text-xs text-[#64748B]">Upload Kaikki JSONL / .jsonl.gz corpus files to dictionary-service.</p>
            </div>
            <label className="duo-btn-primary h-10 px-4 inline-flex items-center text-xs cursor-pointer">
              <input
                type="file"
                accept=".jsonl,.gz,.json"
                className="hidden"
                disabled={uploadingDictFile}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploadingDictFile(true);
                  try {
                    const form = new FormData();
                    form.append("file", file);
                    await apisDictionary.post("/dictionary/admin/import-jobs", form, {
                      headers: { "Content-Type": "multipart/form-data" },
                    });
                    showToast("Dictionary import job started", "success");
                    await loadImportJobs();
                  } catch (err) {
                    showToast(extractApiError(err, "Dictionary import failed"), "error");
                  } finally {
                    setUploadingDictFile(false);
                    e.target.value = "";
                  }
                }}
              />
              {uploadingDictFile ? "Uploading..." : "Upload JSONL / .gz"}
            </label>
          </div>

          {jobsLoading ? (
            <AdminLoadingState label="Loading dictionary_import_jobs..." />
          ) : jobsError ? (
            <AdminErrorState message={jobsError} onRetry={() => void loadImportJobs()} />
          ) : importJobs.length === 0 ? (
            <AdminEmptyState title="No import jobs recorded" description="Upload a Kaikki JSONL file to trigger a dictionary import job." />
          ) : (
            <div className="duo-card overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b-2 border-[#E2E8F0] text-[11px] uppercase text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">File</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Read / Imported / Skipped</th>
                    <th className="px-5 py-3">Started</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {importJobs.map((j) => (
                    <tr key={j.id}>
                      <td className="px-5 py-3 font-mono font-bold text-[#0F172A]">{j.fileName}</td>
                      <td className="px-5 py-3 font-bold">{j.status}</td>
                      <td className="px-5 py-3 tabular-nums">
                        {j.totalRead} / {j.importedCount} / {j.skippedCount}
                      </td>
                      <td className="px-5 py-3 text-[#64748B]">{j.startedAt?.slice(0, 19).replace("T", " ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals for Deck, Card, Word */}
      {deckModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold">{editingDeck ? "Edit Deck" : "Create Deck"}</h2>
            <form onSubmit={handleSaveDeck} className="space-y-3">
              <input required placeholder="Deck Title" value={deckForm.title} onChange={(e) => setDeckForm({ ...deckForm, title: e.target.value })} className="duo-input h-9 w-full px-3 text-xs" />
              <input placeholder="Slug (auto if blank)" value={deckForm.slug} onChange={(e) => setDeckForm({ ...deckForm, slug: e.target.value })} className="duo-input h-9 w-full px-3 text-xs font-mono" />
              <div className="grid grid-cols-2 gap-2">
                <select value={deckForm.category} onChange={(e) => setDeckForm({ ...deckForm, category: e.target.value })} className="duo-input h-9 px-2 text-xs">
                  <option value="IELTS">IELTS</option>
                  <option value="TOEIC">TOEIC</option>
                  <option value="VSTEP">VSTEP</option>
                </select>
                <select value={deckForm.status} onChange={(e) => setDeckForm({ ...deckForm, status: e.target.value })} className="duo-input h-9 px-2 text-xs">
                  <option value="DRAFT">DRAFT</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                </select>
              </div>
              <textarea rows={2} placeholder="Description" value={deckForm.descriptionMd} onChange={(e) => setDeckForm({ ...deckForm, descriptionMd: e.target.value })} className="duo-input w-full p-2.5 text-xs" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDeckModalOpen(false)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">Cancel</button>
                <button type="submit" disabled={savingDeck} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">{savingDeck ? "Saving..." : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {cardModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-md p-6 space-y-4">
            <h2 className="text-base font-bold">{editingCard ? "Edit Card" : "Add Flashcard"}</h2>
            <form onSubmit={handleSaveCard} className="space-y-3">
              <input required placeholder="Front (Word / Term)" value={cardForm.frontMd} onChange={(e) => setCardForm({ ...cardForm, frontMd: e.target.value })} className="duo-input h-9 w-full px-3 text-xs" />
              <textarea required rows={3} placeholder="Back (Definition / Meaning)" value={cardForm.backMd} onChange={(e) => setCardForm({ ...cardForm, backMd: e.target.value })} className="duo-input w-full p-2.5 text-xs" />
              <input placeholder="Hint (Optional)" value={cardForm.hintMd} onChange={(e) => setCardForm({ ...cardForm, hintMd: e.target.value })} className="duo-input h-9 w-full px-3 text-xs" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCardModalOpen(false)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">Cancel</button>
                <button type="submit" disabled={savingCard} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">{savingCard ? "Saving..." : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {wordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="duo-card w-full max-w-lg p-6 space-y-4">
            <h2 className="text-base font-bold">{editingWordId != null ? "Edit Word" : "Add Dictionary Word"}</h2>
            <form onSubmit={handleSaveWord} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <input required placeholder="Word" value={wordForm.word} onChange={(e) => setWordForm({ ...wordForm, word: e.target.value })} className="duo-input h-9 px-3 text-xs" />
                <input required placeholder="POS (noun/verb)" value={wordForm.pos} onChange={(e) => setWordForm({ ...wordForm, pos: e.target.value })} className="duo-input h-9 px-3 text-xs" />
                <input placeholder="IPA (/.../)" value={wordForm.ipa} onChange={(e) => setWordForm({ ...wordForm, ipa: e.target.value })} className="duo-input h-9 px-3 text-xs" />
              </div>
              <textarea rows={2} placeholder="English Definition" value={wordForm.definitionEn} onChange={(e) => setWordForm({ ...wordForm, definitionEn: e.target.value })} className="duo-input w-full p-2.5 text-xs" />
              <input placeholder="Vietnamese Terms (comma separated)" value={wordForm.vietnameseTerms} onChange={(e) => setWordForm({ ...wordForm, vietnameseTerms: e.target.value })} className="duo-input h-9 w-full px-3 text-xs" />
              <textarea rows={2} placeholder="Examples (one per line)" value={wordForm.examples} onChange={(e) => setWordForm({ ...wordForm, examples: e.target.value })} className="duo-input w-full p-2.5 text-xs" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setWordModalOpen(false)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">Cancel</button>
                <button type="submit" disabled={savingWord} className="duo-btn-primary h-9 px-4 text-xs cursor-pointer">{savingWord ? "Saving..." : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Modal
        open={pendingDelete !== null}
        onClose={() => !deleting && setPendingDelete(null)}
        title="Confirm Delete"
        footer={
          <>
            <button type="button" onClick={() => setPendingDelete(null)} className="duo-btn-secondary h-9 px-4 text-xs cursor-pointer">Cancel</button>
            <button type="button" disabled={deleting} onClick={() => void handleConfirmDelete()} className="h-9 px-4 text-xs font-bold rounded-[14px] border-2 border-[#B91C1C] bg-[#DC2626] text-white cursor-pointer">
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </>
        }
      >
        <p className="text-sm text-[#334155]">Delete &ldquo;{pendingDelete?.label}&rdquo;?</p>
      </Modal>

      <AdminToast toast={toast} />
    </div>
  );
}
