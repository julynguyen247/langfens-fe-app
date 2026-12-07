"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { suggestDictionary, lookupDictionary, playDictionaryPronunciation } from "@/services/dictionary";
import { saveWordToFlashcardDeck } from "@/services/vocabulary";
import { useUserStore } from "@/stores/userStore";

import { type Suggestion, type DictionaryEntry } from "./types";
import { readJSON, LS_HISTORY, LS_SAVED, saveJSON } from "./storage";

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function VolumeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

function BookmarkIcon({ filled, className }: { filled?: boolean; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

const POPULAR_IELTS_WORDS = [
  "Ubiquitous",
  "Mitigate",
  "Exacerbate",
  "Resilient",
  "Sustainable",
  "Consensus",
  "Phenomenon",
  "Significant",
] as const;

export default function DictionaryPage() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isFocused, setIsFocused] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(-1);

  const [result, setResult] = useState<DictionaryEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<"not_found" | "network" | null>(null);
  const [didYouMean, setDidYouMean] = useState<Suggestion[]>([]);

  const { user } = useUserStore();
  const [history, setHistory] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [savingFlashcard, setSavingFlashcard] = useState(false);
  const [savedFlashcardWords, setSavedFlashcardWords] = useState<Record<string, true>>({});
  const [flashcardNotice, setFlashcardNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [lastSearchedTerm, setLastSearchedTerm] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  // Init localStorage
  useEffect(() => {
    setHistory(
      readJSON<unknown[]>(LS_HISTORY, []).filter(
        (x): x is string => typeof x === "string" && x.trim().length > 0
      )
    );
    setSaved(
      readJSON<unknown[]>(LS_SAVED, []).filter(
        (x): x is string => typeof x === "string" && x.trim().length > 0
      )
    );
  }, []);

  // Keyboard: '/' focus
  useEffect(() => {
    const isEditableElement = (el: EventTarget | null): boolean => {
      if (!el || !(el instanceof Element)) return false;
      const tag = el.tagName.toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return true;
      }
      return Boolean(
        (el as HTMLElement).isContentEditable || el.closest('[contenteditable="true"]')
      );
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.activeElement === inputRef.current) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Fetch suggestions with debounce (300ms per spec)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const safeQuery = (query ?? "").trim();
    if (safeQuery.length < 2) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      try {
        const data = await suggestDictionary(safeQuery);
        setSuggestions(Array.isArray(data) ? data.slice(0, 5) : []);
        setSelectedIdx(-1);
      } catch {
        setSuggestions([]);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const fetchDidYouMean = async (term: string) => {
    const cleaned = term.trim();
    if (cleaned.length < 2) {
      setDidYouMean([]);
      return;
    }
    const prefix = cleaned.slice(0, Math.min(3, cleaned.length));
    try {
      const data = await suggestDictionary(prefix);
      if (Array.isArray(data)) {
        const lowerTerm = cleaned.toLowerCase();
        const seen = new Set<string>();
        const deduped: Suggestion[] = [];
        for (const item of data) {
          if (!item || typeof item.word !== "string") continue;
          const normalized = item.word.trim().toLowerCase();
          if (!normalized || normalized === lowerTerm || seen.has(normalized)) {
            continue;
          }
          seen.add(normalized);
          deduped.push(item);
          if (deduped.length >= 5) break;
        }
        setDidYouMean(deduped);
      } else {
        setDidYouMean([]);
      }
    } catch {
      setDidYouMean([]);
    }
  };

  const handleClearSearch = () => {
    setQuery("");
    setResult(null);
    setError(null);
    setErrorKind(null);
    setDidYouMean([]);
    setSuggestions([]);
    setSelectedIdx(-1);
    setFlashcardNotice(null);
    setAudioNotice(null);
    inputRef.current?.focus();
  };

  // Search word
  const doSearch = async (term: string) => {
    const t = (term ?? "").trim();
    if (!t) return;

    setError(null);
    setErrorKind(null);
    setDidYouMean([]);
    setFlashcardNotice(null);
    setAudioNotice(null);
    setLastSearchedTerm(t);
    setLoading(true);
    setIsFocused(false);
    setSuggestions([]);

    try {
      const data = await lookupDictionary(t);
      if (!data || typeof data.word !== "string" || !data.word.trim()) {
        setError("Word not found in our dictionary.");
        setErrorKind("not_found");
        setResult(null);
        await fetchDidYouMean(t);
        return;
      }
      setResult(data);
      if (typeof data?.word === "string" && data.word.trim()) {
        setQuery(data.word);
      }

      setHistory((prev) => {
        const next = [data.word, ...prev.filter((x) => x !== data.word)].slice(0, 15);
        saveJSON(LS_HISTORY, next);
        return next;
      });
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        setError("Word not found in our dictionary.");
        setErrorKind("not_found");
        setResult(null);
        await fetchDidYouMean(t);
      } else {
        setError("Failed to look up word. Please try again.");
        setErrorKind("network");
        setResult(null);
        setDidYouMean([]);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isFocused || suggestions.length === 0) {
      if (e.key === "Enter") doSearch(query);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((prev) => Math.min(prev + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((prev) => Math.max(prev - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (selectedIdx >= 0) {
        doSearch(suggestions[selectedIdx].word);
      } else {
        doSearch(query);
      }
    } else if (e.key === "Escape") {
      setIsFocused(false);
    }
  };

  const toggleSave = () => {
    const w = result?.word;
    if (!w) return;
    setSaved((prev) => {
      const exists = prev.includes(w);
      const next = exists ? prev.filter((x) => x !== w) : [w, ...prev];
      saveJSON(LS_SAVED, next);
      return next;
    });
  };

  const isSaved = useMemo(() => {
    return result?.word ? saved.includes(result.word) : false;
  }, [result, saved]);

  const isSavedToFlashcard = useMemo(() => {
    const key = result?.word?.trim().toLowerCase();
    return key ? Boolean(savedFlashcardWords[key]) : false;
  }, [result, savedFlashcardWords]);

  const handlePlayAudio = (word: string, mp3Url: string | null | undefined, region: "UK" | "US") => {
    setAudioNotice(null);
    const outcome = playDictionaryPronunciation(word, mp3Url, region, (msg) => {
      setAudioNotice(msg);
    });
    if (outcome && !outcome.available && outcome.message) {
      setAudioNotice(outcome.message);
    }
  };

  const handleSaveToFlashcard = async () => {
    if (!result?.word || savingFlashcard || isSavedToFlashcard) return;
    if (!user?.id) {
      setFlashcardNotice({ kind: "error", text: "Please sign in to save flashcards." });
      return;
    }
    setSavingFlashcard(true);
    setFlashcardNotice(null);
    try {
      const firstSense = result.senses?.[0];
      const viTerms = Array.from(
        new Set([
          ...(result.vietnameseTerms ?? []),
          ...(firstSense?.vietnameseTerms ?? []),
          ...(firstSense?.definitionVi ? [firstSense.definitionVi] : []),
        ])
      );
      const saveResult = await saveWordToFlashcardDeck(user.id, {
        word: result.word,
        pos: result.pos,
        ipa: ukPronunciation?.ipa || usPronunciation?.ipa,
        definitionEn: firstSense?.definitionEn,
        vietnameseTerms: viTerms,
        example: firstSense?.examples?.[0],
      });
      const wordKey = result.word.trim().toLowerCase();
      setSavedFlashcardWords((prev) => ({ ...prev, [wordKey]: true }));
      setFlashcardNotice({
        kind: "success",
        text: saveResult?.alreadyExists
          ? `"${result.word}" is already in My Vocabulary.`
          : `Saved "${result.word}" to My Vocabulary.`,
      });
    } catch {
      setFlashcardNotice({ kind: "error", text: "Could not save flashcard. Please try again." });
    } finally {
      setSavingFlashcard(false);
    }
  };

  const ukPronunciation = result?.pronunciations?.find((p) => p.region === "UK");
  const usPronunciation = result?.pronunciations?.find((p) => p.region === "US");
  const extraPronunciation =
    !ukPronunciation && !usPronunciation ? result?.pronunciations?.[0] : undefined;
  const suggestionsOpen = isFocused && suggestions.length > 0;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-24 sm:px-6 sm:pb-8 lg:px-8">
      {/* Page Header */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
          Word Explorer
        </h1>
        <p className="mt-1 text-sm font-medium text-[#64748B]">
          Academic vocabulary power for IELTS Band 7.0+
        </p>
      </div>

      {/* Inline Search Bar */}
      <div className="relative z-20 mb-6">
        <div className="flex items-center gap-2 rounded-[16px] border-2 border-[#CBD5E1] bg-white p-1.5 shadow-[0_4px_0_#E2E8F0] focus-within:border-[#1CB0F6] focus-within:shadow-[0_4px_0_#BAE6FD] transition-all">
          <SearchIcon className="w-[18px] h-[18px] ml-2.5 shrink-0 text-[#64748B]" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={suggestionsOpen}
            aria-controls={suggestionsOpen ? "dictionary-suggestions-listbox" : undefined}
            aria-activedescendant={
              suggestionsOpen && selectedIdx >= 0 && selectedIdx < suggestions.length
                ? `dictionary-suggestion-${selectedIdx}`
                : undefined
            }
            className="flex-1 min-w-0 bg-transparent py-1.5 text-base font-semibold text-[#0F172A] placeholder:font-normal placeholder:text-[#64748B] outline-none"
            placeholder="Type a word (e.g., 'mitigate')..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsFocused(true);
            }}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setTimeout(() => setIsFocused(false), 200)}
            onKeyDown={handleKeyDown}
            aria-label="Search dictionary word"
          />
          {Boolean(query || result || error) && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search"
              title="Clear search"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CB0F6]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => doSearch(query)}
            disabled={loading || !(query ?? "").trim()}
            className="duo-btn-primary h-10 px-5 text-sm shrink-0 inline-flex items-center justify-center"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              "Search"
            )}
          </button>
        </div>

        {/* Suggestions Dropdown */}
        {suggestionsOpen && (
          <div
            id="dictionary-suggestions-listbox"
            role="listbox"
            className="duo-card-sm absolute top-full mt-2.5 left-0 w-full overflow-hidden py-1.5 z-20 shadow-[0_6px_0_#E2E8F0]"
          >
            {suggestions.map((s, i) => (
              <button
                key={s.id}
                id={`dictionary-suggestion-${i}`}
                type="button"
                role="option"
                aria-selected={i === selectedIdx}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void doSearch(s.word)}
                className={`w-full text-left px-4 py-2.5 flex items-center justify-between transition-colors ${
                  i === selectedIdx ? "bg-[#EFF6FF]" : "hover:bg-[#F8FAFC]"
                }`}
              >
                <span className="text-sm font-bold text-[#0F172A]">
                  {s.word}
                </span>
                <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-bold text-[#475569]">
                  {s.pos}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="space-y-6">
        {/* Loading State */}
        {loading && (
          <div className="duo-card p-10 text-center">
            <div className="w-10 h-10 border-2 border-[#E2E8F0] border-t-[#1CB0F6] rounded-full animate-spin mx-auto mb-4" />
            <p className="text-sm font-bold text-[#64748B]">Looking up the word...</p>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div
            role={errorKind === "network" ? "alert" : "status"}
            aria-live={errorKind === "network" ? "assertive" : "polite"}
            className="rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center shadow-[0_4px_0_#FECDD3]"
          >
            <h2 className="text-base font-extrabold text-[#B91C1C] mb-1.5">
              {errorKind === "network" ? "Lookup Failed" : "Word Not Found"}
            </h2>
            <p className="text-sm font-medium text-[#7F1D1D] mb-5">{error}</p>
            {errorKind === "not_found" && didYouMean.length > 0 && (
              <div className="mb-5">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#991B1B] mb-2.5">
                  Did you mean:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {didYouMean.map((item) => (
                    <button
                      key={item.id ?? item.word}
                      type="button"
                      onClick={() => {
                        setQuery(item.word);
                        void doSearch(item.word);
                      }}
                      className="duo-chip bg-white px-3.5 py-1.5 text-xs font-bold text-[#1E293B] hover:border-[#1CB0F6] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-all cursor-pointer"
                    >
                      {item.word}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              {errorKind === "network" && lastSearchedTerm && (
                <button
                  type="button"
                  onClick={() => void doSearch(lastSearchedTerm)}
                  className="duo-btn-primary h-10 px-5 text-[13.5px]"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={handleClearSearch}
                className="duo-btn-secondary h-10 px-5 text-[13.5px] text-[#1D4ED8]"
              >
                Try another word
              </button>
            </div>
          </div>
        )}

        {/* Empty State: Popular IELTS Academic Words */}
        {!result && !loading && (!error || errorKind === "not_found") && (
          <div className="duo-card p-6 sm:p-8">
            <div className="inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-1 mb-3 shadow-[0_2px_0_#DBEAFE]">
              <span className="text-xs font-extrabold text-[#1D4ED8]">IELTS Academic</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] mb-1.5">
              Popular IELTS Academic Words
            </h2>
            <p className="text-sm font-medium text-[#64748B] mb-5">
              Select a high-frequency Band 7.0+ word to view definitions, pronunciation, and examples.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {POPULAR_IELTS_WORDS.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => {
                    setQuery(word);
                    void doSearch(word);
                  }}
                  className="duo-chip px-4 py-2 text-sm font-bold text-[#1E293B] hover:border-[#1CB0F6] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] transition-all cursor-pointer"
                >
                  {word}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Result Card */}
        {result && !loading && (
          <div className="duo-card p-6 sm:p-8">
            {/* Word Header */}
            <div className="border-b-2 border-[#F1F5F9] pb-6 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-baseline gap-3 mb-3">
                  <h2 className="text-3xl font-extrabold text-[#0F172A]">
                    {result.id != null ? (
                      <Link
                        href={`/dictionary/${result.id}`}
                        className="hover:text-[#1D4ED8] transition-colors"
                      >
                        {result.word}
                      </Link>
                    ) : (
                      result.word
                    )}
                  </h2>
                  {(result.pos || (result as unknown as { partOfSpeech?: string }).partOfSpeech) && (
                    <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] px-3 py-0.5 text-xs font-bold">
                      {result.pos || (result as unknown as { partOfSpeech?: string }).partOfSpeech}
                    </span>
                  )}
                  {result.id != null && (
                    <Link
                      href={`/dictionary/${result.id}`}
                      className="text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
                    >
                      Full entry &rarr;
                    </Link>
                  )}
                </div>
                {/* Phonetics List with Audio */}
                <div className="flex flex-wrap gap-2.5">
                  {ukPronunciation && (
                    <button
                      type="button"
                      title={
                        ukPronunciation.mp3Url
                          ? "Play UK pronunciation"
                          : "Play UK pronunciation (uses browser speech voice)"
                      }
                      onClick={() =>
                        handlePlayAudio(
                          result.word,
                          ukPronunciation.mp3Url,
                          "UK"
                        )
                      }
                      className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_2px_0_#E2E8F0] hover:border-[#1CB0F6] hover:bg-[#EFF6FF] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_1px_0_#BAE6FD] transition-all group"
                    >
                      <span className="text-[11px] font-extrabold text-[#1D4ED8]">UK</span>
                      <span className="font-sans tracking-wide text-sm font-semibold text-[#475569] group-hover:text-[#1D4ED8]">
                        {ukPronunciation.ipa}
                      </span>
                      <VolumeIcon className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#1D4ED8]" />
                    </button>
                  )}
                  {usPronunciation && (
                    <button
                      type="button"
                      title={
                        usPronunciation.mp3Url
                          ? "Play US pronunciation"
                          : "Play US pronunciation (uses browser speech voice)"
                      }
                      onClick={() =>
                        handlePlayAudio(
                          result.word,
                          usPronunciation.mp3Url,
                          "US"
                        )
                      }
                      className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_2px_0_#E2E8F0] hover:border-[#1CB0F6] hover:bg-[#EFF6FF] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_1px_0_#BAE6FD] transition-all group"
                    >
                      <span className="text-[11px] font-extrabold text-[#1D4ED8]">US</span>
                      <span className="font-sans tracking-wide text-sm font-semibold text-[#475569] group-hover:text-[#1D4ED8]">
                        {usPronunciation.ipa}
                      </span>
                      <VolumeIcon className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#1D4ED8]" />
                    </button>
                  )}
                  {extraPronunciation && (
                    <button
                      type="button"
                      title={
                        extraPronunciation.mp3Url
                          ? "Play pronunciation"
                          : "Play pronunciation (uses browser speech voice)"
                      }
                      onClick={() =>
                        handlePlayAudio(
                          result.word,
                          extraPronunciation.mp3Url,
                          "US"
                        )
                      }
                      className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_2px_0_#E2E8F0] hover:border-[#1CB0F6] hover:bg-[#EFF6FF] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_1px_0_#BAE6FD] transition-all group"
                    >
                      <span className="font-sans tracking-wide text-sm font-semibold text-[#475569] group-hover:text-[#1D4ED8]">
                        {extraPronunciation.ipa || "Listen"}
                      </span>
                      <VolumeIcon className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#1D4ED8]" />
                    </button>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
                <button
                  type="button"
                  title="Add to your 'My Vocabulary' spaced-repetition deck"
                  onClick={() => void handleSaveToFlashcard()}
                  disabled={savingFlashcard || isSavedToFlashcard}
                  className={
                    isSavedToFlashcard
                      ? "inline-flex items-center gap-2 h-10 px-4 rounded-[14px] text-[13.5px] font-bold border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_3px_0_#86EFAC] cursor-default"
                      : "duo-btn-primary inline-flex items-center gap-2 h-10 px-4 text-[13.5px]"
                  }
                >
                  {savingFlashcard
                    ? "Saving..."
                    : isSavedToFlashcard
                      ? "Saved ✓"
                      : "Save to Flashcard"}
                </button>
                <button
                  type="button"
                  title="Pin to Saved Words on this device"
                  onClick={toggleSave}
                  className={
                    isSaved
                      ? "inline-flex items-center gap-2 h-10 px-4 rounded-[14px] text-[13.5px] font-bold border-2 border-[#1CB0F6] bg-[#EFF6FF] text-[#1D4ED8] shadow-[0_3px_0_#38BDF8] active:translate-y-[2px] active:shadow-[0_1px_0_#38BDF8] transition-all"
                      : "duo-btn-secondary inline-flex items-center gap-2 h-10 px-4 text-[13.5px]"
                  }
                >
                  <BookmarkIcon filled={isSaved} className="w-4 h-4" />
                  {isSaved ? "Saved" : "Bookmark"}
                </button>
              </div>
            </div>

            {audioNotice && (
              <div
                role="status"
                className="mb-5 flex items-center justify-between gap-3 rounded-[14px] border-2 border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs font-bold text-[#92400E]"
              >
                <span>{audioNotice}</span>
                <button
                  type="button"
                  onClick={() => setAudioNotice(null)}
                  className="underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {flashcardNotice && (
              <div
                role={flashcardNotice.kind === "error" ? "alert" : "status"}
                className={`mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 px-4 py-2.5 text-xs font-bold ${
                  flashcardNotice.kind === "error"
                    ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
                    : "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]"
                }`}
              >
                <span>{flashcardNotice.text}</span>
                {flashcardNotice.kind === "success" && (
                  <Link
                    href="/flashcards"
                    className="shrink-0 font-extrabold text-[#15803D] underline hover:text-[#166534]"
                  >
                    Study in Flashcards &rarr;
                  </Link>
                )}
              </div>
            )}

            {/* Definitions (Senses) */}
            <div className="space-y-6">
              {result.senses && result.senses.length > 0 ? (
                result.senses.map((sense, idx) => (
                  <div key={sense.id || idx} className="flex gap-3.5">
                    <span className="shrink-0 inline-flex items-center justify-center leading-none pt-[1px] w-6 h-6 mt-0.5 rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] text-white text-xs font-extrabold tabular-nums shadow-[0_2px_0_#1D4ED8]">
                      {idx + 1}
                    </span>

                    <div className="flex-1 min-w-0">
                      <p className="text-base font-bold leading-6 text-[#0F172A]">
                        {sense.definitionEn || (sense as unknown as { definition?: string }).definition}
                      </p>

                      {(sense.vietnameseTerms ?? (sense as { vietnamese?: string[] }).vietnamese ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {(sense.vietnameseTerms ?? (sense as { vietnamese?: string[] }).vietnamese ?? []).map((term, termIdx) => (
                            <span
                              key={termIdx}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#93C5FD]"
                            >
                              {term}
                            </span>
                          ))}
                        </div>
                      )}

                      {sense.labels && sense.labels.length > 0 && (
                        <div className="mt-1.5 text-xs font-semibold text-[#64748B]">
                          {sense.labels.join(", ")}
                        </div>
                      )}

                      {sense.examples && sense.examples.length > 0 && (
                        <div className="pl-4 border-l-4 border-[#1CB0F6] bg-[#F8FAFC] py-2.5 pr-4 rounded-r-[14px] mt-3">
                          <ul className="space-y-1.5">
                            {sense.examples.slice(0, 2).map((ex, k) => (
                              <li key={k} className="italic text-[#334155] text-sm leading-relaxed">
                                &ldquo;{ex}&rdquo;
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-[#64748B]">No definitions available.</p>
              )}
            </div>

            {/* Footer: Forms */}
            {result.forms && result.forms.length > 0 && (
              <div className="mt-8 pt-6 border-t-2 border-[#F1F5F9]">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-3">
                  Related Forms
                </h3>
                <div className="flex flex-wrap gap-2">
                  {result.forms.map((f, i) => (
                    <span
                      key={i}
                      className="text-xs font-bold text-[#334155] bg-[#F8FAFC] px-3 py-1 rounded-full border-2 border-[#E2E8F0] whitespace-nowrap"
                    >
                      {f.form}
                      {Array.isArray(f.tags) && f.tags.length > 0 && (
                        <>
                          {" "}
                          <span className="font-medium text-[#64748B]">
                            ({f.tags.join(", ")})
                          </span>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* History & Saved Words */}
        {(history.length > 0 || saved.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {history.length > 0 && (
              <div className="duo-card p-5 sm:p-6">
                <h2 className="text-base font-extrabold text-[#0F172A] mb-3">
                  Recent Searches
                </h2>
                <div className="flex flex-wrap gap-2">
                  {history.slice(0, 8).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => {
                        setQuery(h);
                        doSearch(h);
                      }}
                      className="duo-chip text-xs font-bold text-[#334155] px-3 py-1.5"
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {saved.length > 0 && (
              <div className="duo-card p-5 sm:p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Saved Words
                  </h2>
                  <span className="text-xs font-extrabold tabular-nums text-[#1D4ED8] bg-[#EFF6FF] px-2.5 py-0.5 rounded-full border-2 border-[#93C5FD]">
                    {saved.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {saved.slice(0, 10).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setQuery(w);
                        doSearch(w);
                      }}
                      className="duo-chip-active text-xs font-bold px-3 py-1.5 hover:bg-[#DBEAFE] transition-colors"
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
