"use client";

import dynamic from "next/dynamic";
import React, { memo, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import ReadingToolbar, { ToolMode } from "@/components/ReadingToolbar";

const VocabularyExtractor = dynamic(
  () => import("@/components/VocabularyExtractor"),
  {
    ssr: false,
    loading: () => (
      <span className="inline-block px-2 py-1 text-xs font-medium text-[#64748B]">
        Vocab
      </span>
    ),
  }
);

export interface PassageHeadingSlot {
  slotNumber: string;
  anchorNum?: number;
  selectedKey: string;
  selectedText?: string;
  onAssignKey: (choiceKey: string) => void;
  onClickSlot: () => void;
  onClear: () => void;
}

export const HEADING_DRAG_MIME = "application/x-langfens-heading";

function PassageHeadingDropZone({ slot }: { slot: PassageHeadingSlot }) {
  const [dragOver, setDragOver] = useState(false);
  const filled = Boolean(slot.selectedKey);
  const num = slot.anchorNum ?? slot.slotNumber;

  return (
    <div
      id={`q-${num}`}
      role="button"
      tabIndex={0}
      onClick={slot.onClickSlot}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          slot.onClickSlot();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const key =
          e.dataTransfer.getData(HEADING_DRAG_MIME) ||
          e.dataTransfer.getData("text/plain");
        if (key) slot.onAssignKey(key);
      }}
      className={`mb-2.5 mt-5 first:mt-0 flex min-h-[42px] w-full scroll-mt-8 cursor-pointer items-center rounded-[14px] border-2 px-3 py-1.5 text-[13.5px] transition-all ${
        dragOver
          ? "justify-center border-[#1CB0F6] bg-[#EFF6FF] shadow-[0_3px_0_#38BDF8] ring-2 ring-[#1CB0F6]/20"
          : filled
            ? "justify-between border-[#1CB0F6] bg-[#EFF6FF] text-[#0F172A] shadow-[0_3px_0_#38BDF8]"
            : "justify-center border-dashed border-[#93C5FD] bg-[#F8FAFC] text-[#1D4ED8] hover:border-[#1CB0F6] hover:bg-[#F0F9FF]"
      }`}
    >
      {filled ? (
        <>
          <span className="flex min-w-0 items-start gap-2 text-left font-semibold leading-[22px] text-[#0F172A]">
            <span className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[#2563EB] px-0 pt-[1px] text-[11.5px] font-bold leading-none tabular-nums text-white">
              {slot.slotNumber}
            </span>
            <span className="break-words">{slot.selectedText || slot.selectedKey}</span>
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              slot.onClear();
            }}
            aria-label={`Clear heading ${slot.slotNumber}`}
            className="ml-2 inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border border-[#BFDBFE] bg-white text-[#64748B] transition-colors hover:border-[#38BDF8] hover:text-[#1D4ED8]"
          >
            <svg
              className="h-3 w-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.1}
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </>
      ) : (
        <span className="pt-[1px] text-[13px] font-bold leading-none tabular-nums text-[#1D4ED8]">
          {slot.slotNumber}
        </span>
      )}
    </div>
  );
}

interface PassageViewProps {
  passage: { title: string; content: string };
  imageUrl?: string;
  attemptId?: string;
  sectionId?: string;
  /** Controlled tool mode (when toolbar is docked outside PassageView) */
  activeMode?: ToolMode;
  onModeChange?: (mode: ToolMode) => void;
  hideToolbar?: boolean;
  hideLocalControls?: boolean;
  disableVocabularyExtractor?: boolean;
  fontSizeClass?: string;
  onNoteSaved?: () => void;
  /** Optional Matching Headings drop-slots mapped by paragraph letter ("A", "B", ...) */
  headingSlots?: Record<string, PassageHeadingSlot>;
}

const MODE_HINTS: Record<Exclude<ToolMode, null>, string> = {
  highlight: "Highlight mode — drag over text to highlight, click a highlight to remove it",
  notes: "Notes mode — select any passage text to attach a study note",
  vocabulary: "Lookup mode — double-click any word to see its definition",
};

