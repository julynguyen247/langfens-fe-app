"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getDictionaryDetails } from "@/services/dictionary";
import { motion } from "framer-motion";
import { speakWord } from "@/lib/speech";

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
  labels: string[];
  vietnamese: string[];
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
  vietnamese: string[];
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

  const [data, setData] = useState<DictionaryDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string>("");

  useEffect(() => {
    let alive = true;

    async function run() {
      try {
        setLoading(true);
        setErr("");

        if (!Number.isFinite(id)) {
          if (alive) setErr("Invalid word ID.");
          return;
        }

        const res = (await getDictionaryDetails(id)) as DictionaryDetails;
        if (alive) setData(res);
      } catch (e: unknown) {
        if (alive) {
          const status = (e as { response?: { status?: number } })?.response?.status;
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
  }, [id]);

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
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="duo-card max-w-3xl p-6 sm:p-8">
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
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="max-w-md rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-6 text-center shadow-[0_4px_0_#FECDD3]">
          <h2 className="text-base font-extrabold text-[#B91C1C] mb-1.5">
            Something went wrong
          </h2>
          <p className="text-sm font-medium text-[#7F1D1D] mb-4">{err}</p>
          <Link
            href="/dictionary"
            className="duo-btn-secondary inline-flex h-10 items-center justify-center px-5 text-[13.5px]"
          >
            &larr; Back to Dictionary
          </Link>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const resolvedPos = data.pos || (data as unknown as { partOfSpeech?: string }).partOfSpeech;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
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
        className="duo-card max-w-3xl p-6 sm:p-8"
      >
        {/* Word Header */}
        <div className="border-b-2 border-[#F1F5F9] pb-6 mb-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] mb-3">
            {data.word}
          </h1>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            {resolvedPos && (
              <span className="rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] px-3 py-0.5 text-xs font-bold">
                {resolvedPos}
              </span>
            )}
            {data.vietnamese?.length > 0 && (
              <span className="rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] px-3 py-0.5 text-xs font-bold">
                {data.vietnamese.join(", ")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            {pronunciationsByRegion.uk && pronunciationsByRegion.uk.ipa && (
              <button
                type="button"
                onClick={() => speakWord(data.word, "UK")}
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
                onClick={() => speakWord(data.word, "US")}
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

                  {s.vietnamese?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {s.vietnamese.map((v, i) => (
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
