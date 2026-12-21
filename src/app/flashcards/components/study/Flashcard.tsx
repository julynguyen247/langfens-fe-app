"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";

type Card = {
  id: string;
  front: string;
  back: string;
  example?: string;
  hint?: string;
};

export default function Flashcard({
  card,
  flipped,
  onFlip,
}: {
  card: Card;
  flipped: boolean;
  onFlip: () => void;
}) {
  const [anim, setAnim] = useState(false);

  useEffect(() => {
    setAnim(true);
    const t = setTimeout(() => setAnim(false), 200);
    return () => clearTimeout(t);
  }, [card.id]);

  return (
    <div className="relative mx-auto w-full max-w-2xl">
      <div className="rounded-[20px] [transform-style:preserve-3d]">
        <div
          className="h-[370px] sm:h-[340px] w-full cursor-pointer select-none"
          style={{ perspective: "1200px", transformStyle: "preserve-3d" }}
          onClick={onFlip}
        >
          <div
            className={`relative h-full w-full transition-transform duration-[600ms] ${
              anim ? "ring-2 ring-[#7DD3FC] rounded-[20px]" : ""
            }`}
            style={{
              transformStyle: "preserve-3d",
              transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
            }}
          >
            {/* Front Face */}
            <div
              className="duo-card absolute inset-0 flex flex-col items-center justify-center gap-2.5 sm:gap-3 overflow-hidden p-4 sm:p-7 shadow-[0_5px_0_#E2E8F0]"
              style={{
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
                transform: "rotateY(0deg)",
              }}
            >
              <span className="shrink-0 inline-flex items-center rounded-full border-2 border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-1 text-xs font-bold tracking-wide text-[#1D4ED8]">
                {card.hint ? card.hint : "Term"}
              </span>

              <div className="w-full flex-1 min-h-0 overflow-y-auto flex flex-col text-center text-[#0F172A]">
                <div className="my-auto w-full space-y-2">
                  <ReactMarkdown
                    components={{
                      h1: ({ node: _node, ...props }) => (
                        <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight text-[#0F172A] break-words" {...props} />
                      ),
                      h2: ({ node: _node, ...props }) => (
                        <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-[#0F172A] break-words" {...props} />
                      ),
                      h3: ({ node: _node, ...props }) => (
                        <h3 className="text-xl sm:text-2xl font-bold leading-tight text-[#0F172A] break-words" {...props} />
                      ),
                      p: ({ node: _node, ...props }) => (
                        <p className="text-2xl sm:text-3xl font-extrabold leading-snug text-[#0F172A] break-words" {...props} />
                      ),
                      code: ({ node: _node, ...props }) => (
                        <code
                          className="inline-block align-middle rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 font-mono text-sm sm:text-base font-medium leading-snug tracking-normal text-[#475569]"
                          {...props}
                        />
                      ),
                    }}
                  >
                    {card.front}
                  </ReactMarkdown>
                </div>
              </div>

              <p className="shrink-0 text-xs font-semibold text-[#64748B]">
                Tap card to reveal answer
              </p>
            </div>

            {/* Back Face */}
            <div
              className="duo-card absolute inset-0 flex flex-col items-center justify-center gap-2.5 sm:gap-3 overflow-hidden p-4 sm:p-7 shadow-[0_5px_0_#E2E8F0]"
              style={{
                backfaceVisibility: "hidden",
                WebkitBackfaceVisibility: "hidden",
                transform: "rotateY(180deg)",
              }}
            >
              <span className="shrink-0 inline-flex items-center rounded-full border-2 border-[#86EFAC] bg-[#F0FDF4] px-3.5 py-1 text-xs font-bold tracking-wide text-[#15803D]">
                Definition
              </span>

              <div className="w-full flex-1 min-h-0 overflow-y-auto flex flex-col text-center text-[#0F172A]">
                <div className="my-auto w-full space-y-2">
                  <ReactMarkdown
                    components={{
                      h1: ({ node: _node, ...props }) => (
                        <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-[#0F172A] break-words" {...props} />
                      ),
                      h2: ({ node: _node, ...props }) => (
                        <h2 className="text-xl sm:text-2xl font-extrabold leading-tight text-[#0F172A] break-words" {...props} />
                      ),
                      h3: ({ node: _node, ...props }) => (
                        <h3 className="text-lg sm:text-xl font-bold leading-tight text-[#0F172A] break-words" {...props} />
                      ),
                      p: ({ node: _node, ...props }) => (
                        <p className="text-base sm:text-lg font-semibold leading-relaxed text-[#334155] break-words" {...props} />
                      ),
                      code: ({ node: _node, ...props }) => (
                        <code
                          className="inline-block rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-xs sm:text-sm font-medium text-[#475569]"
                          {...props}
                        />
                      ),
                    }}
                  >
                    {card.back}
                  </ReactMarkdown>
                </div>
              </div>

              {card.example && (
                <div className="w-full shrink-0 rounded-[14px] border-2 border-[#93C5FD] bg-[#EFF6FF] p-3 sm:p-3.5 text-sm text-[#1E293B] shadow-[0_3px_0_#DBEAFE]">
                  <span className="block text-xs font-extrabold uppercase tracking-wide text-[#1D4ED8] mb-0.5">
                    Example
                  </span>
                  <span className="italic whitespace-pre-line">&ldquo;{card.example}&rdquo;</span>
                </div>
              )}

              {card.hint && !card.example && (
                <div className="shrink-0 rounded-full border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1 text-xs font-bold text-[#64748B]">
                  {card.hint}
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFlip();
                }}
                className="duo-btn-secondary shrink-0 h-10 px-6 text-[13.5px]"
              >
                Flip Back
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
