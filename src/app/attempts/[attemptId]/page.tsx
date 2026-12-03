"use client";

import dynamic from "next/dynamic";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useAttemptResult } from "./hooks/useAttemptResult";

const ResultFallback = () => (
  <p role="status" className="p-8 text-center text-sm font-bold text-[var(--text-muted)]">
    Loading results...
  </p>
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

function SubjectiveResult({ attemptId, source }: { attemptId: string; source: "writing" | "speaking" }) {
  const router = useRouter();
  const { attemptData, writingDetail, speakingDetail, loading } = useAttemptResult(attemptId, source);
  if (loading) return <p role="status" className="p-8 text-center">Loading results...</p>;
  if (!attemptData) return <div className="p-8 text-center space-y-4"><p>No results found.</p><button type="button" className="rounded-full border-[2px] border-[var(--border)] bg-white px-4 py-2 font-bold text-sm hover:border-[var(--primary)] transition-colors" onClick={() => router.push("/history")}>Back to history</button></div>;
  if (source === "writing" && writingDetail) return <WritingResultView attemptData={attemptData} writingDetail={writingDetail} attemptId={attemptId} />;
  const overallBand = attemptData.bandScore ?? attemptData.writingBand ?? attemptData.speakingBand;
  return <SpeakingResultView attemptData={attemptData} speakingDetail={speakingDetail} overallBand={overallBand} headerTitle={source === "writing" ? "Writing Result" : "Speaking Result"} />;
}

export default function AttemptResultPage() {
  const { attemptId } = useParams() as { attemptId: string };
  const source = useSearchParams().get("source");
  return source === "writing" || source === "speaking"
    ? <SubjectiveResult key={attemptId} attemptId={attemptId} source={source} />
    : <AttemptReview key={attemptId} attemptId={attemptId} />;
}
