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
    <div className="duo-card p-5 sm:p-6">
      <div className="flex items-center gap-3.5 mb-6 pb-4 border-b-2 border-[#E2E8F0]">
        <div className="w-11 h-11 rounded-[14px] bg-[#EFF6FF] border-2 border-[#93C5FD] shadow-[0_3px_0_#BFDBFE] flex items-center justify-center text-[#2563EB] shrink-0">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"
            />
          </svg>
        </div>
        <div>
          <h2 className="text-base font-bold text-[#0F172A]">
            Launch IELTS Content Generation
          </h2>
          <p className="text-xs text-[#64748B]">
            Choose the exam format and enter a topic for the multi-agent authoring and verification workflow.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div role="alert" className="p-3.5 bg-[#FFF1F2] border-2 border-[#FDA4AF] rounded-[14px] text-sm font-bold text-[#B91C1C] flex items-start gap-2">
            <svg className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="generation-domain" className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
              Generation Domain
            </label>
            <div className="relative">
              <select
                id="generation-domain"
                disabled={disabled || isLoading}
                value={domain}
                onChange={(event) => setDomain(event.target.value as GenerationDomain)}
                className="duo-input h-11 w-full appearance-none pl-3.5 pr-9 text-sm font-semibold text-[#0F172A] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100 disabled:cursor-not-allowed cursor-pointer"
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
              <svg
                className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#334155]">
              Target Question Scope
            </p>
            <p className="h-11 w-full flex items-center bg-[#EFF6FF] border-2 border-[#93C5FD] rounded-[14px] px-3.5 text-sm font-bold text-[#1D4ED8] tabular-nums">
              {questionCount} Questions / {questionCount} Marks
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="topic-input" className="block text-xs font-bold uppercase tracking-wider text-[#334155]">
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
            className="duo-input h-11 w-full px-3.5 text-sm font-medium text-[#0F172A] placeholder:text-[#64748B]"
          />

          <div className="pt-2 flex items-center flex-wrap gap-2">
            <span className="text-xs font-bold text-[#64748B] mr-1">Suggestions:</span>
            {(domain === "reading" ? TOPIC_SUGGESTIONS : GRAMMAR_SUGGESTIONS).map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => setTopic(sug)}
                disabled={disabled || isLoading}
                className="duo-chip h-8 text-xs font-bold text-[#334155] hover:text-[#1D4ED8] px-3 cursor-pointer disabled:opacity-100 disabled:shadow-none disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:border-[#E2E8F0]"
              >
                {sug}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#64748B]">
          Server profile: <span className="font-bold text-[#334155]">{config.allowedProviders[0]?.label}</span>
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t-2 border-[#E2E8F0]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#15803D]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#58CC02]" />
            <span>{config.mode === "mock" ? "Offline fixture mode" : "Native generation profile"}</span>
          </div>

          <button
            type="submit"
            disabled={disabled || isLoading || !topic.trim()}
            className="duo-btn-primary h-10 px-5 inline-flex items-center justify-center gap-2 text-sm cursor-pointer disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Launching Native Harness...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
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
