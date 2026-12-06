"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { extractVocabulary, createDeck, createBulkCards, getOwnDecks } from "@/services/vocabulary";
import { useUserStore } from "@/stores/userStore";

type ExtractedWord = {
  word: string;
  definition: string;
  definitionVi: string;
  ipa: string;
  level: string;
  example: string;
};

type VocabularyExtractorProps = {
  passageText: string;
  onAddWords?: (words: ExtractedWord[]) => void;
};

const DEFAULT_DECK_TITLE = "My Vocabulary";
const DEFAULT_DECK_SLUG = "my-vocabulary";

export default function VocabularyExtractor({ passageText, onAddWords }: VocabularyExtractorProps) {
  const { user } = useUserStore();
  const [isOpen, setIsOpen] = useState(false);
  const [words, setWords] = useState<ExtractedWord[]>([]);
  const [selectedWords, setSelectedWords] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        setIsOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, saving]);

  const handleExtract = async () => {
    setIsOpen(true);
    setLoading(true);
    setError(null);
    setWords([]);
    setSelectedWords(new Set());
    setSaved(false);

    try {
      const result = await extractVocabulary(passageText, 10);
      setWords(result);
      setSelectedWords(new Set(result.map((_: unknown, idx: number) => idx)));
    } catch {
      setError("Could not extract vocabulary. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const toggleWord = (idx: number) => {
    const newSelected = new Set(selectedWords);
    if (newSelected.has(idx)) {
      newSelected.delete(idx);
    } else {
      newSelected.add(idx);
    }
    setSelectedWords(newSelected);
  };

  const selectAll = () => setSelectedWords(new Set(words.map((_, idx) => idx)));
  const deselectAll = () => setSelectedWords(new Set());

  const getOrCreateDefaultDeck = async (): Promise<string | null> => {
    if (!user?.id) return null;

    try {
      const decksRes = await getOwnDecks(user.id);
      const decks = (decksRes as any)?.data?.data ?? (decksRes as any)?.data ?? [];

      const defaultDeck = decks.find((d: any) => d.slug === DEFAULT_DECK_SLUG || d.title === DEFAULT_DECK_TITLE);

      if (defaultDeck) {
        return defaultDeck.id;
      }

      const createRes = await createDeck({
        slug: DEFAULT_DECK_SLUG,
        title: DEFAULT_DECK_TITLE,
        descriptionMd: "Vocabulary extracted from IELTS reading passages",
        category: "IELTS",
        status: "draft",
        userId: user.id,
      });

      const newDeck = (createRes as any)?.data?.data ?? (createRes as any)?.data;
      return newDeck?.id;
    } catch (err) {
      console.error("Failed to get/create deck:", err);
      return null;
    }
  };

  const wordsToFlashcards = (wordsToSave: ExtractedWord[]) => {
    return wordsToSave.map((word) => ({
      frontMd: `**${word.word}** ${word.ipa ? `\`/${word.ipa.replace(/^\/+|\/+$/g, "")}/\`` : ""}`,
      backMd: `${word.definition}\n\n${word.definitionVi ? `*${word.definitionVi}*` : ""}${word.example ? `\n\n> "${word.example}"` : ""}`,
      hintMd: word.level || undefined,
    }));
  };

  const handleSave = async () => {
    if (selectedWords.size === 0) return;

    setSaving(true);
    setError(null);

    try {
      const deckId = await getOrCreateDefaultDeck();

      if (!deckId) {
        setError("Could not create a flashcard deck. Please sign in and try again.");
        setSaving(false);
        return;
      }

      const selectedWordsList = words.filter((_, idx) => selectedWords.has(idx));
      const flashcards = wordsToFlashcards(selectedWordsList);

      await createBulkCards(deckId, flashcards);
      setSaved(true);

      if (onAddWords) {
        onAddWords(selectedWordsList);
      }

      closeTimerRef.current = window.setTimeout(() => {
        setIsOpen(false);
        setSaved(false);
      }, 2000);
    } catch (err) {
      console.error("Failed to save words:", err);
      setError("Could not save vocabulary. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const getLevelStyle = (level: string) => {
    switch (level?.toUpperCase()) {
      case "C1":
      case "C2":
        return "border-[#C4B5FD] bg-[#F5F3FF] text-[#7C3AED]";
      case "B1":
      case "B2":
        return "border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]";
      case "A1":
      case "A2":
        return "border-[#58CC02] bg-[#F0FDF4] text-[#15803D]";
      default:
        return "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]";
    }
  };

  const selectedCount = selectedWords.size;

  return (
    <>
      {/* Extract Trigger Button */}
      <button
        type="button"
        onClick={handleExtract}
        className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 text-xs font-bold text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE] transition-all hover:border-[#1CB0F6] hover:bg-[#DBEAFE] active:translate-y-[1px] active:shadow-none"
      >
        <svg
          className="h-3.5 w-3.5 shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.1}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25"
          />
        </svg>
        <span>Extract vocabulary</span>
      </button>

      {/* Floating Card */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !saving && setIsOpen(false)}
              className="fixed inset-0 z-40 bg-slate-900/15"
            />

            {/* Floating Vocabulary Card */}
            <motion.div
              role="dialog"
              aria-label="Extract vocabulary"
              initial={{ opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.97 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="fixed top-16 right-4 sm:right-6 z-50 flex max-h-[80vh] w-[min(25rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[18px] border-2 border-[#E2E8F0] bg-white shadow-[0_5px_0_#CBD5E1]"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 border-b-2 border-[#E2E8F0] px-4 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-sm font-bold text-[#0F172A]">AI Vocabulary</h3>
                  {words.length > 0 && (
                    <span className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
                      {words.length} found
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => !saving && setIsOpen(false)}
                  disabled={saving}
                  aria-label="Close vocabulary extractor"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[1px] active:shadow-none disabled:cursor-not-allowed disabled:shadow-none disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Success State */}
              {saved && (
                <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_3px_0_#86EFAC]"
                  >
                    <svg
                      className="h-6 w-6"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </motion.div>
                  <p className="text-base font-bold text-[#0F172A]">Saved to Flashcards</p>
                  <p className="mt-1 text-sm tabular-nums text-[#64748B]">
                    {selectedCount} {selectedCount === 1 ? "word" : "words"} added to {DEFAULT_DECK_TITLE}.
                  </p>
                </div>
              )}

              {/* Loading State */}
              {loading && !saved && (
                <div className="flex flex-col items-center justify-center px-5 py-12 text-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF]">
                    <div
                      aria-hidden="true"
                      className="h-6 w-6 animate-spin rounded-full border-2 border-[#BFDBFE] border-t-[#2563EB]"
                    />
                  </div>
                  <p className="text-sm font-bold text-[#0F172A]">Extracting key vocabulary...</p>
                  <p className="mt-1 text-xs text-[#64748B]">Analyzing the passage, please wait.</p>
                </div>
              )}

              {/* Error State */}
              {error && !saved && !loading && (
                <div className="flex flex-col items-center justify-center px-5 py-10 text-center space-y-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C] shadow-[0_3px_0_#FECDD3]">
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2.1}
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01" />
                    </svg>
                  </div>
                  <p className="text-sm font-bold text-[#B91C1C]">{error}</p>
                  <button
                    type="button"
                    onClick={() => void handleExtract()}
                    className="duo-btn-secondary h-8 px-4 text-xs text-[#B91C1C]"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Empty State */}
              {!loading && !saved && !error && words.length === 0 && (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm font-semibold text-[#64748B]">
                    No vocabulary items were extracted from this passage.
                  </p>
                </div>
              )}

              {/* Word List */}
              {!loading && !saved && words.length > 0 && (
                <>
                  {/* Select Controls */}
                  <div className="flex items-center justify-between border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2">
                    <span className="text-xs font-bold tabular-nums text-[#64748B]">
                      {selectedCount} selected
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={selectAll}
                        className="inline-flex h-7 items-center rounded-[8px] px-2 text-xs font-bold text-[#2563EB] transition-colors hover:bg-[#EFF6FF]"
                      >
                        Select all
                      </button>
                      <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
                      <button
                        type="button"
                        onClick={deselectAll}
                        className="inline-flex h-7 items-center rounded-[8px] px-2 text-xs font-bold text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#334155]"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {/* Scrollable Word List */}
                  <div className="exam-scroll max-h-[400px] flex-1 space-y-2 overflow-y-auto p-3">
                    {words.map((word, idx) => {
                      const isSelected = selectedWords.has(idx);
                      return (
                        <div
                          key={idx}
                          role="checkbox"
                          aria-checked={isSelected}
                          tabIndex={0}
                          onClick={() => toggleWord(idx)}
                          onKeyDown={(e) => {
                            if (e.key === " " || e.key === "Enter") {
                              e.preventDefault();
                              toggleWord(idx);
                            }
                          }}
                          className={`group flex cursor-pointer items-start gap-3 p-3 ${
                            isSelected ? "duo-choice-active" : "duo-choice"
                          }`}
                        >
                          {/* Checkbox */}
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border-2 transition-colors ${
                              isSelected
                                ? "border-[#1D4ED8] bg-[#2563EB] text-white"
                                : "border-[#CBD5E1] bg-white"
                            }`}
                          >
                            {isSelected && (
                              <svg
                                className="h-3 w-3"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2.6}
                                aria-hidden="true"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </span>

                          {/* Content */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="text-sm font-bold text-[#0F172A]">{word.word}</span>
                                {word.ipa && (
                                  <span className="font-sans text-xs text-[#64748B]">/{word.ipa.replace(/^\/+|\/+$/g, "")}/</span>
                                )}
                              </div>
                              {word.level && (
                                <span
                                  className={`shrink-0 rounded-[8px] border-2 px-1.5 py-0.5 text-[11px] font-bold ${getLevelStyle(word.level)}`}
                                >
                                  {word.level}
                                </span>
                              )}
                            </div>

                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#334155]">
                              {word.definition}
                            </p>
                            {word.definitionVi && (
                              <p className="mt-0.5 text-xs font-semibold text-[#1D4ED8]">{word.definitionVi}</p>
                            )}

                            {word.example && (
                              <p className="mt-1.5 line-clamp-2 text-xs italic text-[#64748B]">
                                &ldquo;{word.example}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Footer */}
                  <div className="border-t-2 border-[#E2E8F0] p-3.5">
                    <button
                      type="button"
                      onClick={() => void handleSave()}
                      disabled={selectedCount === 0 || saving}
                      className="duo-btn-primary inline-flex h-10 w-full items-center justify-center gap-2 px-4 text-[13.5px] tabular-nums"
                    >
                      {saving ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                          />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <svg
                            className="h-4 w-4 shrink-0"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={1.9}
                            aria-hidden="true"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                          </svg>
                          <span>
                            Save {selectedCount} {selectedCount === 1 ? "word" : "words"} to Flashcards
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
