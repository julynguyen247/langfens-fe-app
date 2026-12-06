"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import LangfensHeader from "@/components/LangfensHeader";
import { useAttemptResult } from "./hooks/useAttemptResult";
import { getAttemptDetail, getAttemptResultRaw } from "@/services/attempts";

function deriveResumeInfo(
  attemptId: string,
  detail: Record<string, unknown> | undefined
): { resumeHref: string; examTitle?: string } {
  const paper = (detail?.paper ?? undefined) as Record<string, unknown> | undefined;
  const examTitle =
    typeof paper?.title === "string" && paper.title.trim()
      ? paper.title.trim()
      : undefined;
  const category = String(paper?.category ?? "").trim().toUpperCase();
  if (category === "PLACEMENT") {
    return { resumeHref: `/placement/${attemptId}`, examTitle };
  }
  if (category === "GRAMMAR") {
    return { resumeHref: `/grammar/practice/${attemptId}`, examTitle };
  }
  const sections = Array.isArray(paper?.sections)
    ? (paper.sections as Array<Record<string, unknown>>)
    : [];
  const candidates: string[] = [];
  for (const sec of sections) {
    const groups = Array.isArray(sec.questionGroups)
      ? (sec.questionGroups as Array<Record<string, unknown>>)
      : [];
    for (const grp of groups) {
      const qs = Array.isArray(grp.questions)
        ? (grp.questions as Array<Record<string, unknown>>)
        : [];
      for (const q of qs) {
        if (typeof q.skill === "string") candidates.push(q.skill);
      }
    }
    const directQs = Array.isArray(sec.questions)
      ? (sec.questions as Array<Record<string, unknown>>)
      : [];
    for (const q of directQs) {
      if (typeof q.skill === "string") candidates.push(q.skill);
    }
    if (typeof sec.skill === "string") candidates.push(sec.skill);
  }
  const matchedSkill = candidates
    .map((s) => s.trim().toLowerCase())
    .find((s) => s === "reading" || s === "listening" || s === "writing" || s === "speaking");
  if (matchedSkill) {
    return { resumeHref: `/do-test/${matchedSkill}/${attemptId}`, examTitle };
  }
  return { resumeHref: "/history", examTitle };
}

const ResultFallback = () => (
  <div className="px-4 py-8">
    <div
      role="status"
      className="duo-card max-w-md mx-auto mt-12 p-6 text-center"
    >
      <div className="w-8 h-8 border-2 border-[#E2E8F0] border-t-[#2563EB] rounded-full animate-spin mx-auto mb-3" />
      <p className="text-sm font-medium text-[#64748B]">Loading results...</p>
    </div>
  </div>
);

const WritingResultView = dynamic(
  () => import("./components/WritingResultView").then((m) => m.WritingResultView),
  { ssr: false, loading: ResultFallback }
);
const SpeakingResultView = dynamic(
  () => import("./components/SpeakingResultView").then((m) => m.SpeakingResultView),
  { ssr: false, loading: ResultFallback }
);
const AttemptReview = dynamic(
  () => import("@/features/exam/components/AttemptReview").then((m) => m.AttemptReview),
  { ssr: false, loading: ResultFallback }
);

