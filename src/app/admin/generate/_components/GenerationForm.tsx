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

const GRAMMAR_SUGGESTIONS = [
  "Academic hedging",
  "Inverted conditionals",
  "Relative clauses",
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
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs">
      <div className="flex items-center gap-3.5 mb-6 pb-4 border-b border-slate-100">
        <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2563EB] shrink-0">
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.85}
              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
            />
          </svg>
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
            Launch IELTS Content Generation
          </h2>
          <p className="text-xs text-slate-500">
            Choose the exam format and enter a topic for the multi-agent authoring and verification workflow.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700 flex items-start gap-2">
            <svg className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="generation-domain" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              Generation Domain
            </label>
            <select
              id="generation-domain"
              disabled={disabled || isLoading}
              value={domain}
              onChange={(event) => setDomain(event.target.value as GenerationDomain)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20"
            >
              {config.supportedDomains.map((value) => {
                const profile = config.domainProfiles[value];
                return (
                  <option key={value} value={value}>
                    {profile.label} — {profile.questionCount}Q
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              Target Question Scope
            </p>
            <p className="w-full bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#1D4ED8]">
              {questionCount} Questions / {questionCount} Marks
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="topic-input" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
            {domain === "reading" ? "Academic Topic or Generation Instruction" : "Grammar Focus"}{" "}
            <span className="text-[#2563EB]">*</span>
          </label>
          <input
            id="topic-input"
            type="text"
            value={topic}
            maxLength={160}
            onChange={(e) => setTopic(e.target.value)}
            disabled={disabled || isLoading}
            placeholder={domain === "reading" ? "e.g. The Urban Heat Island" : "e.g. Hedging in academic writing"}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 transition-colors"
          />

          <div className="mt-2.5 flex items-center flex-wrap gap-1.5">
            <span className="text-xs font-semibold text-slate-400 mr-1">Suggestions:</span>
            {(domain === "reading" ? TOPIC_SUGGESTIONS : GRAMMAR_SUGGESTIONS).map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => setTopic(sug)}
                disabled={disabled || isLoading}
                className="text-xs font-medium bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1D4ED8] px-3 py-1 rounded-full border border-slate-200 hover:border-blue-200 transition-colors cursor-pointer"
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Server profile: <span className="font-semibold text-slate-700">{config.allowedProviders[0]?.label}</span>
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>{config.mode === "mock" ? "Offline fixture mode" : "Native generation profile"}</span>
          </div>

          <button
            type="submit"
            disabled={disabled || isLoading || !topic.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl font-bold text-sm transition-all shadow-md shadow-blue-600/20 disabled:shadow-none cursor-pointer disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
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
