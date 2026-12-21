"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  confirmAssistantAction,
  derivePageContextFromRoute,
  formatAssistantError,
  getToolResultError,
  isExamInProgressError,
  isServiceDegradedError,
  sendAssistantMessage,
  type AssistantCitation,
  type AssistantToolResult,
  type PendingAction,
} from "@/services/assistant";
import { getToken } from "@/utils/cookie";
import { formatStudyReference, formatToolLabel } from "@/app/assistant/assistantFormat";

type DrawerMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  abstained?: boolean;
  citations?: AssistantCitation[];
  toolResults?: AssistantToolResult[];
  pendingAction?: PendingAction | null;
};

export type CopilotDrawerProps = {
  defaultOpen?: boolean;
  launcherLayout?: "floating" | "inline";
};

const HIDDEN_PREFIXES = ["/do-test", "/placement", "/auth", "/admin", "/assistant"];

const DRAWER_MARKDOWN_CLASS =
  "space-y-1.5 break-words [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_li]:my-0.5 [&_strong]:font-extrabold [&_code]:rounded [&_code]:bg-[#E2E8F0] [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-[0.9em] [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-[#0F172A] [&_pre]:p-2 [&_pre]:text-[#F8FAFC] [&_a]:text-[#2563EB] [&_a]:underline";

const SURFACE_LABELS: Record<string, string> = {
  home: "Home",
  error_review: "Error Review",
  flashcards: "Flashcards",
  course_learn: "Lesson",
  course: "Course",
  attempt: "Attempt Review",
  grammar: "Grammar",
  pronunciation_read_aloud: "Read-Aloud",
  speaking: "Speaking",
  writing: "Writing",
  analytics: "Progress",
  practice: "Practice",
};

const GENERIC_ROUTE_VERBS = new Set(["create", "new", "edit"]);

function formatSurfaceLabel(surface: string): string {
  const clean = surface.trim();
  if (!clean) return "Study Page";
  if (SURFACE_LABELS[clean]) return SURFACE_LABELS[clean];
  return clean
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word) =>
      word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : ""
    )
    .join(" ");
}

function hasLinkedItemContext(entityId?: string | null): boolean {
  const clean = entityId?.trim().toLowerCase();
  return Boolean(clean && !GENERIC_ROUTE_VERBS.has(clean));
}

function contextQuickPrompts(surface: string): string[] {
  switch (surface) {
    case "attempt":
      return [
        "Explain why I missed this question",
        "Summarize my weak patterns from this attempt",
      ];
    case "error_review":
      return [
        "Group my recurring grammar & vocab errors",
        "Give me a 5-minute drill for my top error",
      ];
    case "grammar":
      return [
        "Give 2 IELTS Band 7+ examples for this grammar rule",
        "Common Vietnamese L1 mistakes here?",
      ];
    case "course_learn":
      return [
        "Summarize the key takeaways of this lesson",
        "Quiz me on this lesson's concept",
      ];
    case "flashcards":
      return [
        "Show collocations and IELTS Band 7+ usage for this deck",
        "Create a mnemonic for difficult words",
      ];
    case "pronunciation_read_aloud":
      return [
        "Why do Vietnamese learners substitute /θ/ and /ð/?",
        "Suggest a targeted shadowing drill",
      ];
    default:
      return [
        "What should I focus on next for my target band?",
        "Look up my recent learning weaknesses",
      ];
  }
}

