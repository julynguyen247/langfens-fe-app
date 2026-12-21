"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import StudyHeader from "../components/study/StudyHeader";
import ProgressBar from "../components/study/ProgressBar";
import Flashcard from "../components/study/Flashcard";
import SRFooter from "../components/study/SRFooter";
import useDeckStudy from "../components/study/useDeckStudy";
import {
  getDeckCards,
  getDueFlashcards,
  reviewFlashcard,
  getOwnDecks,
  getUserSubscriptions,
  getPublicHandler,
} from "@/services/vocabulary";
import { useUserStore } from "@/stores/userStore";
import { pickArray } from "../utils";
import type { ApiDeck, Subscription } from "../types";

type ApiCard = {
  id: string;
  cardId?: string;
  deckId?: string;
  idx: number;
  frontMd: string;
  backMd: string;
  hintMd?: string;
  example?: string;
  exampleSentence?: string;
};

type ReviewResult = {
  nextDue?: string;
};

function normaliseCards(payload: unknown): ApiCard[] {
  if (!Array.isArray(payload)) return [];
  return (payload as Array<Partial<ApiCard>>)
    .map((c, idx) => ({
      id: String(c.id ?? c.cardId ?? ""),
      deckId: c.deckId ? String(c.deckId) : undefined,
      idx: typeof c.idx === "number" ? c.idx : idx,
      frontMd: c.frontMd ?? "",
      backMd: c.backMd ?? "",
      hintMd: c.hintMd,
      example: typeof c.example === "string" ? c.example : undefined,
      exampleSentence:
        typeof c.exampleSentence === "string" ? c.exampleSentence : undefined,
    }))
    .filter((c) => Boolean(c.id))
    .sort((a, b) => a.idx - b.idx);
}

