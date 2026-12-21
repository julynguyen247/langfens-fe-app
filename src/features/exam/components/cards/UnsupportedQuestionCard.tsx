import React from "react";

export interface UnsupportedQuestionCardProps {
  backendType: string;
}

export function UnsupportedQuestionCard({ backendType }: UnsupportedQuestionCardProps) {
  return (
    <div
      data-testid="unsupported-question-card"
      className="my-2 rounded-[16px] border-2 border-[#BFDBFE] bg-[#EFF6FF] p-4 text-[#1E40AF] shadow-[0_3px_0_#DBEAFE]"
    >
      <div className="flex items-center gap-2.5 font-bold">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] border-2 border-[#93C5FD] bg-white text-[#2563EB]">
          <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        </span>
        <span>Unsupported question type: {backendType}</span>
      </div>
      <p className="mt-1.5 text-sm font-medium text-[#1D4ED8]">
        This question format is not supported by the test runner yet.
      </p>
    </div>
  );
}
