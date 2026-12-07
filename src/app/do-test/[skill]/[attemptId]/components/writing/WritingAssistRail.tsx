"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  lookupDictionary,
  playDictionaryPronunciation,
  suggestDictionary,
} from "@/services/dictionary";
import { enrichWord } from "@/services/vocabulary";

type Tab = "dictionary" | "translate";

type Sense = {
  id: string;
  definitionEn: string;
  definitionVi?: string | null;
  labels: string[];
  vietnameseTerms?: string[];
  vietnamese?: string[];
  examples: string[];
};

type Pronunciation = {
  region: string | null;
  ipa: string | null;
  mp3Url: string | null;
};

type WordForm = {
  form: string;
  tags: string[];
};

type DictionaryEntry = {
  id: number;
  word: string;
  pos: string;
  wordNorm?: string;
  pronunciations?: Pronunciation[];
  forms?: WordForm[];
  senses?: Sense[];
  vietnameseTerms?: string[];
  vietnamese?: string[];
};

type Suggestion = {
  id: number;
  word: string;
  pos: string;
};

interface WritingAssistRailProps {
  open: boolean;
  onClose: () => void;
  initialWord?: string;
  dockedDesktop?: boolean;
}

export default function WritingAssistRail({
  open,
  onClose,
  initialWord = "",
  dockedDesktop = false,
}: WritingAssistRailProps) {
  const [tab, setTab] = useState<Tab>("dictionary");
  const [word, setWord] = useState(initialWord);
  const [searchInput, setSearchInput] = useState(initialWord);
  const [entry, setEntry] = useState<DictionaryEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  // Translate state
  const [translateDir, setTranslateDir] = useState<"en-vi" | "vi-en">("en-vi");
  const [translateInput, setTranslateInput] = useState("");
  const [translateOut, setTranslateOut] = useState<string | null>(null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [translateLoading, setTranslateLoading] = useState(false);

  // Close on Escape unless a modal dialog is open above the rail
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[aria-modal="true"]')) return;
      onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Sync initial word
  useEffect(() => {
    if (initialWord) {
      setWord(initialWord);
      setSearchInput(initialWord);
    }
  }, [initialWord]);

  // Lookup when word changes
  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!word.trim()) {
        setEntry(null);
        setSuggestions([]);
        setErr(null);
        return;
      }
      setLoading(true);
      setErr(null);
      setEntry(null);
      setSuggestions([]);
      try {
        const res = (await lookupDictionary(word.trim())) as
          | { entry: DictionaryEntry | null; suggestions: Suggestion[] }
          | DictionaryEntry;
        if (cancelled) return;
        // The endpoint may return either an entry or a {entry, suggestions} shape
        if (res && typeof res === "object" && "entry" in res) {
          setEntry((res as any).entry ?? null);
          setSuggestions((res as any).suggestions ?? []);
        } else {
          setEntry(res as DictionaryEntry);
        }
        if (
          !(
            res &&
            typeof res === "object" &&
            "entry" in res &&
            (res as any).entry
          ) &&
          !(res as DictionaryEntry)?.senses
        ) {
          // fallback: try suggest to give the user some hints
          try {
            const sug = (await suggestDictionary(word.trim())) as Suggestion[];
            if (!cancelled) setSuggestions(sug ?? []);
          } catch {
            /* ignore */
          }
        }
      } catch {
        if (!cancelled) {
          setErr("Could not look up that word. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [word]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setWord(searchInput.trim());
  };

  // Build a flat list of Vietnamese translations from the entry
  const vietnameseList = useMemo(() => {
    if (!entry) return [] as string[];
    const fromEntry = entry.vietnameseTerms ?? entry.vietnamese ?? [];
    const fromSenses = (entry.senses ?? []).flatMap((s) => [
      ...(s.vietnameseTerms ?? s.vietnamese ?? []),
      ...(s.definitionVi ? [s.definitionVi] : []),
    ]);
    return Array.from(new Set([...fromEntry, ...fromSenses].filter(Boolean)));
  }, [entry]);

  // Translate strictly through internal dictionary & vocabulary AI endpoints (no external third-party APIs).
  const handleTranslate = async () => {
    const text = translateInput.trim();
    if (!text || translateLoading) return;
    setTranslateLoading(true);
    setTranslateOut(null);
    setTranslateError(null);

    try {
      if (translateDir === "vi-en") {
        const sug = (await suggestDictionary(text).catch(() => [])) as Suggestion[];
        if (sug && sug.length > 0) {
          setTranslateOut(`${sug[0].word}${sug[0].pos ? ` (${sug[0].pos})` : ""}`);
          return;
        }
        setTranslateError("No matching English term found in dictionary.");
        return;
      }

      // EN -> VI: try dictionary lookup first
      const r = (await lookupDictionary(text).catch(() => null)) as
        | DictionaryEntry
        | { entry: DictionaryEntry | null }
        | null;
      const e: DictionaryEntry | null | undefined =
        r && typeof r === "object" && "entry" in r
          ? (r as { entry: DictionaryEntry | null }).entry
          : (r as DictionaryEntry | null);

      const viFromDict =
        e?.vietnameseTerms?.[0] ??
        e?.vietnamese?.[0] ??
        e?.senses?.[0]?.vietnameseTerms?.[0] ??
        e?.senses?.[0]?.vietnamese?.[0] ??
        e?.senses?.[0]?.definitionVi ??
        "";
      if (viFromDict) {
        setTranslateOut(viFromDict);
        return;
      }

      // Fallback to internal AI vocabulary enrichment endpoint
      try {
        const enriched = await enrichWord(text);
        if (enriched?.definitionVi?.trim()) {
          setTranslateOut(enriched.definitionVi.trim());
          return;
        }
        if (enriched?.definition?.trim()) {
          setTranslateOut(enriched.definition.trim());
          return;
        }
      } catch {
        // Fall through to honest unavailable/not-found message
      }

      setTranslateError("No translation found in internal dictionary or AI assist.");
    } catch {
      setTranslateError("Translation service unavailable. Please try again.");
    } finally {
      setTranslateLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="writing-assist-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/20 z-40 lg:hidden"
        />
      )}
      {open && (
        <motion.aside
          key="writing-assist-rail"
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className={`fixed top-[56px] right-0 bottom-0 z-50 w-full sm:w-[360px] bg-white border-l-2 border-[#E2E8F0] shadow-[-6px_0_0_rgba(226,232,240,0.45)] flex flex-col min-w-0 ${
            dockedDesktop
              ? "lg:static lg:top-auto lg:right-auto lg:bottom-auto lg:z-auto lg:h-full lg:w-[300px] xl:w-[340px] lg:shrink-0 lg:shadow-none"
              : ""
          }`}
          aria-label="Writing assist tools"
        >
            {/* Header */}
            <div className="shrink-0 h-14 border-b-2 border-[#E2E8F0] bg-[#EFF6FF] flex items-center justify-between px-4">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-[10px] bg-white border-2 border-[#93C5FD] shadow-[0_2px_0_#BFDBFE] inline-flex items-center justify-center leading-none pt-[1px] text-[#2563EB] font-bold text-xs">
                  A
                </span>
                <p className="text-sm font-bold text-[#0F172A]">
                  Writing assist
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#E2E8F0] bg-white text-[#64748B] shadow-[0_2px_0_#CBD5E1] transition-all hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[1px] active:shadow-none"
                aria-label="Close assist panel"
                title="Close"
              >
                <svg
                  className="h-3.5 w-3.5"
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

            {/* Tabs */}
            <div className="shrink-0 flex gap-2 px-4 pt-3">
              <button
                type="button"
                onClick={() => setTab("dictionary")}
                aria-pressed={tab === "dictionary"}
                className={`flex-1 min-w-0 py-2 rounded-[14px] text-sm font-bold border-2 transition-all active:translate-y-[1px] active:shadow-none ${
                  tab === "dictionary"
                    ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8]"
                }`}
              >
                Dictionary
              </button>
              <button
                type="button"
                onClick={() => setTab("translate")}
                aria-pressed={tab === "translate"}
                className={`flex-1 min-w-0 py-2 rounded-[14px] text-sm font-bold border-2 transition-all active:translate-y-[1px] active:shadow-none ${
                  tab === "translate"
                    ? "border-[#1D4ED8] bg-[#2563EB] text-white shadow-[0_3px_0_#1D4ED8]"
                    : "border-[#E2E8F0] bg-white text-[#334155] shadow-[0_3px_0_#E2E8F0] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8]"
                }`}
              >
                Translate
              </button>
            </div>

            {/* Content */}
            <div className="exam-scroll flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              {tab === "dictionary" && (
                <>
                  <form onSubmit={handleSearchSubmit} className="flex gap-2 min-w-0">
                    <input
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Type or double-click a word..."
                      aria-label="Look up an English word"
                      className="duo-input flex-1 min-w-0 w-full h-10 px-3 text-sm text-[#0F172A] placeholder:text-[#64748B]"
                    />
                    <button
                      type="submit"
                      className="duo-btn-primary h-10 px-4 lg:px-3 xl:px-4 text-sm inline-flex items-center justify-center shrink-0 whitespace-nowrap"
                    >
                      Look up
                    </button>
                  </form>

                  {loading && (
                    <div className="flex items-center gap-2 text-sm text-[#64748B]">
                      <div className="h-4 w-4 rounded-full border-2 border-[#BFDBFE] border-t-[#2563EB] animate-spin" />
                      Looking up...
                    </div>
                  )}

                  {err && !loading && (
                    <div className="text-sm text-[#DC2626] font-bold">
                      {err}
                    </div>
                  )}

                  {!loading && !err && entry && (
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <h3 className="text-2xl font-bold text-[#0F172A]">
                            {entry.word}
                          </h3>
                          {entry.pos && (
                            <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold text-[#1D4ED8]">
                              {entry.pos}
                            </span>
                          )}
                        </div>
                        {entry.pronunciations?.[0]?.ipa?.trim() && (
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="text-sm text-[#64748B]">
                              /{entry.pronunciations[0].ipa.trim().replace(/^\/+|\/+$/g, "")}/
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                playDictionaryPronunciation(
                                  entry.word,
                                  entry.pronunciations?.[0]?.mp3Url,
                                  entry.pronunciations?.[0]?.region === "UK" ? "UK" : "US"
                                )
                              }
                              className="text-xs font-bold text-[#2563EB] hover:underline"
                            >
                              Listen
                            </button>
                          </div>
                        )}
                      </div>

                      {vietnameseList.length > 0 && (
                        <div className="rounded-[16px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-3.5 shadow-[0_3px_0_#BFDBFE]">
                          <p className="text-[10px] font-bold text-[#1D4ED8] uppercase tracking-wider mb-1">
                            Vietnamese
                          </p>
                          <p className="text-sm font-bold text-[#0F172A]">
                            {vietnameseList.join(", ")}
                          </p>
                        </div>
                      )}

                      {entry.senses && entry.senses.length > 0 && (
                        <div className="space-y-3">
                          {entry.senses.map((s, i) => (
                            <div
                              key={s.id || i}
                              className="border-l-[3px] border-[#93C5FD] pl-3"
                            >
                              {s.labels && s.labels.length > 0 && (
                                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-1">
                                  {s.labels.join(", ")}
                                </p>
                              )}
                              <p className="text-sm text-[#0F172A] leading-relaxed">
                                {s.definitionEn}
                              </p>
                              {s.examples && s.examples.length > 0 && (
                                <ul className="mt-2 space-y-1">
                                  {s.examples.slice(0, 2).map((ex, j) => (
                                    <li
                                      key={j}
                                      className="text-xs text-[#64748B] italic"
                                    >
                                      &ldquo;{ex}&rdquo;
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!loading && !err && !entry && word && (
                    <div className="space-y-3">
                      <p className="text-sm text-[#64748B]">
                        No exact match. Try a suggestion:
                      </p>
                      {suggestions.length === 0 ? (
                        <p className="text-xs text-[#64748B] italic">
                          No suggestions available.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {suggestions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSearchInput(s.word);
                                setWord(s.word);
                              }}
                              className="duo-chip px-3 py-1.5 text-sm font-bold text-[#334155]"
                            >
                              {s.word}{" "}
                              <span className="text-[#64748B] text-xs font-semibold">
                                {s.pos}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!word && (
                    <div className="duo-card-sm p-4 text-sm text-[#475569]">
                      <p className="mb-2 font-bold text-[#0F172A]">Tips:</p>
                      <ul className="space-y-1.5 list-disc pl-5">
                        <li>
                          Double-click any word in your essay to look it up.
                        </li>
                        <li>Or type a word above and press Look up.</li>
                      </ul>
                    </div>
                  )}
                </>
              )}

              {tab === "translate" && (
                <>
                  {/* Explicit From -> To direction header */}
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="flex-1 min-w-0 rounded-[12px] border-2 border-[#93C5FD] bg-[#EFF6FF] px-2.5 py-1.5 text-left">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8] leading-none">
                        From:
                      </span>{" "}
                      <span className="mt-0.5 block truncate text-xs font-bold text-[#0F172A] leading-tight">
                        {translateDir === "en-vi" ? "English" : "Vietnamese"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTranslateDir((d) => (d === "en-vi" ? "vi-en" : "en-vi"));
                        setTranslateError(null);
                        if (translateOut) {
                          setTranslateInput(translateOut);
                          setTranslateOut(null);
                        }
                      }}
                      title="Swap translation direction"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#93C5FD] bg-white text-[#2563EB] font-bold shadow-[0_2px_0_#BFDBFE] transition-all hover:bg-[#EFF6FF] active:translate-y-[1px] active:shadow-none"
                      aria-label="Swap translation direction"
                    >
                      &#8646;
                    </button>
                    <div className="flex-1 min-w-0 rounded-[12px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-left">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] leading-none">
                        To:
                      </span>{" "}
                      <span className="mt-0.5 block truncate text-xs font-bold text-[#0F172A] leading-tight">
                        {translateDir === "en-vi" ? "Vietnamese" : "English"}
                      </span>
                    </div>
                  </div>

                  <textarea
                    value={translateInput}
                    onChange={(e) => setTranslateInput(e.target.value)}
                    aria-label={
                      translateDir === "en-vi"
                        ? "English text to translate to Vietnamese"
                        : "Vietnamese text to translate to English"
                    }
                    placeholder={
                      translateDir === "en-vi"
                        ? "Enter an English sentence or phrase..."
                        : "Enter a Vietnamese sentence or phrase..."
                    }
                    rows={4}
                    className="duo-input w-full p-3 text-sm text-[#0F172A] placeholder:text-[#64748B] resize-none"
                  />
                  <button
                    type="button"
                    onClick={handleTranslate}
                    disabled={translateLoading || !translateInput.trim()}
                    className="duo-btn-primary w-full py-2.5 text-sm"
                  >
                    {translateLoading
                      ? "Translating..."
                      : translateDir === "en-vi"
                      ? "Translate to Vietnamese"
                      : "Translate to English"}
                  </button>

                  {translateError && (
                    <p role="alert" className="text-sm font-bold text-[#DC2626]">
                      {translateError}
                    </p>
                  )}

                  {translateOut && (
                    <div className="rounded-[16px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-3.5 shadow-[0_3px_0_#BFDBFE]">
                      <p className="text-[10px] font-bold text-[#1D4ED8] uppercase tracking-wider mb-1">
                        {translateDir === "en-vi" ? "Vietnamese" : "English"}
                      </p>
                      <p className="text-sm font-bold text-[#0F172A] leading-relaxed">
                        {translateOut}
                      </p>
                    </div>
                  )}

                  <p className="text-[11px] text-[#64748B] italic">
                    Tip: for single words, switch to Dictionary for definitions and examples.
                  </p>
                </>
              )}
            </div>
          </motion.aside>
      )}
    </AnimatePresence>
  );
}