export default function StudyPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const router = useRouter();
  const { user } = useUserStore();

  const [deckTitle, setDeckTitle] = useState("Flashcard Study");
  const [cards, setCards] = useState<ApiCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [gradingCard, setGradingCard] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [hadSession, setHadSession] = useState(false);
  const [lastReview, setLastReview] = useState<ReviewResult | null>(null);

  useEffect(() => {
    setSessionTotal(0);
    setHadSession(false);
    setLastReview(null);
    setDeckTitle("Flashcard Study");
  }, [deckId]);

  // Resolve deck title from owned, subscribed, or public decks
  useEffect(() => {
    if (!deckId) return;
    let mounted = true;
    const idStr = String(deckId);

    async function resolveTitle() {
      try {
        if (user?.id) {
          const [ownRes, subRes] = await Promise.all([
            getOwnDecks(user.id).catch(() => null),
            getUserSubscriptions(user.id).catch(() => null),
          ]);
          const ownMatch = ownRes
            ? pickArray<ApiDeck>(ownRes).find((d) => String(d.id) === idStr)
            : undefined;
          if (ownMatch?.title && mounted) {
            setDeckTitle(ownMatch.title);
            return;
          }
          const subs = (subRes as { data?: { data?: Subscription[] } } | null)?.data?.data ?? [];
          const subMatch = subs.find((s) => String(s.deckId) === idStr);
          if (subMatch?.title && mounted) {
            setDeckTitle(subMatch.title);
            return;
          }
        }
        const pubRes = await getPublicHandler({ status: "PUBLISHED", pageSize: 50 }).catch(() => null);
        const rawPub = pubRes
          ? Array.isArray(pubRes.data)
            ? pubRes.data
            : pubRes.data?.data ?? []
          : [];
        const pubMatch = (rawPub as Array<{ id?: string; title?: string }>).find(
          (d) => String(d.id) === idStr
        );
        if (pubMatch?.title && mounted) {
          setDeckTitle(pubMatch.title);
        }
      } catch {
        // Fallback title already set
      }
    }

    resolveTitle();
    return () => {
      mounted = false;
    };
  }, [deckId, user?.id]);

  useEffect(() => {
    let mounted = true;

    async function loadAll() {
      setLoading(true);
      setError(null);

      try {
        const targetDeckId = deckId ? String(deckId) : "";
        let list: ApiCard[] = [];

        if (user?.id && targetDeckId) {
          const res = await getDueFlashcards(user.id, 50).catch(() => null);
          const payload = res
            ? Array.isArray(res.data)
              ? res.data
              : res.data?.data ?? []
            : [];
          list = normaliseCards(payload).filter(
            (c) => c.deckId === targetDeckId
          );
        }

        if (list.length === 0 && targetDeckId) {
          const res = await getDeckCards(targetDeckId);
          const payload = Array.isArray(res.data)
            ? res.data
            : res.data?.data ?? [];
          list = normaliseCards(payload);
        }

        if (mounted) {
          setCards(list);
          if (list.length > 0) {
            setSessionTotal(list.length);
            setHadSession(true);
          }
        }
      } catch {
        if (mounted) {
          setError("Failed to load cards. Please try again.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadAll();

    return () => {
      mounted = false;
    };
  }, [user?.id, deckId, reloadNonce]);

  useEffect(() => {
    if (cards.length > 0) {
      setSessionTotal(cards.length);
      setHadSession(true);
    }
  }, [cards.length]);

  const transformed = useMemo(() => {
    const decodeMd = (raw?: string) =>
      (raw ?? "")
        .replace(/\\r\\n|\\n|\\r|\r\n|\n|\r/g, "\n")
        .trim();

    return cards.map((c) => {
      const backRaw = decodeMd(c.backMd);
      const hintRaw = decodeMd(c.hintMd);
      const explicitExample = decodeMd(c.example || c.exampleSentence);

      const blockquoteMatch = backRaw.match(/>\s*"?([\s\S]+?)"?\s*$/m);
      let definition = backRaw;
      let example: string | undefined;

      if (blockquoteMatch) {
        const blockIdx = backRaw.indexOf(blockquoteMatch[0]);
        definition = backRaw.slice(0, blockIdx).trim();
        example = blockquoteMatch[1].replace(/^["']|["']$/g, "").trim();
      }

      const examplePrefixMatch =
        definition.match(
          /(?:^|\n)\s*(?:[-*+]\s+)?[*_]{0,2}Examples?\s*[:\-][*_]{0,2}\s*([\s\S]+)$/i
        ) ??
        definition.match(/[*_]{0,2}\bExamples?\s*[:\-][*_]{0,2}\s*([\s\S]+)$/i);
      if (examplePrefixMatch && examplePrefixMatch.index !== undefined) {
        definition = definition.slice(0, examplePrefixMatch.index).trim();
        if (!example) example = examplePrefixMatch[1].trim();
      }

      const usedHintAsExample = !example && !explicitExample && Boolean(hintRaw);
      if (!example) {
        example = explicitExample || hintRaw || undefined;
      }

      if (example) {
        example = example
          .split("\n")
          .map((line) => line.trim().replace(/^[-*+]\s+/, "").trim())
          .filter(Boolean)
          .join("\n")
          .replace(/^["'“”]+|["'“”]+$/g, "")
          .trim();
        if (!example) example = undefined;
      }

      const hint =
        !usedHintAsExample && hintRaw && hintRaw !== example
          ? hintRaw
          : undefined;

      definition = definition.replace(/([.!?])\s+(?=[A-Z])/g, "$1\n\n");

      return {
        id: c.id,
        front: decodeMd(c.frontMd),
        back: definition,
        example,
        hint,
      };
    });
  }, [cards]);

  const study = useDeckStudy(transformed);

  const handleSafeExit = useCallback(() => {
    router.push("/flashcards");
  }, [router]);

  const handleGrade = useCallback(
    async (g: "again" | "hard" | "good" | "easy") => {
      if (!study?.card || gradingCard) return;

      const gradedCardId = study.card.id;
      const gradeMap: Record<"again" | "hard" | "good" | "easy", number> = {
        again: 1,
        hard: 3,
        good: 4,
        easy: 5,
      };

      setReviewError(null);
      if (typeof (study as any).grade === "function") {
        (study as any).grade(g);
      } else {
        if (g === "again") study.again();
        else study.know();
      }

      const isLastInQueue =
        (g === "good" || g === "easy") && study.stats.dueToday <= 1;

      setGradingCard(true);
      try {
        if (user?.id) {
          const res = await reviewFlashcard(
            user.id,
            gradedCardId,
            gradeMap[g]
          );
          const reviewData =
            (res as any)?.data?.data ?? (res as any)?.data ?? null;
          if (reviewData) {
            setLastReview({ nextDue: reviewData.nextDue });
          }
        }
      } catch (err: unknown) {
        const resp = (err as {
          response?: { status?: number; data?: { message?: string; detail?: string } };
        })?.response;
        if (resp?.status) {
          const detail = resp.data?.message || resp.data?.detail;
          setReviewError(
            detail
              ? `Could not save card review (${resp.status}): ${detail}`
              : resp.status === 403
                ? "You do not have permission to review this deck (HTTP 403)."
                : `Could not save card review (HTTP ${resp.status}). Please try again.`
          );
        } else {
          setReviewError(
            "Could not sync your card review to the server. Please check your connection."
          );
        }
      } finally {
        setGradingCard(false);
      }

      if (isLastInQueue && user?.id && deckId) {
        try {
          const targetDeckId = String(deckId);
          const res = await getDueFlashcards(user.id, 50);
          const payload = Array.isArray(res.data)
            ? res.data
            : res.data?.data ?? [];
          const moreDue = normaliseCards(payload).filter(
            (c) => c.deckId === targetDeckId && c.id !== gradedCardId
          );

          if (moreDue.length > 0) {
            setCards(moreDue);
            setSessionTotal((prev) => prev + moreDue.length);
            setHadSession(true);
          }
        } catch {}
      }
    },
    [study, user?.id, deckId, gradingCard]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!study) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        study.flip();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        study.prev();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        study.next();
        return;
      }
      if (!study.flipped) return;
      if (e.key === "1") {
        e.preventDefault();
        handleGrade("again");
        return;
      }
      if (e.key === "2") {
        e.preventDefault();
        handleGrade("hard");
        return;
      }
      if (e.key === "3") {
        e.preventDefault();
        handleGrade("good");
        return;
      }
      if (e.key === "4") {
        e.preventDefault();
        handleGrade("easy");
        return;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [study, handleGrade]);

  const hasCard = !!study?.card;
  const remaining = study?.stats?.dueToday ?? 0;
  const totalForProgress = sessionTotal || study?.total || cards.length || 0;
  const completed = Math.max(0, totalForProgress - remaining);
  const currentCardNumber = totalForProgress
    ? Math.min(totalForProgress, completed + (hasCard ? 1 : 0))
    : 0;
  const finished = hadSession && remaining === 0;
  const booting = cards.length > 0 && !hasCard && !finished;

  const progressPct = totalForProgress
    ? Math.round((currentCardNumber / totalForProgress) * 100)
    : 0;

  const formatNextDue = (value?: string) => {
    if (!value) return null;
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime())) return null;
    return dt.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const nextReviewLabel = formatNextDue(lastReview?.nextDue);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-8 pb-24 sm:px-6 sm:pb-6">
        <div className="duo-card p-8 text-center">
          <p className="text-sm font-bold text-[#64748B]">Loading cards...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-8 pb-24 sm:px-6 sm:pb-6">
        <div role="alert" className="rounded-[20px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-8 text-center shadow-[0_4px_0_#FECDD3] space-y-4">
          <p className="text-sm font-bold text-[#B91C1C]">{error}</p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="duo-btn-secondary h-10 px-5 text-sm text-[#B91C1C]"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!cards.length && !finished) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-8 pb-24 sm:px-6 sm:pb-6">
        <div className="duo-card p-8 text-center space-y-4">
          <p className="text-sm font-bold text-[#64748B]">
            No cards due for review (or this deck has no cards yet).
          </p>
          <div>
            <Link
              href="/flashcards"
              className="duo-btn-primary inline-flex h-10 items-center justify-center px-5 text-sm"
            >
              Back to Decks
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-24 sm:px-6 sm:pb-6">
      <StudyHeader
        deckTitle={deckTitle}
        current={currentCardNumber}
        total={totalForProgress}
        onExit={handleSafeExit}
      />

      <div className="mt-4">
        <div className="flex items-center justify-between text-xs font-bold text-[#64748B] mb-2">
          <span>Progress</span>
          <span className="tabular-nums text-[#15803D]">
            {completed} reviewed · {remaining} left
          </span>
        </div>
        <ProgressBar value={Math.min(progressPct, 100)} />
      </div>

      {reviewError && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-3 rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] px-4 py-2.5 text-xs font-bold text-[#B91C1C]"
        >
          <span>{reviewError}</span>
          <button
            type="button"
            onClick={() => setReviewError(null)}
            className="underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="mt-6">
        {finished ? (
          <div className="duo-card p-6 sm:p-8 text-center">
            <span className="inline-flex items-center rounded-full border-2 border-[#86EFAC] bg-[#F0FDF4] px-3.5 py-1 text-xs font-bold text-[#15803D] mb-3">
              Goal reached
            </span>
            <h2 className="text-2xl font-extrabold text-[#0F172A]">
              Session Complete
            </h2>
            <p className="mt-1.5 text-sm font-medium text-[#475569]">
              You have reviewed all cards in this session.
            </p>
            <div className="duo-card-sm mt-6 bg-[#F8FAFC] p-5 text-left">
              <div className="text-xs font-extrabold uppercase tracking-wide text-[#64748B] mb-3">
                Session Summary
              </div>
              <div className={`grid gap-3 ${nextReviewLabel ? "sm:grid-cols-2" : "grid-cols-1"}`}>
                <div className="duo-card-sm px-4 py-3">
                  <div className="text-xs font-bold text-[#64748B]">Cards Reviewed</div>
                  <div className="text-xl font-extrabold tabular-nums text-[#2563EB] mt-0.5">
                    {totalForProgress}
                  </div>
                </div>
                {nextReviewLabel && (
                  <div className="duo-card-sm px-4 py-3">
                    <div className="text-xs font-bold text-[#64748B]">Next Review</div>
                    <div className="text-sm font-extrabold tabular-nums text-[#15803D] mt-1">
                      {nextReviewLabel}
                    </div>
                  </div>
                )}
              </div>
              <p className="mt-3 text-xs font-semibold text-[#475569] leading-relaxed">
                Great work! Consistent spaced repetition locks academic vocabulary into long-term memory.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="duo-btn-secondary h-10 px-5 text-[13.5px]"
              >
                Reload
              </button>
              <button
                type="button"
                onClick={handleSafeExit}
                className="duo-btn-primary h-10 px-5 text-[13.5px]"
              >
                Exit
              </button>
            </div>
          </div>
        ) : booting ? (
          <div className="duo-card p-6 animate-pulse">
            <div className="h-5 w-28 rounded-full bg-[#E2E8F0]" />
            <div className="mt-4 h-7 w-3/5 rounded-[8px] bg-[#E2E8F0]" />
            <div className="mt-2 h-7 w-2/5 rounded-[8px] bg-[#F1F5F9]" />
            <div className="mt-6 h-24 w-full rounded-[14px] bg-[#F1F5F9]" />
          </div>
        ) : hasCard ? (
          <Flashcard
            key={study.card!.id}
            card={study.card!}
            flipped={study.flipped}
            onFlip={study.flip}
          />
        ) : (
          <div className="duo-card p-6 text-center">
            <p className="text-sm font-bold text-[#64748B]">
              No valid cards found.
            </p>
          </div>
        )}
      </section>

      {hasCard && !finished && (
        <SRFooter
          flipped={study.flipped}
          onFlip={study.flip}
          onGrade={handleGrade}
          onPrev={study.prev}
          onNext={study.next}
          index={currentCardNumber ? currentCardNumber - 1 : study.index}
          total={totalForProgress}
          shuffle={study.shuffle}
          onToggleShuffle={study.toggleShuffle}
        />
      )}
    </div>
  );
}
