"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { lookupDictionary } from "@/services/dictionary";
import { createNote } from "@/services/notes";

export type ToolMode = "highlight" | "notes" | "vocabulary" | null;

type DictionaryEntry = {
  id: number;
  word: string;
  pos: string;
  pronunciations?: {
    region?: string;
    ipa?: string;
    mp3Url?: string;
  }[];
  vietnameseTerms?: string[];
  senses?: {
    definitionEn: string;
    definitionVi?: string;
    vietnameseTerms?: string[];
    examples?: string[];
    labels?: string[];
  }[];
};

type ReadingToolbarProps = {
  onAddToFlashcard?: (word: string, definition: string) => void;
  onNoteSaved?: () => void;
  activeMode: ToolMode;
  onModeChange: (mode: ToolMode) => void;
  attemptId?: string;
  sectionId?: string;
};

function ToolIcon({ id }: { id: Exclude<ToolMode, null> }) {
  if (id === "highlight") {
    return (
      <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.65 4.65a1.85 1.85 0 012.62 2.62L8.75 17.79a3.5 3.5 0 01-1.49.89L4 20l1.32-3.26a3.5 3.5 0 01.89-1.49L16.65 4.65z" />
      </svg>
    );
  }
  if (id === "notes") {
    return (
      <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    );
  }
  return (
    <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
    </svg>
  );
}

