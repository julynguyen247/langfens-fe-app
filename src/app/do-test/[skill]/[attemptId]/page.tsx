"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getAttemptDetail } from "@/services/attempts";
import { useAttemptStore } from "@/stores/useAttemptStore";

function ScreenLoading() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#F8FAFC] p-6">
      <div
        aria-hidden="true"
        className="h-8 w-8 animate-spin rounded-full border-2 border-[#DBEAFE] border-t-[#2563EB]"
      />
      <p className="text-sm font-semibold text-[#64748B]">
        Loading test...
      </p>
    </div>
  );
}

const ReadingScreen = dynamic(
  () => import("./screens/ReadingScreen").then((m) => m.ReadingScreen),
  { ssr: false, loading: () => <ScreenLoading /> }
);
const ListeningScreen = dynamic(
  () => import("./screens/ListeningScreen").then((m) => m.ListeningScreen),
  { ssr: false, loading: () => <ScreenLoading /> }
);
const SpeakingScreen = dynamic(
  () => import("./screens/SpeakingScreen").then((m) => m.SpeakingScreen),
  { ssr: false, loading: () => <ScreenLoading /> }
);
const WritingScreen = dynamic(
  () => import("./screens/WritingScreen").then((m) => m.WritingScreen),
  { ssr: false, loading: () => <ScreenLoading /> }
);

type Skill = "reading" | "listening" | "writing" | "speaking";

export default function DoTestAttemptPage() {
  const { skill, attemptId } = useParams() as {
    skill: Skill;
    attemptId: string;
  };
  const attempt = useAttemptStore((s) => s.byId[attemptId]);
  const setAttempt = useAttemptStore(s => s.setAttempt);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setError(null);
    if (attempt || (skill !== "reading" && skill !== "listening")) return;
    let cancelled = false;
    getAttemptDetail(attemptId).then(response => {
      if (cancelled) return;
      const data = response.data?.data;
      if (!data?.paper) throw new Error("Snapshot missing");
      setAttempt({ ...data, attemptId, durationSec: data.durationSec ?? data.paper.durationMin * 60, timeLeft: data.timeLeftSec ?? data.timeLeft });
    }).catch(() => { if (!cancelled) setError("Could not restore this attempt. Please return to history and reopen it."); });
    return () => { cancelled = true; };
  }, [attempt, attemptId, skill, setAttempt]);

  if (skill === "speaking") return <SpeakingScreen key={attemptId} attemptId={attemptId} />;
  if (skill === "writing") return <WritingScreen key={attemptId} attemptId={attemptId} />;
  if (skill !== "reading" && skill !== "listening") {
    return (
      <div className="flex h-full items-center justify-center bg-[#F8FAFC] p-6">
        <div
          role="alert"
          className="duo-card w-full max-w-md p-6 text-center space-y-4"
        >
          <p className="text-base font-bold text-[#0F172A]">
            This test type is not available
          </p>
          <p className="text-sm text-[#475569]">
            Please return to Practice and select a Reading, Listening, Writing, or Speaking test.
          </p>
          <Link
            href="/practice"
            className="duo-btn-secondary inline-flex h-10 items-center justify-center px-5 text-sm"
          >
            Back to Practice
          </Link>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F8FAFC] p-6">
        <div
          role="alert"
          className="flex w-full max-w-md items-start gap-3 rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <p className="text-sm font-medium text-[#DC2626]">{error}</p>
        </div>
      </div>
    );
  }
  if (!attempt) {
    return <ScreenLoading />;
  }

  if (skill === "reading") return <ReadingScreen key={attemptId} attemptId={attemptId} />;
  return <ListeningScreen key={attemptId} attemptId={attemptId} />;
}
