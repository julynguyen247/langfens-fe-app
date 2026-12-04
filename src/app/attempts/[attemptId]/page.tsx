"use client";

import dynamic from "next/dynamic";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAttemptResult } from "./hooks/useAttemptResult";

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
  const source = useSearchParams().get("source");
  return source === "writing" || source === "speaking" ? (
    <SubjectiveResult key={attemptId} attemptId={attemptId} source={source} />
  ) : (
    <AttemptReview key={attemptId} attemptId={attemptId} />
  );
}