function normalizeHeadingForCompare(raw: string): string {
  return raw
    .trim()
    .replace(/^\*+|\*+$/g, "")
    .trim()
    .replace(/^(?:Reading\s+)?(?:Passage|Part|Section)\s+\d+\s*[:–—-]\s*/i, "")
    .replace(/\s*[–—-]\s*Transcript$/i, "")
    .replace(/^\*+|\*+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const PassageView = memo(function PassageView({
  passage,
  imageUrl,
  attemptId,
  sectionId,
  activeMode: controlledMode,
  onModeChange: controlledModeChange,
  hideToolbar = false,
  hideLocalControls = false,
  disableVocabularyExtractor = false,
  fontSizeClass: externalFontSizeClass,
  onNoteSaved,
  headingSlots,
}: PassageViewProps) {
  const [internalMode, setInternalMode] = useState<ToolMode>(null);
  const [localFontSize, setLocalFontSize] = useState<"normal" | "large" | "xlarge">("normal");

  const activeMode = controlledMode !== undefined ? controlledMode : internalMode;
  const setActiveMode = controlledModeChange ?? setInternalMode;

  const title = useMemo(
    () => passage.title.replace(/\\n/g, " ").replace(/^#+\s*/, "").trim(),
    [passage.title]
  );

  const content = useMemo(() => {
    const markdown = passage.content.replace(/\\n/g, "\n").trim();
    const heading = markdown.match(/^#{1,6}\s+([^\n]+)\n+/);
    const normalizedTitle = normalizeHeadingForCompare(title);
    const normalizedHeading = heading ? normalizeHeadingForCompare(heading[1]) : "";
    const stripped =
      heading && normalizedHeading && normalizedHeading === normalizedTitle
        ? markdown.slice(heading[0].length)
        : markdown;
    // Merge standalone "### Paragraph A\nText" / "### Paragraph 1\nText" / "### A\nText" into inline "[A] Text" / "[1] Text"
    return stripped.replace(
      /(^|\n)#{1,4}\s+(?:Paragraph\s+([A-Z]|\d+)|([A-Z]))\.?\s*\n+(?=\S)/gi,
      (_, lead: string, pKey?: string, bareLetter?: string) =>
        `${lead}[${(pKey ?? bareLetter ?? "").toUpperCase()}] `
    );
  }, [passage.content, title]);

  const effectiveFontSizeClass =
    externalFontSizeClass ??
    {
      normal: "text-[15px]",
      large: "text-[16.5px]",
      xlarge: "text-[18px]",
    }[localFontSize];

  const contentComponents = useMemo(() => {
    const renderSlot = (letter?: string) => {
      if (!letter || !headingSlots) return null;
      const slot = headingSlots[letter.toUpperCase()];
      return slot ? <PassageHeadingDropZone slot={slot} /> : null;
    };

    return {
      p: ({ node, children, ...props }: any) => {
        const arr = React.Children.toArray(children);
        const [first, ...remaining] = arr;

        // Match "[A] text..." or "[1] text..."
        const bracketMatch =
          typeof first === "string" ? first.match(/^\s*\[([A-Z]|\d+)\]\s*/) : null;
        if (bracketMatch) {
          const letter = bracketMatch[1];
          const restContent = (first as string).slice(bracketMatch[0].length);
          const slotEl = renderSlot(letter);
          return (
            <div className={slotEl ? "mb-4 mt-5 first:mt-0" : "my-4 first:mt-0"} {...props}>
              {slotEl}
              <p className="font-sans text-[1em] leading-[26px] text-[#1E293B] text-left">
                <strong className="mr-1.5 font-bold text-[#0F172A]">{letter}.</strong>
                {restContent}
                {remaining}
              </p>
            </div>
          );
        }

        // Match "**A.** ..." or "**Paragraph A**" inline strong prefix
        const isStrongEl =
          React.isValidElement<{ children?: React.ReactNode }>(first) &&
          (first.type === "strong" || node?.children?.[0]?.tagName === "strong");
        if (isStrongEl) {
          const strongText = React.Children.toArray(first.props.children)
            .map((c) => (typeof c === "string" ? c : ""))
            .join("")
            .trim();
          const strongLetter = strongText.match(/^(?:Paragraph\s+([A-Z]|\d+)|([A-Z]))\.?$/i);
          const strongKey = strongLetter?.[1] ?? strongLetter?.[2];
          if (strongKey) {
            const slotEl = renderSlot(strongKey);
            const trimmedRemaining =
              typeof remaining[0] === "string"
                ? [remaining[0].replace(/^\s+/, ""), ...remaining.slice(1)]
                : remaining;
            const normalizedPrefix = /^[A-Z]\.?$/i.test(strongText)
              ? `${strongKey.toUpperCase()}.`
              : strongText;
            return (
              <div className={slotEl ? "mb-4 mt-5 first:mt-0" : "my-4 first:mt-0"} {...props}>
                {slotEl}
                <p className="font-sans text-[1em] leading-[26px] text-[#1E293B] text-left">
                  <strong className="mr-1.5 font-bold text-[#0F172A]">{normalizedPrefix}</strong>
                  {trimmedRemaining}
                </p>
              </div>
            );
          }
        }

        return (
          <p
            className="font-sans text-[1em] leading-[26px] text-[#1E293B] my-4 first:mt-0 text-left"
            {...props}
          >
            {children}
          </p>
        );
      },
      img: ({ node, src, alt, ...props }: any) => (
        <figure className="my-6">
          <img
            src={src}
            alt={alt || ""}
            className="mx-auto block h-auto max-h-[380px] max-w-full rounded-[14px] border-2 border-[#E2E8F0]"
            {...props}
          />
          {alt && (
            <figcaption className="mt-2 text-center text-xs italic text-[#64748B]">
              {alt}
            </figcaption>
          )}
        </figure>
      ),
      h1: ({ node, ...props }: any) => (
        <h1
          className="mt-1 mb-5 text-center font-sans text-[1.25em] font-bold leading-snug text-[#0F172A]"
          {...props}
        />
      ),
      h2: ({ node, ...props }: any) => (
        <h2
          className="mt-6 mb-3 font-sans text-[1.12em] font-bold text-[#0F172A]"
          {...props}
        />
      ),
      h3: ({ node, children, ...props }: any) => {
        const text = React.Children.toArray(children)
          .map((c) => (typeof c === "string" ? c : ""))
          .join("")
          .trim();
        const paraMatch = text.match(/^(?:Paragraph|Section)\s+([A-Z0-9]+)$/i);
        if (paraMatch) {
          const letter = paraMatch[1];
          return (
            <div className="mt-5 mb-1.5 first:mt-0" {...props}>
              {renderSlot(letter)}
              <span className="font-sans text-[1em] font-bold text-[#0F172A]">
                {letter.length === 1 ? `${letter}.` : text}
              </span>
            </div>
          );
        }
        return (
          <h3 className="mt-5 mb-2 font-sans text-[1.05em] font-bold text-[#0F172A]" {...props}>
            {children}
          </h3>
        );
      },
      strong: ({ node, ...props }: any) => (
        <strong className="font-bold text-[#0F172A]" {...props} />
      ),
      em: ({ node, ...props }: any) => (
        <em className="italic text-[#334155]" {...props} />
      ),
      hr: ({ node, ...props }: any) => <hr className="my-5 border-[#E2E8F0]" {...props} />,
      ul: ({ node, ...props }: any) => (
        <ul className="my-4 list-disc space-y-1.5 pl-6 font-sans text-[1em] leading-[26px]" {...props} />
      ),
      ol: ({ node, ...props }: any) => (
        <ol className="my-4 list-decimal space-y-1.5 pl-6 font-sans text-[1em] leading-[26px]" {...props} />
      ),
      li: ({ node, ...props }: any) => <li className="text-[#1E293B]" {...props} />,
      blockquote: ({ node, ...props }: any) => (
        <blockquote className="my-4 rounded-r-[12px] border-l-4 border-[#1CB0F6] bg-[#EFF6FF]/50 py-2.5 px-4 text-[#334155]" {...props} />
      ),
      table: ({ node, ...props }: any) => (
        <div className="my-5 overflow-x-auto rounded-[14px] border-2 border-[#CBD5E1]">
          <table className="min-w-full border-collapse" {...props} />
        </div>
      ),
      th: ({ node, ...props }: any) => (
        <th className="border-b border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-left text-xs font-bold text-[#334155]" {...props} />
      ),
      td: ({ node, ...props }: any) => (
        <td className="border-b border-[#E2E8F0] px-3.5 py-2 text-sm text-[#334155]" {...props} />
      ),
    };
  }, [headingSlots]);

  const createHighlightMark = () => {
    const mark = document.createElement("mark");
    mark.className = "cursor-pointer rounded-[3px] bg-[#FEF08A] px-[2px] text-[#0F172A]";
    mark.title = "Click to remove highlight";
    return mark;
  };

  const unHighlight = (element: HTMLElement) => {
    const parent = element.parentNode;
    if (parent) {
      const textNode = document.createTextNode(element.textContent || "");
      parent.replaceChild(textNode, element);
      parent.normalize();
    }
  };

  const highlightAcrossNodes = (range: Range, container: HTMLElement) => {
    const startContainer = range.startContainer;
    const startOffset = range.startOffset;
    const endContainer = range.endContainer;
    const endOffset = range.endOffset;

    const root =
      range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentNode ?? container
        : range.commonAncestorContainer;
    const walkRoot = container.contains(root) ? root : container;

    const walker = document.createTreeWalker(walkRoot, NodeFilter.SHOW_TEXT);
    const segments: Array<{ node: Text; start: number; end: number }> = [];

    let current = walker.nextNode();
    while (current) {
      const textNode = current as Text;
      current = walker.nextNode();

      if (!textNode.nodeValue || !textNode.parentElement) continue;
      if (textNode.parentElement.closest('mark, button, [role="button"]')) continue;
      if (
        textNode !== startContainer &&
        range.comparePoint(textNode, textNode.length) < 0
      ) {
        continue;
      }
      if (textNode !== endContainer && range.comparePoint(textNode, 0) > 0) {
        continue;
      }

      const start = textNode === startContainer ? startOffset : 0;
      const end = textNode === endContainer ? endOffset : textNode.length;
      if (end <= start) continue;
      if (!textNode.nodeValue.slice(start, end).trim()) continue;

      segments.push({ node: textNode, start, end });
    }

    for (const seg of segments) {
      const subRange = document.createRange();
      subRange.setStart(seg.node, seg.start);
      subRange.setEnd(seg.node, seg.end);
      subRange.surroundContents(createHighlightMark());
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLElement>) => {
    const targetMark = (e.target as HTMLElement | null)?.closest("mark");

    if (activeMode !== "highlight") {
      // ponytail: never strip highlights during Lookup (vocabulary) or Notes mode, or when selecting/double-clicking text
      if (activeMode === null && targetMark instanceof HTMLElement && e.detail === 1) {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) {
          unHighlight(targetMark);
        }
      }
      return;
    }

    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      const range = selection.getRangeAt(0);
      const container = e.currentTarget;
      const sameTextNode =
        range.startContainer === range.endContainer &&
        range.startContainer.nodeType === Node.TEXT_NODE;

      try {
        if (sameTextNode) {
          const parentEl = range.startContainer.parentElement;
          if (!parentEl?.closest('mark, button, [role="button"]')) {
            range.surroundContents(createHighlightMark());
          }
        } else {
          highlightAcrossNodes(range, container);
        }
      } catch {
        try {
          highlightAcrossNodes(range, container);
        } catch {
          // Ignore unhighlightable selections
        }
      } finally {
        selection.removeAllRanges();
      }
      return;
    }

    if (targetMark instanceof HTMLElement) {
      unHighlight(targetMark);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white sm:flex-row">
      {!hideToolbar && (
        <ReadingToolbar
          activeMode={activeMode}
          onModeChange={setActiveMode}
          onNoteSaved={onNoteSaved}
          attemptId={attemptId}
          sectionId={sectionId}
        />
      )}

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Local controls header (standalone mode only, e.g. AttemptReview / Placement) */}
        {!hideLocalControls && (
          <div className="sticky top-0 z-10 flex h-11 shrink-0 items-center justify-between gap-2 border-b-2 border-[#E2E8F0] bg-white px-5">
            <h2 className="min-w-0 flex-1 truncate font-sans text-sm font-bold text-[#0F172A]">
              {title}
            </h2>
            <div className="flex shrink-0 items-center gap-2">
              <div className="inline-flex h-8 items-center rounded-[10px] border-2 border-[#E2E8F0] bg-[#F8FAFC] p-0.5 shadow-[0_2px_0_#E2E8F0]">
                <button
                  type="button"
                  onClick={() =>
                    setLocalFontSize((s) =>
                      s === "xlarge" ? "large" : "normal"
                    )
                  }
                  disabled={localFontSize === "normal"}
                  className="inline-flex h-6 items-center justify-center rounded-[6px] px-2 text-xs font-bold text-[#334155] transition-colors hover:bg-white hover:text-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
                  aria-label="Decrease font size"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLocalFontSize((s) =>
                      s === "normal" ? "large" : "xlarge"
                    )
                  }
                  disabled={localFontSize === "xlarge"}
                  className="inline-flex h-6 items-center justify-center rounded-[6px] px-2 text-xs font-bold text-[#334155] transition-colors hover:bg-white hover:text-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:opacity-100"
                  aria-label="Increase font size"
                >
                  A+
                </button>
              </div>
              {!disableVocabularyExtractor && <VocabularyExtractor passageText={content} />}
            </div>
          </div>
        )}

        {/* Active reading tool banner */}
        {activeMode && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#93C5FD] bg-[#EFF6FF] px-4 py-2 text-xs font-bold text-[#1D4ED8] sm:px-6">
            <span>{MODE_HINTS[activeMode]}</span>
            <button
              type="button"
              onClick={() => setActiveMode(null)}
              className="shrink-0 rounded-[10px] border-2 border-[#93C5FD] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8] shadow-[0_2px_0_#BFDBFE] transition-all hover:border-[#1CB0F6] hover:bg-[#F0F9FF] active:translate-y-[1px] active:shadow-none"
            >
              Done (Esc)
            </button>
          </div>
        )}

        {/* Passage Scroll Container with visible slim 5px scrollbar */}
        <div
          className={`exam-scroll flex-1 w-full overflow-y-auto overscroll-contain scroll-smooth px-6 pt-7 pb-20 sm:px-9 sm:pt-7 focus:outline-none focus-visible:outline-none ${effectiveFontSizeClass} ${
            activeMode === "highlight" ? "cursor-text select-text" : ""
          }`}
        >
          <div className="mx-auto max-w-[680px]">
            {hideLocalControls && title && (
              <h2 className="mb-6 text-center text-[19px] font-bold tracking-[-0.015em] leading-[1.35] text-[#0F172A]">
                {title}
              </h2>
            )}

            {imageUrl && (
              <figure className="mb-6">
                <img
                  src={imageUrl}
                  alt={title}
                  className="mx-auto h-auto max-h-[420px] max-w-full rounded-[14px] border-2 border-[#E2E8F0] object-contain"
                />
              </figure>
            )}

            <article className="prose-passage" data-reading-passage onMouseUp={handleMouseUp}>
              <ReactMarkdown components={contentComponents} remarkPlugins={[remarkGfm]}>
                {content}
              </ReactMarkdown>
            </article>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white via-white/80 to-transparent"
        />
      </div>
    </div>
  );
});

export default PassageView;
