"use client";

import React, { useState } from "react";
import type { GenerationConfig, GenerationDomain, GenerationRequest } from "../types";

interface GenerationFormProps {
  config: GenerationConfig;
  onSubmit: (request: GenerationRequest) => Promise<void>;
  isLoading: boolean;
  disabled?: boolean;
}

const TOPIC_SUGGESTIONS = [
  "The Urban Heat Island",
  "Deep Sea Hydrothermal Vents",
  "The Svalbard Global Seed Vault",
  "Artificial Coral Reefs and Coastal Protection",
  "Ancient Agricultural Terracing in the Andes",
];

export function GenerationForm({
  config,
  onSubmit,
  isLoading,
  disabled = false,
}: GenerationFormProps) {
  const [domain, setDomain] = useState(config.defaultDomain);
  const { questionCount } = config.domainProfiles[domain];
  const [topic, setTopic] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setError("Please enter a topic or grammar focus.");
      return;
    }
    if (cleanTopic.length < 3) {
      setError("Topic must be at least 3 characters long.");
      return;
    }

    setError(null);
    try {
      await onSubmit({
        domain,
        topic: cleanTopic,
        questionCount,
      });
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to start generation job");
      }
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-6 shadow-xl shadow-slate-950/40">
      <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-800/80">
        <div className="w-10 h-10 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.75}
              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
            />
          </svg>
        </div>
        <div>
          <h2 className="text-lg font-semibold text-white tracking-tight">Launch IELTS Content Generation</h2>
          <p className="text-xs text-slate-400">
            Choose the exam format and enter a topic for the generation workflow.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-3 bg-red-950/50 border border-red-500/50 rounded-lg text-sm text-red-300 flex items-start gap-2">
            <svg className="w-5 h-5 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="generation-domain" className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
              Generation Domain
            </label>
            <select
              id="generation-domain"
              disabled={disabled || isLoading}
              value={domain}
              onChange={event => setDomain(event.target.value as GenerationDomain)}
              className="w-full bg-slate-800/80 border border-slate-700/80 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:ring-1 focus:ring-indigo-500"
            >
              {config.supportedDomains.map(value => {
                const profile = config.domainProfiles[value];
                return <option key={value} value={value}>{profile.label} — {profile.questionCount}Q</option>;
              })}
            </select>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">Target Question Scope</p>
            <p className="w-full bg-slate-800/80 border border-slate-700/80 rounded-lg px-3 py-2.5 text-sm text-white">
              {questionCount} Questions / {questionCount} Marks
            </p>
          </div>
        </div>

        {/* Topic Input */}
        <div>
          <label htmlFor="topic-input" className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
            {domain === "reading" ? "Academic Topic or Generation Instruction" : "Grammar Focus"} <span className="text-indigo-400">*</span>
          </label>
          <input
            id="topic-input"
            type="text"
            value={topic}
            maxLength={160}
            onChange={(e) => setTopic(e.target.value)}
            disabled={disabled || isLoading}
            placeholder={domain === "reading" ? "e.g. The Urban Heat Island" : "e.g. Hedging in academic writing"}
            className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
          />

          {/* Quick topic suggestion chips */}
          <div className="mt-2.5 flex items-center flex-wrap gap-1.5">
            <span className="text-[11px] text-slate-500 mr-1">Suggestions:</span>
            {(domain === "reading" ? TOPIC_SUGGESTIONS : ["Academic hedging", "Inverted conditionals", "Relative clauses"]).map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => setTopic(sug)}
                disabled={disabled || isLoading}
                className="text-[11px] bg-slate-800/90 hover:bg-slate-700/90 text-slate-300 px-2.5 py-1 rounded-md border border-slate-700/60 transition-colors"
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        <p className="text-sm text-slate-300">Server profile: {config.allowedProviders[0]?.label}</p>

        {/* Submit Action */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-800/80">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{config.mode === "mock" ? "Offline fixture mode" : "Native generation profile"}</span>
          </div>

          <button
            type="submit"
            disabled={disabled || isLoading || !topic.trim()}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg font-medium text-sm transition-all shadow-lg shadow-indigo-600/20 disabled:shadow-none cursor-pointer disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                <span>Launching Native Harness...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
                <span>Start Generation Job</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