// Listen at document level for both layouts, but only a selection wholly
// inside the same passage can start a note or a vocabulary lookup.
function passageSelection(event: MouseEvent): Selection | null {
  const target = event.target;
  if (!(target instanceof Element) || target.closest("textarea, input, [contenteditable]")) return null;
  const passage = target.closest("[data-reading-passage]");
  const selection = window.getSelection();
  if (!passage || !selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  return passage.contains(range.startContainer) && passage.contains(range.endContainer)
    ? selection
    : null;
}

export default function ReadingToolbar({
  onAddToFlashcard,
  onNoteSaved,
  activeMode,
  onModeChange,
  attemptId,
  sectionId,
}: ReadingToolbarProps) {
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [wordPosition, setWordPosition] = useState({ x: 0, y: 0 });
  const [entry, setEntry] = useState<DictionaryEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [notePopup, setNotePopup] = useState<{
    visible: boolean;
    selectedText: string;
    attemptId?: string;
    sectionId?: string;
    position: { x: number; y: number };
  }>({ visible: false, selectedText: "", position: { x: 0, y: 0 } });
  const [noteContent, setNoteContent] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const tools: Array<{ id: Exclude<ToolMode, null>; label: string; shortcut: string }> = [
    { id: "highlight", label: "Highlight", shortcut: "H" },
    { id: "notes", label: "Notes", shortcut: "N" },
    { id: "vocabulary", label: "Lookup", shortcut: "T" },
  ];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      switch (e.key.toLowerCase()) {
        case "h":
          onModeChange(activeMode === "highlight" ? null : "highlight");
          break;
        case "n":
          onModeChange(activeMode === "notes" ? null : "notes");
          break;
        case "t":
          onModeChange(activeMode === "vocabulary" ? null : "vocabulary");
          break;
        case "escape":
          onModeChange(null);
          setSelectedWord(null);
          closeNotePopup();
          break;
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [activeMode, onModeChange]);

  useEffect(() => {
    if (activeMode !== "vocabulary") return;

    const handleDoubleClick = (event: MouseEvent) => {
      const selection = passageSelection(event);
      const text = selection?.toString().trim();

      if (text && text.length > 1 && text.length < 50 && /^[a-zA-Z\-']+$/.test(text)) {
        const range = selection?.getRangeAt(0);
        const rect = range?.getBoundingClientRect();

        if (rect) {
          setWordPosition({
            x: rect.left + rect.width / 2,
            y: rect.bottom + 8,
          });
          setSelectedWord(text.toLowerCase());
        }
      }
    };

    document.addEventListener("dblclick", handleDoubleClick);
    return () => document.removeEventListener("dblclick", handleDoubleClick);
  }, [activeMode]);

  useEffect(() => {
    if (activeMode !== "notes") return;

    const handleMouseUp = (event: MouseEvent) => {
      const selection = passageSelection(event);
      const text = selection?.toString().trim();

      if (text && text.length > 0) {
        const range = selection?.getRangeAt(0);
        const rect = range?.getBoundingClientRect();

        if (rect) {
          setNotePopup({
            visible: true,
            selectedText: text,
            attemptId,
            sectionId,
            position: {
              x: rect.left + rect.width / 2,
              y: rect.bottom + 8,
            },
          });
          setNoteContent("");
        }
      }
    };

    document.addEventListener("mouseup", handleMouseUp);
    return () => document.removeEventListener("mouseup", handleMouseUp);
  }, [activeMode, attemptId, sectionId]);

  useEffect(() => {
    if (!selectedWord) {
      setEntry(null);
      return;
    }

    let current = true;
    const fetchDefinition = async () => {
      setLoading(true);
      setEntry(null);
      setError(null);

      try {
        const data = await lookupDictionary(selectedWord);
        if (current) setEntry(data);
      } catch (err: any) {
        if (!current) return;
        if (err?.response?.status === 404) {
          setError("Word not found");
        } else {
          setError("Error looking up word");
        }
        setEntry(null);
      } finally {
        if (current) setLoading(false);
      }
    };

    void fetchDefinition();
    return () => { current = false; };
  }, [selectedWord]);

  const handleToolClick = (toolId: Exclude<ToolMode, null>) => {
    onModeChange(activeMode === toolId ? null : toolId);
    setSelectedWord(null);
    closeNotePopup();
  };

  const closeDictionary = () => {
    setSelectedWord(null);
    setEntry(null);
    window.getSelection()?.removeAllRanges();
  };

  const closeNotePopup = () => {
    setNotePopup({ visible: false, selectedText: "", position: { x: 0, y: 0 } });
    setNoteContent("");
    window.getSelection()?.removeAllRanges();
  };

  const handleSaveNote = async () => {
    if (!notePopup.visible || !noteContent.trim()) return;

    try {
      setSavingNote(true);
      await createNote({
        attemptId: notePopup.attemptId,
        sectionId: notePopup.sectionId,
        selectedText: notePopup.selectedText,
        content: noteContent.trim(),
      });
      onNoteSaved?.();
      closeNotePopup();
    } catch (err) {
      console.error("Failed to save note:", err);
    } finally {
      setSavingNote(false);
    }
  };

  const handleAddToFlashcard = () => {
    if (entry && onAddToFlashcard) {
      const definition = entry.senses?.[0]?.definitionEn || entry.vietnameseTerms?.[0] || "";
      onAddToFlashcard(entry.word, definition);
      closeDictionary();
    }
  };

  return (
    <div className="shrink-0">
      {/* Docked left utility rail (anchored to pane datum) */}
      <div className="flex h-auto w-full flex-row items-center justify-center border-b-2 border-[#E2E8F0] bg-white px-3 py-2.5 sm:h-full sm:w-[80px] sm:flex-col sm:justify-start sm:border-b-0 sm:border-r-2 sm:border-[#E2E8F0] sm:px-1.5 sm:pt-7 sm:pb-6">
        <span className="hidden sm:block mb-2.5 text-[11px] font-bold uppercase tracking-[0.04em] text-[#64748B] text-center">
          Tools
        </span>

        <div className="flex flex-1 sm:flex-none flex-row sm:flex-col items-center justify-center gap-2 sm:gap-2.5 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0">
          {tools.map((tool) => {
            const isActive = activeMode === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={isActive}
                title={`${tool.label} (Key ${tool.shortcut})`}
                onClick={() => handleToolClick(tool.id)}
                className={`flex flex-row sm:flex-col items-center justify-center gap-1.5 sm:gap-0.5 rounded-[14px] border-2 px-3 py-1.5 sm:w-[66px] sm:px-1 sm:py-2 transition-all whitespace-nowrap active:translate-y-[2px] ${
                  isActive
                    ? "border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:shadow-[0_1px_0_#38BDF8]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] hover:shadow-[0_3px_0_#BAE6FD] active:shadow-[0_1px_0_#BAE6FD]"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center sm:mb-1 ${
                    isActive ? "text-[#2563EB]" : "text-[#475569]"
                  }`}
                >
                  <ToolIcon id={tool.id} />
                </span>
                <span className="text-xs sm:text-[11px] font-bold leading-tight">
                  {tool.label}
                </span>
                <span
                  className={`hidden sm:block text-[10.5px] font-semibold leading-tight ${
                    isActive ? "text-[#1D4ED8]/80" : "text-[#64748B]"
                  }`}
                >
                  Key ({tool.shortcut})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Note Popup */}
      <AnimatePresence>
        {notePopup.visible && activeMode === "notes" && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="fixed z-[9999] w-[min(20rem,calc(100vw-1.5rem))] rounded-[18px] border-2 border-[#E2E8F0] bg-white shadow-[0_5px_0_#CBD5E1]"
            style={{
              left: Math.max(12, Math.min(notePopup.position.x - 160, window.innerWidth - Math.min(320, window.innerWidth - 24) - 12)),
              top: Math.min(notePopup.position.y, window.innerHeight - 280),
            }}
          >
            <div className="flex items-center justify-between border-b-2 border-[#E2E8F0] px-3.5 py-2.5">
              <span className="text-sm font-bold text-[#0F172A]">Add note</span>
              <button
                type="button"
                onClick={closeNotePopup}
                aria-label="Close note popup"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[1px] active:shadow-none"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.1} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {notePopup.selectedText && (
              <div className="border-b-2 border-[#E2E8F0] bg-[#EFF6FF] px-3.5 py-2">
                <p className="line-clamp-2 text-xs italic text-[#1D4ED8]">
                  &ldquo;{notePopup.selectedText}&rdquo;
                </p>
              </div>
            )}

            <div className="p-3.5">
              <textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write your study note..."
                className="duo-input h-24 w-full resize-none px-3 py-2.5 text-sm font-normal text-[#0F172A] placeholder:text-[#64748B]"
                autoFocus
              />
            </div>

            <div className="flex gap-2 border-t-2 border-[#E2E8F0] p-3">
              <button
                type="button"
                onClick={closeNotePopup}
                className="duo-btn-secondary inline-flex h-9 flex-1 items-center justify-center px-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveNote()}
                disabled={!noteContent.trim() || savingNote}
                className="duo-btn-primary inline-flex h-9 flex-1 items-center justify-center px-3 text-xs"
              >
                {savingNote ? "Saving..." : "Save note"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dictionary Popup */}
      <AnimatePresence>
        {selectedWord && activeMode === "vocabulary" && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="fixed z-[9999] w-[min(20rem,calc(100vw-1.5rem))] rounded-[18px] border-2 border-[#E2E8F0] bg-white shadow-[0_5px_0_#CBD5E1]"
            style={{
              left: Math.max(12, Math.min(wordPosition.x - 160, window.innerWidth - Math.min(320, window.innerWidth - 24) - 12)),
              top: Math.min(wordPosition.y, window.innerHeight - 300),
            }}
          >
            <div className="flex items-center justify-between border-b-2 border-[#E2E8F0] px-3.5 py-2.5">
              <span className="text-sm font-bold text-[#0F172A]">{selectedWord}</span>
              <button
                type="button"
                onClick={closeDictionary}
                aria-label="Close dictionary"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_2px_0_#E2E8F0] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[1px] active:shadow-none"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.1} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="exam-scroll max-h-64 overflow-y-auto p-3.5">
              {loading && (
                <div className="flex items-center justify-center py-6">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#DBEAFE] border-t-[#2563EB]" />
                </div>
              )}

              {error && (
                <div className="py-6 text-center text-sm text-[#64748B]">{error}</div>
              )}

              {entry && !loading && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold text-[#0F172A]">{entry.word}</span>
                    {entry.pos && (
                      <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-bold text-[#1D4ED8]">
                        {entry.pos}
                      </span>
                    )}
                  </div>

                  {entry.pronunciations?.[0]?.ipa && (
                    <div className="text-xs text-[#64748B]">
                      /{entry.pronunciations[0].ipa.replace(/^\/+|\/+$/g, "")}/
                    </div>
                  )}

                  {entry.vietnameseTerms && entry.vietnameseTerms.length > 0 && (
                    <div className="rounded-[12px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-3 py-1.5 shadow-[0_2px_0_#BFDBFE]">
                      <span className="text-sm font-bold text-[#1D4ED8]">
                        {entry.vietnameseTerms.slice(0, 3).join(", ")}
                      </span>
                    </div>
                  )}

                  {entry.senses && entry.senses.length > 0 && (
                    <div className="space-y-2.5 pt-1">
                      {entry.senses.slice(0, 3).map((sense, idx) => (
                        <div key={idx} className="text-sm">
                          <div className="text-[#0F172A]">
                            <span className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#93C5FD] bg-[#EFF6FF] pt-[1px] text-xs font-bold leading-none tabular-nums text-[#1D4ED8]">
                              {idx + 1}
                            </span>
                            {sense.definitionEn}
                          </div>
                          {(sense.definitionVi || (sense.vietnameseTerms && sense.vietnameseTerms.length > 0)) && (
                            <div className="mt-1 pl-7 text-xs font-semibold text-[#1D4ED8]">
                              &rarr; {sense.definitionVi || sense.vietnameseTerms?.join(", ")}
                            </div>
                          )}
                          {sense.examples && sense.examples[0] && (
                            <div className="mt-1 ml-7 border-l-2 border-[#93C5FD] pl-2.5 text-xs italic text-[#64748B]">
                              &ldquo;{sense.examples[0]}&rdquo;
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {entry && !loading && onAddToFlashcard && (
              <div className="border-t-2 border-[#E2E8F0] p-3">
                <button
                  type="button"
                  onClick={handleAddToFlashcard}
                  className="duo-btn-primary inline-flex h-9 w-full items-center justify-center px-3 text-xs"
                >
                  Add to Flashcards
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