function SubjectiveResult({
  attemptId,
  source,
}: {
  attemptId: string;
  source: "writing" | "speaking";
}) {
  const router = useRouter();
  const { attemptData, writingDetail, speakingDetail, loading, error, retry } =
    useAttemptResult(attemptId, source);
  if (loading) return <ResultFallback />;
  if (error) {
    return (
      <div className="px-4 py-8">
        <div
          role="alert"
          className="duo-card max-w-md mx-auto mt-12 p-6 text-center space-y-4"
        >
          <p className="text-sm font-bold text-[#B91C1C]">{error}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              className="duo-btn-primary h-10 px-4 text-sm cursor-pointer"
              onClick={retry}
            >
              Try Again
            </button>
            <button
              type="button"
              className="duo-btn-secondary h-10 px-4 text-sm cursor-pointer"
              onClick={() => router.push("/history")}
            >
              Back to History
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (!attemptData) {
    return (
      <div className="px-4 py-8">
        <div className="duo-card max-w-md mx-auto mt-12 p-6 text-center space-y-4">
          <p className="text-sm font-bold text-[#0F172A]">No results found.</p>
          <button
            type="button"
            className="duo-btn-secondary h-10 px-4 text-sm cursor-pointer"
            onClick={() => router.push("/history")}
          >
            Back to History
          </button>
        </div>
      </div>
    );
  }
  if (source === "writing") {
    if (!writingDetail) {
      return (
        <div className="px-4 py-8">
          <div
            role="alert"
            className="duo-card max-w-md mx-auto mt-12 p-6 text-center space-y-4"
          >
            <p className="text-sm font-bold text-[#0F172A]">
              Writing feedback is currently unavailable for this submission.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                className="duo-btn-primary h-10 px-4 text-sm cursor-pointer"
                onClick={retry}
              >
                Try Again
              </button>
              <button
                type="button"
                className="duo-btn-secondary h-10 px-4 text-sm cursor-pointer"
                onClick={() => router.push("/history")}
              >
                Back to History
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <WritingResultView
        attemptData={attemptData}
        writingDetail={writingDetail}
        attemptId={attemptId}
      />
    );
  }
  const overallBand = attemptData.bandScore ?? attemptData.speakingBand;
  return (
    <SpeakingResultView
      attemptData={attemptData}
      speakingDetail={speakingDetail}
      overallBand={overallBand}
      headerTitle="Speaking Result"
    />
  );
}

export default function AttemptResultPage() {
  const { attemptId } = useParams() as { attemptId: string };
  const router = useRouter();
  const searchParams = useSearchParams();
  const source = searchParams.get("source");
  const view = searchParams.get("view");
  const isSubjective = source === "writing" || source === "speaking";

  const [routeState, setRouteState] = useState<
    | { kind: "checking" }
    | { kind: "ready" }
    | { kind: "in_progress"; resumeHref: string; examTitle?: string; resolving: boolean }
  >(isSubjective ? { kind: "ready" } : { kind: "checking" });

  useEffect(() => {
    if (isSubjective) return;
    let cancelled = false;
    setRouteState({ kind: "checking" });
    getAttemptResultRaw(attemptId)
      .then((res) => {
        if (cancelled) return;
        const data = (res.data?.data ?? res.data) as Record<string, unknown> | undefined;
        const isPlacement = Boolean(
          view !== "objective" &&
            data &&
            (data.placementLevel != null ||
              data.placementBand != null ||
              data.readingCorrect != null ||
              data.listeningCorrect != null)
        );
        if (isPlacement) {
          router.replace(`/placement/${attemptId}/result`);
          return;
        }
        setRouteState({ kind: "ready" });
      })
      .catch(async (err) => {
        if (cancelled) return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        const message = String(
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? ""
        ).toLowerCase();
        if (status === 409 || message.includes("not submitted")) {
          setRouteState({
            kind: "in_progress",
            resumeHref: "/history",
            resolving: true,
          });
          try {
            const detailRes = await getAttemptDetail(attemptId);
            if (cancelled) return;
            const detail = (detailRes.data?.data ?? detailRes.data) as
              | Record<string, unknown>
              | undefined;
            const derived = deriveResumeInfo(attemptId, detail);
            setRouteState({
              kind: "in_progress",
              resumeHref: derived.resumeHref,
              examTitle: derived.examTitle,
              resolving: false,
            });
          } catch {
            if (!cancelled) {
              setRouteState({
                kind: "in_progress",
                resumeHref: "/history",
                resolving: false,
              });
            }
          }
          return;
        }
        setRouteState({ kind: "ready" });
      });
    return () => {
      cancelled = true;
    };
  }, [attemptId, isSubjective, view, router]);

  if (isSubjective) {
    return <SubjectiveResult key={attemptId} attemptId={attemptId} source={source} />;
  }

  if (routeState.kind === "in_progress") {
    return (
      <>
        <LangfensHeader />
        <div className="px-4 py-12">
          <div
            role="status"
            className="duo-card max-w-lg mx-auto p-6 sm:p-8 text-center space-y-4"
          >
            <span className="inline-flex items-center h-7 px-3 rounded-full border-2 border-[#FCD34D] bg-[#FFFBEB] text-xs font-bold text-[#B45309]">
              In progress
            </span>
            <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A]">
              This test is still in progress
            </h1>
            {routeState.examTitle && (
              <p className="text-sm font-bold text-[#334155]">
                {routeState.examTitle}
              </p>
            )}
            <p className="text-sm font-medium text-[#64748B] leading-relaxed">
              Submit your answers to view your score and review, or continue where you left off.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                disabled={routeState.resolving}
                onClick={() => router.push(routeState.resumeHref)}
                className="duo-btn-primary h-10 px-5 text-sm cursor-pointer disabled:opacity-60"
              >
                {routeState.resolving ? "Loading..." : "Resume Test"}
              </button>
              <button
                type="button"
                onClick={() => router.push("/bookmarks")}
                className="duo-btn-secondary h-10 px-4 text-sm cursor-pointer"
              >
                Back to Bookmarks
              </button>
              <button
                type="button"
                onClick={() => router.push("/history")}
                className="duo-btn-secondary h-10 px-4 text-sm cursor-pointer"
              >
                Back to History
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (routeState.kind === "checking") {
    return <ResultFallback />;
  }

  return <AttemptReview key={attemptId} attemptId={attemptId} objectiveOnly={view === "objective"} />;
}
