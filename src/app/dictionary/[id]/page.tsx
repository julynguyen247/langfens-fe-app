"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getDictionaryDetails, playDictionaryPronunciation } from "@/services/dictionary";
import { saveWordToFlashcardDeck } from "@/services/vocabulary";
import { useUserStore } from "@/stores/userStore";
import { motion } from "framer-motion";

type Pronunciation = {
  region: string | null;
  ipa: string | null;
  mp3Url: string | null;
};

type WordForm = {
  form: string;
  tags: string[];
};

type Sense = {
  id: string;
  definitionEn: string;
  definitionVi?: string | null;
  labels: string[];
  vietnameseTerms?: string[];
  vietnamese?: string[];
  examples: string[];
};

type DictionaryDetails = {
  id: number;
  word: string;
  pos: string;
  wordNorm: string;
  importedAt: string;
  pronunciations: Pronunciation[];
  forms: WordForm[];
  senses: Sense[];
  vietnameseTerms?: string[];
  vietnamese?: string[];
};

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

export default function DictionaryDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);

  const { user } = useUserStore();
  const [data, setData] = useState<DictionaryDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string>("");
  const [isNotFound, setIsNotFound] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [savingCard, setSavingCard] = useState(false);
  const [savedCard, setSavedCard] = useState(false);
  const [cardNotice, setCardNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setSavedCard(false);
    setCardNotice(null);
    setAudioNotice(null);

    async function run() {
      try {
        setLoading(true);
        setErr("");
        setIsNotFound(false);

        if (!Number.isFinite(id)) {
          if (alive) {
            setIsNotFound(true);
            setErr("Invalid word ID.");
          }
          return;
        }

        const res = (await getDictionaryDetails(id)) as DictionaryDetails;
        if (alive) setData(res);
      } catch (e: unknown) {
        if (alive) {
          const status = (e as { response?: { status?: number } })?.response?.status;
          setIsNotFound(status === 404);
          setErr(
            status === 404
              ? "Word not found in our dictionary."
              : "Could not load word details. Please try again."
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    run();
    return () => {
      alive = false;
    };
  }, [id, reloadNonce]);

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
    if (!data?.word || savingCard || savedCard) return;
    if (!user?.id) {
      setCardNotice({ kind: "error", text: "Please sign in to save flashcards." });
      return;
    }
    setSavingCard(true);
    setCardNotice(null);
    try {
      const firstSense = data.senses?.[0];
      const viTerms = Array.from(
        new Set([
          ...(data.vietnameseTerms ?? data.vietnamese ?? []),
          ...(firstSense?.vietnameseTerms ?? firstSense?.vietnamese ?? []),
          ...(firstSense?.definitionVi ? [firstSense.definitionVi] : []),
        ])
      );
      const saveResult = await saveWordToFlashcardDeck(user.id, {
        word: data.word,
        pos: data.pos,
        ipa: pronunciationsByRegion.uk?.ipa || pronunciationsByRegion.us?.ipa || undefined,
        definitionEn: firstSense?.definitionEn,
        vietnameseTerms: viTerms,
        example: firstSense?.examples?.[0],
      });
      setSavedCard(true);
      setCardNotice({
        kind: "success",
        text: saveResult?.alreadyExists
          ? `"${data.word}" is already in My Vocabulary.`
          : `Saved "${data.word}" to My Vocabulary.`,
      });
    } catch {
      setCardNotice({ kind: "error", text: "Could not save flashcard. Please try again." });
    } finally {
      setSavingCard(false);
    }
  };

  const pronunciationsByRegion = useMemo(() => {
    if (!data?.pronunciations) return { uk: null, us: null };
    const uk = data.pronunciations.find((p) => p.region === "UK") || null;
    const us = data.pronunciations.find((p) => p.region === "US") || null;
    return { uk, us };
  }, [data]);

  const audioList = useMemo(() => {
    return (data?.pronunciations || [])
      .map((p) => p.mp3Url)
      .filter((x): x is string => !!x);
  }, [data]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-8 pb-24 sm:px-6 sm:pb-8 lg:px-8">
        <div className="duo-card p-6 sm:p-8">
          <div className="h-8 w-48 animate-pulse rounded-[8px] bg-[#E2E8F0]" />
          <div className="mt-4 h-4 w-72 animate-pulse rounded-[8px] bg-[#F1F5F9]" />
          <div className="mt-8 h-24 w-full animate-pulse rounded-[14px] bg-[#F1F5F9]" />
          <div className="mt-4 h-16 w-full animate-pulse rounded-[14px] bg-[#F1F5F9]" />
        </div>
      </div>
    );
  }

  if (err) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-8 pb-24 sm:px-6 sm:pb-8 lg:px-8">
        <div className="mx-auto max-w-md rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-6 text-center shadow-[0_4px_0_#FECDD3]">
          <h2 className="text-base font-extrabold text-[#B91C1C] mb-1.5">
            {isNotFound ? "Word Not Found" : "Something went wrong"}
          </h2>
          <p className="text-sm font-medium text-[#7F1D1D] mb-4">{err}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {!isNotFound && (
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="duo-btn-primary h-10 px-5 text-[13.5px]"
              >
                Retry
              </button>
            )}
            <Link
              href="/dictionary"
              className="duo-btn-secondary inline-flex h-10 items-center justify-center px-5 text-[13.5px]"
            >
              &larr; Back to Dictionary
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const resolvedPos = data.pos || (data as unknown as { partOfSpeech?: string }).partOfSpeech;

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-24 sm:px-6 sm:pb-8 lg:px-8">
      <div className="mb-5">
        <Link
          href="/dictionary"
          className="duo-btn-secondary inline-flex h-10 items-center gap-1.5 px-4 text-[13.5px]"
        >
          &larr; Back to Dictionary
        </Link>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="duo-card p-6 sm:p-8"
      >
        {/* Word Header */}
        <div className="border-b-2 border-[#F1F5F9] pb-6 mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A]">
              {data.word}
            </h1>
            <button
              type="button"
              title="Add to your 'My Vocabulary' spaced-repetition deck"
              onClick={() => void handleSaveToFlashcard()}
              disabled={savingCard || savedCard}
              className={
                savedCard
                  ? "h-10 px-4 shrink-0 rounded-[14px] text-[13.5px] font-bold border-2 border-[#58CC02] bg-[#F0FDF4] text-[#15803D] shadow-[0_3px_0_#86EFAC] cursor-default"
                  : "duo-btn-primary h-10 px-4 text-[13.5px] shrink-0"
              }
            >
              {savingCard ? "Saving..." : savedCard ? "Saved ✓" : "Save to Flashcard"}
            </button>
          </div>

          {cardNotice && (
            <div
              role={cardNotice.kind === "error" ? "alert" : "status"}
              className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border-2 px-4 py-2.5 text-xs font-bold ${
                cardNotice.kind === "error"
                  ? "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
                  : "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D]"
              }`}
            >
              <span>{cardNotice.text}</span>
              {cardNotice.kind === "success" && (
                <Link
                  href="/flashcards"
                  className="shrink-0 font-extrabold text-[#15803D] underline hover:text-[#166534]"
                >
                  Study in Flashcards &rarr;
                </Link>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 mb-4">
            {resolvedPos && (
              <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] px-3 py-0.5 text-xs font-bold">
                {resolvedPos}
              </span>
            )}
            {(data.vietnameseTerms ?? data.vietnamese ?? []).length > 0 && (
              <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] px-3 py-0.5 text-xs font-bold">
                {(data.vietnameseTerms ?? data.vietnamese ?? []).join(", ")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            {pronunciationsByRegion.uk && pronunciationsByRegion.uk.ipa && (
              <button
                type="button"
                title={
                  pronunciationsByRegion.uk.mp3Url
                    ? "Play UK pronunciation"
                    : "Play UK pronunciation (uses browser speech voice)"
                }
                onClick={() =>
                  handlePlayAudio(
                    data.word,
                    pronunciationsByRegion.uk?.mp3Url,
                    "UK"
                  )
                }
                className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_2px_0_#E2E8F0] hover:border-[#1CB0F6] hover:bg-[#EFF6FF] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_1px_0_#BAE6FD] transition-all group"
              >
                <span className="text-[11px] font-extrabold text-[#1D4ED8]">UK</span>
                <span className="font-sans tracking-wide text-sm font-semibold text-[#475569] group-hover:text-[#1D4ED8]">
                  {pronunciationsByRegion.uk.ipa}
                </span>
                <VolumeIcon className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#1D4ED8]" />
              </button>
            )}
            {pronunciationsByRegion.us && pronunciationsByRegion.us.ipa && (
              <button
                type="button"
                title={
                  pronunciationsByRegion.us.mp3Url
                    ? "Play US pronunciation"
                    : "Play US pronunciation (uses browser speech voice)"
                }
                onClick={() =>
                  handlePlayAudio(
                    data.word,
                    pronunciationsByRegion.us?.mp3Url,
                    "US"
                  )
                }
                className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] shadow-[0_2px_0_#E2E8F0] hover:border-[#1CB0F6] hover:bg-[#EFF6FF] hover:shadow-[0_2px_0_#BAE6FD] active:translate-y-[1px] active:shadow-[0_1px_0_#BAE6FD] transition-all group"
              >
                <span className="text-[11px] font-extrabold text-[#1D4ED8]">US</span>
                <span className="font-sans tracking-wide text-sm font-semibold text-[#475569] group-hover:text-[#1D4ED8]">
                  {pronunciationsByRegion.us.ipa}
                </span>
                <VolumeIcon className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#1D4ED8]" />
              </button>
            )}
          </div>

          {audioNotice && (
            <div
              role="status"
              className="mt-3 flex items-center justify-between gap-3 rounded-[14px] border-2 border-[#FDE68A] bg-[#FFFBEB] px-4 py-2.5 text-xs font-bold text-[#92400E]"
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

          {audioList.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {audioList.map((src, idx) => (
                <audio
                  key={`audio-${idx}-${src}`}
                  controls
                  preload="none"
                  src={src}
                  className="h-8"
                />
              ))}
            </div>
          )}
        </div>

        {/* Definitions */}
        <div className="mb-8">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-4">
            Definitions
          </h2>

          <div className="space-y-6">
            {data.senses?.map((s, idx) => (
              <div key={`sense-${s.id}`} className="flex gap-3.5">
                <span className="shrink-0 w-6 h-6 mt-0.5 rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] text-white inline-flex items-center justify-center leading-none pt-[1px] text-xs font-extrabold tabular-nums shadow-[0_2px_0_#1D4ED8]">
                  {idx + 1}
                </span>

                <div className="flex-1 min-w-0">
                  <p className="text-base font-bold leading-6 text-[#0F172A]">
                    {s.definitionEn || (s as unknown as { definition?: string }).definition}
                  </p>

                  {(s.vietnameseTerms ?? s.vietnamese ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {(s.vietnameseTerms ?? s.vietnamese ?? []).map((v, i) => (
                        <span
                          key={`sense-${s.id}-vi-${i}-${v}`}
                          className="rounded-full bg-[#EFF6FF] text-[#1D4ED8] px-2.5 py-0.5 text-xs font-bold border-2 border-[#93C5FD]"
                        >
                          {v}
                        </span>
                      ))}
                    </div>
                  )}

                  {s.labels?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {s.labels.map((l, li) => (
                        <span
                          key={`sense-${s.id}-label-${li}-${l}`}
                          className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-bold text-[#64748B]"
                        >
                          {l}
                        </span>
                      ))}
                    </div>
                  )}

                  {s.examples?.length > 0 && (
                    <div className="pl-4 border-l-4 border-[#1CB0F6] bg-[#F8FAFC] py-2.5 pr-4 rounded-r-[14px] mt-3">
                      <ul className="space-y-1.5">
                        {s.examples.map((ex, i) => (
                          <li
                            key={`sense-${s.id}-ex-${i}`}
                            className="italic text-[#334155] text-sm leading-relaxed"
                          >
                            &ldquo;{highlightWord(ex, data.word)}&rdquo;
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {(!data.senses || data.senses.length === 0) && (
              <div className="duo-card-sm bg-[#F8FAFC] p-5 text-sm font-medium text-[#64748B] text-center">
                No definitions available.
              </div>
            )}
          </div>
        </div>

        {/* Related forms */}
        {data.forms?.length > 0 && (
          <div className="border-t-2 border-[#F1F5F9] pt-6">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-3">
              Related Forms
            </h2>
            <div className="flex flex-wrap gap-2">
              {data.forms.map((f, fi) => (
                <span
                  key={`form-${fi}-${f.form}`}
                  className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-bold text-[#334155]"
                >
                  {f.form}
                  {f.tags?.length > 0 && (
                    <span className="font-medium text-[#64748B] ml-1">
                      ({f.tags.join(", ")})
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}

function highlightWord(text: string, word: string): React.ReactNode {
  if (!word) return text;

  const regex = new RegExp(`(${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
  const parts = text.split(regex);

  if (parts.length <= 1) return text;

  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark
        key={i}
        className="bg-[#EFF6FF] text-[#1D4ED8] rounded px-0.5 italic"
      >
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}