function CopilotDrawerInner({ defaultOpen = false, launcherLayout = "floating" }: CopilotDrawerProps) {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();

  const hidden =
    pathname === "/" ||
    HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  const pageContext = useMemo(
    () => derivePageContextFromRoute(pathname, searchParams),
    [pathname, searchParams]
  );

  const [open, setOpen] = useState(defaultOpen);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DrawerMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [degraded, setDegraded] = useState(false);
  const [examLocked, setExamLocked] = useState(false);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);

  const sendingRef = useRef(false);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const launcherBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevOpenRef = useRef<boolean>(defaultOpen);

  useEffect(() => {
    setExamLocked(false);
    setErrorMsg("");
    setDegraded(false);
  }, [pathname]);

  useEffect(() => {
    if (open && bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = bodyScrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    if (!open || hidden) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, hidden]);

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (hidden) return;
    if (!wasOpen && open) {
      if (examLocked) {
        closeBtnRef.current?.focus();
      } else {
        inputRef.current?.focus();
      }
    } else if (wasOpen && !open) {
      launcherBtnRef.current?.focus();
    }
  }, [open, hidden, examLocked]);

  if (hidden) return null;

  const isAuthenticated =
    typeof window !== "undefined" ? Boolean(getToken()) : true;

  async function submitText(text: string) {
    const clean = text.trim();
    if (!clean || sendingRef.current || examLocked) return;

    sendingRef.current = true;
    setLoading(true);
    setErrorMsg("");
    setDegraded(false);
    setLastFailedText(null);

    const userMsg: DrawerMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft("");

    try {
      const res = await sendAssistantMessage({
        message: clean,
        mode: "tutor",
        session_id: sessionId,
        page_context: pageContext,
      });
      setSessionId(res.session_id);
      const assistantMsg: DrawerMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: res.reply,
        abstained: res.abstained,
        citations: res.citations,
        toolResults: res.tool_results,
        pendingAction: res.pending_action ?? null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (isExamInProgressError(err)) {
        setExamLocked(true);
      } else if (isServiceDegradedError(err)) {
        setDegraded(true);
      }
      setErrorMsg(formatAssistantError(err));
      setLastFailedText(clean);
      setDraft(clean);
    } finally {
      sendingRef.current = false;
      setLoading(false);
    }
  }

  async function handleConfirmPending(
    messageId: string,
    pending: PendingAction
  ) {
    if (confirmingId) return;
    setConfirmingId(pending.action_id);
    setErrorMsg("");
    try {
      const res = await confirmAssistantAction(pending.confirmation_token);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                pendingAction: null,
                toolResults: [...(m.toolResults ?? []), res],
              }
            : m
        )
      );
    } catch (err) {
      if (isServiceDegradedError(err)) setDegraded(true);
      setErrorMsg(formatAssistantError(err));
    } finally {
      setConfirmingId(null);
    }
  }

  function handleDismissPending(messageId: string) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, pendingAction: null } : m
      )
    );
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitText(draft);
  }

  function handleNewChat() {
    setMessages([]);
    setSessionId(null);
    setErrorMsg("");
    setDegraded(false);
    setLastFailedText(null);
  }

  const quickPrompts = contextQuickPrompts(pageContext.surface);
  const surfaceLabel = formatSurfaceLabel(pageContext.surface);
  const showLinkedIndicator = hasLinkedItemContext(pageContext.entityId);

  return (
    <>
      {/* The launcher is inline on the deck editor and floating elsewhere. */}
      {!open && (
        <button
          ref={launcherBtnRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open AI Copilot Drawer"
          className={`${launcherLayout === "floating" ? "fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40" : "shrink-0"} inline-flex h-11 w-11 sm:h-auto sm:w-auto items-center justify-center gap-2 rounded-full border-2 border-[#1D4ED8] bg-[#2563EB] p-0 sm:px-4 sm:py-2.5 text-sm font-extrabold text-white shadow-[0_4px_0_#1E40AF] transition-all hover:bg-[#1D4ED8] active:translate-y-[2px] active:shadow-[0_2px_0_#1E40AF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2`}
        >
          <svg
            className="h-5 w-5 sm:h-4 sm:w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V18a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7Z" />
            <path d="M9 22h6" />
          </svg>
          <span className="hidden sm:inline">Copilot</span>
        </button>
      )}

      {/* Slide-over drawer */}
      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Contextual AI Copilot Drawer"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-full flex-col border-l-2 border-[#CBD5E1] bg-white shadow-2xl sm:w-[400px]"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b-2 border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#2563EB]"
              />
              <h2 className="truncate whitespace-nowrap text-sm font-extrabold text-[#0F172A]">
                Langfens Copilot
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Link
                href="/assistant"
                className="inline-flex h-9 items-center whitespace-nowrap rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#2563EB] hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
              >
                Full Studio
              </Link>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Copilot Drawer"
                className="inline-flex h-9 items-center whitespace-nowrap rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
              >
                Close
              </button>
            </div>
          </div>

          {/* Context sub-bar */}
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#EFF6FF]/60 px-3.5 py-2 sm:px-4 text-xs">
            <p className="min-w-0 truncate font-semibold text-[#1E3A8A]">
              <span>Studying: {surfaceLabel}</span>
              {showLinkedIndicator && (
                <span className="font-medium text-[#475569]">
                  {" "}· Linked to this item
                </span>
              )}
            </p>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                disabled={loading}
                className="shrink-0 whitespace-nowrap rounded-lg border border-[#BFDBFE] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:opacity-50"
              >
                New chat
              </button>
            )}
          </div>

          {/* Body */}
          <div ref={bodyScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {examLocked && (
              <div
                role="alert"
                className="rounded-[14px] border-2 border-[#FDA4AF] bg-[#FFF1F2] p-4 space-y-2 text-xs text-[#9F1239]"
              >
                <p className="font-extrabold uppercase tracking-wide">
                  403 · Exam In Progress Lock
                </p>
                <p className="font-medium leading-relaxed">
                  AI Copilot is disabled while an exam or placement attempt is
                  active. Submit and grade your attempt first to unlock item
                  explanations.
                </p>
              </div>
            )}

            {!isAuthenticated && !examLocked && (
              <div className="rounded-[14px] border-2 border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E] space-y-1.5">
                <p className="font-bold">Sign in required</p>
                <p>
                  Log in to ask context-aware questions about your attempts,
                  grammar rules, or flashcards.
                </p>
                <Link
                  href="/auth/login"
                  className="inline-block font-extrabold text-[#1D4ED8] underline"
                >
                  Sign in
                </Link>
              </div>
            )}

            {messages.length === 0 && !loading && !examLocked && (
              <div className="space-y-3 py-4">
                <p className="text-xs font-semibold text-[#475569]">
                  Ask Copilot about what you&apos;re studying on this screen:
                </p>
                <div className="flex flex-col gap-2">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={loading}
                      onClick={() => void submitText(prompt)}
                      className="rounded-[12px] border-2 border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left text-xs font-bold text-[#1E293B] transition-colors hover:border-[#93C5FD] hover:bg-[#EFF6FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-2 ${
                  msg.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-[14px] border-2 px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === "user"
                      ? "whitespace-pre-wrap border-[#1D4ED8] bg-[#2563EB] text-white"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <div className={DRAWER_MARKDOWN_CLASS}>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {msg.text}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    msg.text
                  )}
                  {msg.abstained && (
                    <p className="mt-1.5 text-[11px] font-bold text-[#B45309]">
                      Not enough verified study material to answer confidently.
                    </p>
                  )}
                </div>

                {(() => {
                  const refs = (msg.citations ?? [])
                    .map((c, idx) => ({ key: `${c.id}-${idx}`, ...formatStudyReference(c, 150) }))
                    .filter((r) => r.excerpt.length > 0);
                  if (refs.length === 0) return null;
                  return (
                    <details className="w-full rounded-[10px] border border-[#E2E8F0] bg-white text-[11px] text-[#475569]">
                      <summary className="cursor-pointer px-2.5 py-1.5 font-extrabold text-[#334155] select-none hover:text-[#1D4ED8]">
                        Study References ({refs.length})
                      </summary>
                      <ul className="space-y-1.5 border-t border-[#F1F5F9] px-2.5 py-2">
                        {refs.map((ref) => (
                          <li key={ref.key} className="leading-relaxed">
                            <span className="mr-1.5 inline-block rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#334155]">
                              {ref.category}
                            </span>
                            <span>{ref.excerpt}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  );
                })()}

                {msg.toolResults && msg.toolResults.length > 0 && (
                  <div className="w-full space-y-1.5">
                    {msg.toolResults.map((tr, idx) => {
                      const toolErr = getToolResultError(tr);
                      if (toolErr) {
                        return (
                          <div
                            key={`err-${tr.tool_name ?? "unknown"}-${idx}`}
                            role="status"
                            className="rounded-[10px] border border-[#FCD34D] bg-[#FFFBEB] p-2.5 text-[11px] text-[#92400E]"
                          >
                            <p className="font-bold">
                              Action could not be completed
                              {tr.tool_name?.trim()
                                ? ` (${formatToolLabel(tr.tool_name)})`
                                : ""}
                            </p>
                            <p>{toolErr}</p>
                          </div>
                        );
                      }
                      return (
                        <div
                          key={`${tr.tool_name}-${idx}`}
                          className="rounded-[10px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[11px] text-[#14532D]"
                        >
                          <p className="inline-flex items-center gap-1.5 font-bold">
                            <span aria-hidden="true" className="text-[#16A34A]">
                              ✓
                            </span>
                            {formatToolLabel(tr.tool_name)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {msg.pendingAction && (
                  <div className="w-full rounded-[12px] border-2 border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs space-y-2">
                    <p className="font-extrabold text-[#92400E]">
                      Confirm action: {formatToolLabel(msg.pendingAction.tool_name)}
                    </p>
                    <pre className="overflow-x-auto rounded bg-white p-2 text-[11px] text-[#334155]">
                      {JSON.stringify(msg.pendingAction.args, null, 2)}
                    </pre>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={confirmingId === msg.pendingAction.action_id}
                        onClick={() =>
                          void handleConfirmPending(msg.id, msg.pendingAction!)
                        }
                        className="rounded-[8px] border border-[#15803D] bg-[#16A34A] px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {confirmingId === msg.pendingAction.action_id
                          ? "Confirming…"
                          : "Confirm"}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(confirmingId)}
                        onClick={() => handleDismissPending(msg.id)}
                        className="rounded-[8px] border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-bold text-[#334155]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div
                role="status"
                className="rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#64748B]"
              >
                Thinking…
              </div>
            )}

            {errorMsg && !examLocked && (
              <div
                role="alert"
                className={`rounded-[12px] border-2 p-3 text-xs space-y-2 ${
                  degraded
                    ? "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
                    : "border-[#FDA4AF] bg-[#FFF1F2] text-[#B91C1C]"
                }`}
              >
                <p className="font-bold">
                  {degraded ? "Degraded AI Service" : "Request Failed"}
                </p>
                <p>{errorMsg}</p>
                {lastFailedText && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void submitText(lastFailedText)}
                    className="rounded-[8px] border border-current bg-white px-2.5 py-1 text-xs font-bold"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

          </div>

          {/* Input footer */}
          <form
            onSubmit={handleFormSubmit}
            className="flex gap-2 border-t-2 border-[#E2E8F0] bg-[#F8FAFC] p-3"
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={loading || examLocked}
              aria-label="Ask Copilot about this page"
              placeholder={
                examLocked
                  ? "Locked during active exam"
                  : "Ask Copilot about this page…"
              }
              className="duo-input h-10 flex-1 px-3 text-xs text-[#0F172A] placeholder:text-[#64748B] disabled:bg-[#F1F5F9]"
            />
            <button
              type="submit"
              disabled={loading || examLocked || !draft.trim()}
              className="duo-btn-primary h-10 px-4 text-xs disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export function CopilotDrawer(props: CopilotDrawerProps) {
  return (
    <Suspense fallback={null}>
      <CopilotDrawerInner {...props} />
    </Suspense>
  );
}

export default CopilotDrawer;
