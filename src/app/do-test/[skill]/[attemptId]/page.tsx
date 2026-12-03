"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getAttemptDetail } from "@/services/attempts";
import { useAttemptStore } from "@/stores/useAttemptStore";

function ScreenLoading() {
  return (
    <div className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center gap-4">
      <div className="h-10 w-10 animate-spin rounded-full border-[4px] border-[var(--border)] border-t-[var(--primary)]" />
      <p className="text-sm text-[var(--text-muted)] font-bold" style={{ fontFamily: "var(--font-heading)" }}>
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

  if (error) return <p role="alert" className="p-6">{error}</p>;
  if (!attempt) {
    return <ScreenLoading />;
  }

  if (skill === "reading") return <ReadingScreen key={attemptId} attemptId={attemptId} />;
  if (skill === "listening") return <ListeningScreen key={attemptId} attemptId={attemptId} />;
  if (skill === "speaking") return <SpeakingScreen key={attemptId} attemptId={attemptId} />;
  if (skill === "writing") return <WritingScreen attemptId={attemptId} />;

  return <div className="p-6 text-[var(--text-muted)]">Unknown skill: {String(skill)}</div>;
}
