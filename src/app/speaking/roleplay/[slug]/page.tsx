"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChatInterface } from "../components/ChatInterface";
import { useRoleplaySession } from "@/hooks/useRoleplaySession";
import { RoleplayScenario } from "@/types/speaking";
import { MOCK_SCENARIOS } from "../mockData";
import { cn } from "@/lib/utils";

export default function RoleplaySessionPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  // Find the scenario by slug
  const [scenario, setScenario] = useState<RoleplayScenario | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    // Find scenario from mock data (in production, fetch from API)
    const found = MOCK_SCENARIOS.find((s: RoleplayScenario) => s.slug === slug);
    if (found) {
      setScenario(found);
    }
    setIsLoading(false);
  }, [slug]);

  const {
    messages,
    isLoading: isSessionLoading,
    isSessionEnded,
    sendMessage,
    turnCount,
  } = useRoleplaySession({
    scenario: scenario!,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="animate-spin rounded-full h-8 w-8 border-[3px] border-blue-200 border-t-blue-600" />
      </div>
    );
  }

  if (!scenario) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center rounded-[2rem] border-[3px] border-[var(--border)] bg-white p-8">
          <h2 className="text-xl font-semibold text-slate-900 mb-2">
            Scenario not found
          </h2>
          <button
            onClick={() => router.push("/speaking/roleplay")}
            className="text-blue-600 hover:text-blue-700 font-medium"
          >
            Back to scenarios
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Header */}
      <div className="bg-white border-b-[2px] border-[var(--border)] shrink-0">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push("/speaking/roleplay")}
                className="p-2 hover:bg-slate-100 border-[2px] border-transparent hover:border-[var(--border)] rounded-xl transition-colors"
              >
                <svg
                  className="w-5 h-5 text-slate-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
              </button>
              <div>
                <h1 className="text-lg font-semibold text-slate-900">
                  {scenario.title}
                </h1>
                <p className="text-sm text-slate-500">
                  Turn {turnCount} of {scenario.turn_count_target}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded-full border-[2px]",
                  scenario.difficulty === "BAND_5" && "bg-blue-50 text-blue-600 border-blue-200",
                  scenario.difficulty === "BAND_6" && "bg-blue-100 text-blue-700 border-blue-300",
                  scenario.difficulty === "BAND_7" && "bg-sky-50 text-sky-700 border-sky-200",
                  scenario.difficulty === "BAND_8" && "bg-slate-100 text-slate-800 border-slate-300"
                )}
              >
                {scenario.difficulty.replace("_", " ")}
              </span>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-3">
            <div className="h-2 bg-slate-100 border border-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] transition-all duration-300"
                style={{
                  width: `${Math.min(
                    (turnCount / scenario.turn_count_target) * 100,
                    100
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Scenario info */}
      <div className="bg-[#EFF6FF] border-b-[2px] border-blue-200 shrink-0">
        <div className="max-w-3xl mx-auto px-4 py-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-100 border-[2px] border-blue-200 flex items-center justify-center shrink-0">
              <svg
                className="w-4 h-4 text-blue-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <div className="text-sm">
              <p className="text-slate-700">
                <span className="font-medium">Your role:</span> {scenario.user_role}
              </p>
              <p className="text-slate-700 mt-1">
                <span className="font-medium">AI role:</span> {scenario.agent_role}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Chat interface */}
      <div className="flex-1 max-w-3xl mx-auto w-full my-4 rounded-[2rem] border-[3px] border-[var(--border)] bg-white overflow-hidden">
        <ChatInterface
          messages={messages}
          onSendMessage={sendMessage}
          onRecordingChange={setIsRecording}
          isRecording={isRecording}
          disabled={isSessionLoading}
        />
      </div>

      {/* Session ended modal */}
      {isSessionEnded && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-[2rem] border-[3px] border-[var(--border)] max-w-md w-full p-6">
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border-[2px] border-emerald-200 flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-8 h-8 text-emerald-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-slate-900 mb-2">
                Session Complete!
              </h2>
              <p className="text-slate-600">
                Great job completing this roleplay scenario. You had{" "}
                {turnCount} turns.
              </p>
            </div>

            <div className="space-y-3 mb-6">
              <h3 className="font-medium text-slate-900">Target Vocabulary:</h3>
              <div className="flex flex-wrap gap-2">
                {scenario.target_vocabulary.map((word) => (
                  <span
                    key={word}
                    className="px-3 py-1 bg-blue-50 text-blue-700 border-[2px] border-blue-200 text-sm rounded-full"
                  >
                    {word}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => router.push("/speaking/roleplay")}
                className="flex-1 px-4 py-2.5 bg-slate-100 border-[2px] border-slate-200 text-slate-700 font-medium rounded-xl hover:bg-slate-200 transition-colors"
              >
                Back to Scenarios
              </button>
              <button className="flex-1 px-4 py-2.5 bg-[#2563EB] border-[2px] border-[#1D4ED8] text-white font-medium rounded-xl hover:bg-[#1D4ED8] transition-colors">
                View Feedback
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
