import { isAxiosError } from "axios";
import { apisAi } from "@/utils/api.customize";
import { getToken } from "@/utils/cookie";

export type AssistantMode =
  | "tutor"
  | "roleplay"
  | "ielts_mock"
  | "pronunciation_bridge";

export type PageContextEnvelope = {
  surface: string;
  entityId?: string | null;
  itemId?: string | null;
};

export type AssistantCitation = {
  id: string | number;
  score: number;
  excerpt: string;
};

export type PendingAction = {
  action_id: string;
  tool_name: string;
  args: Record<string, unknown>;
  expires_at: number;
  confirmation_token: string;
  requires_confirmation: boolean;
};

export type AssistantToolResult = {
  tool_name?: string;
  error?: string;
  result?: Record<string, unknown>;
};

export function getToolResultError(tr: AssistantToolResult): string | null {
  const name = typeof tr.tool_name === "string" ? tr.tool_name.trim() : "";
  if (typeof tr.error === "string" && tr.error.trim()) {
    return tr.error.trim();
  }
  const resObj = tr.result;
  if (resObj && typeof resObj.error === "string" && resObj.error.trim()) {
    return resObj.error.trim();
  }
  if (!name) {
    return "Tool call did not specify a valid tool.";
  }
  if (resObj && (resObj.created === false || resObj.updated === false)) {
    return "Action could not be completed.";
  }
  return null;
}

export type AssistantChatRequest = {
  message: string;
  mode?: AssistantMode;
  session_id?: string | null;
  page_context?: PageContextEnvelope | null;
};

export type AssistantChatResponse = {
  session_id: string;
  mode: AssistantMode | string;
  reply: string;
  abstained: boolean;
  citations: AssistantCitation[];
  tool_results: AssistantToolResult[];
  pending_action?: PendingAction | null;
  memory_facts_count: number;
};

export type LearnerMemoryFact = {
  id: string;
  user_id?: string;
  skill: string;
  topic: string;
  fact_type: string;
  canonical_key: string;
  summary: string;
  status: "OBSERVED" | "RECURRING" | "RESOLVED_SKILL";
  observation_count: number;
  last_seen_at?: string;
};

export async function sendAssistantMessage(
  payload: AssistantChatRequest,
  signal?: AbortSignal
): Promise<AssistantChatResponse> {
  const res = await apisAi.post<AssistantChatResponse>(
    "/v1/assistant/chat",
    payload,
    { signal }
  );
  return res.data;
}

export async function confirmAssistantAction(
  confirmationToken: string,
  signal?: AbortSignal
): Promise<AssistantToolResult> {
  const res = await apisAi.post<AssistantToolResult>(
    "/v1/assistant/confirm",
    { confirmation_token: confirmationToken },
    { signal }
  );
  return res.data;
}

export async function listAssistantMemory(params?: {
  skill?: string;
  status_filter?: string;
  signal?: AbortSignal;
}): Promise<{ facts: LearnerMemoryFact[]; total: number }> {
  const res = await apisAi.get<{ facts: LearnerMemoryFact[]; total: number }>(
    "/v1/assistant/memory",
    {
      params: {
        skill: params?.skill,
        status_filter: params?.status_filter,
      },
      signal: params?.signal,
    }
  );
  return res.data;
}

export async function patchAssistantMemory(
  factId: string,
  body: { status?: LearnerMemoryFact["status"]; summary?: string }
): Promise<LearnerMemoryFact> {
  const res = await apisAi.patch<LearnerMemoryFact>(
    `/v1/assistant/memory/${encodeURIComponent(factId)}`,
    body
  );
  return res.data;
}

export async function deleteAssistantMemoryFact(factId: string): Promise<void> {
  await apisAi.delete(`/v1/assistant/memory/${encodeURIComponent(factId)}`);
}

export async function wipeAssistantMemory(): Promise<Record<string, unknown>> {
  const res = await apisAi.delete<Record<string, unknown>>(
    "/v1/assistant/memory"
  );
  return res.data;
}

/**
 * Derive a PageContextEnvelope from the current Next.js route & search params.
 */
export function derivePageContextFromRoute(
  pathname: string,
  searchParams?: URLSearchParams | { get: (k: string) => string | null } | null
): PageContextEnvelope {
  const clean = (pathname || "/").split("?")[0];
  const segments = clean.split("/").filter(Boolean);

  if (segments[0] === "do-test" || segments[0] === "placement") {
    return {
      surface: "exam_in_progress",
      entityId: segments[segments.length - 1] ?? null,
    };
  }

  if (segments[0] === "attempts" && segments[1]) {
    return {
      surface: "attempt",
      entityId: segments[1],
      itemId: searchParams?.get("itemId") ?? searchParams?.get("questionId") ?? null,
    };
  }

  if (segments[0] === "error-review") {
    return {
      surface: "error_review",
      entityId: segments[1] ?? null,
      itemId: searchParams?.get("itemId") ?? null,
    };
  }

  if (segments[0] === "grammar") {
    return {
      surface: "grammar",
      entityId: segments[1] ?? null,
      itemId: searchParams?.get("topic") ?? null,
    };
  }

  if (segments[0] === "courses" && segments[1]) {
    return {
      surface: segments[2] === "learn" ? "course_learn" : "course",
      entityId: segments[1],
      itemId: searchParams?.get("lessonId") ?? null,
    };
  }

  if (segments[0] === "flashcards" && segments[1]) {
    return {
      surface: "flashcards",
      entityId: segments[1],
      itemId: searchParams?.get("cardId") ?? null,
    };
  }

  if (segments[0] === "speaking" && segments[1] === "read-aloud") {
    return {
      surface: "pronunciation_read_aloud",
      entityId: searchParams?.get("analysisId") ?? null,
    };
  }

  if (segments[0] === "speaking") {
    return {
      surface: "speaking",
      entityId: segments[1] ?? null,
    };
  }

  if (segments[0] === "writing") {
    return {
      surface: "writing",
      entityId: segments[1] ?? null,
    };
  }

  if (segments[0] === "assistant") {
    return { surface: "assistant" };
  }

  return {
    surface: segments.join("_") || "home",
  };
}

export function buildVoiceAssistantWsUrl(userId?: string): string {
  if (typeof window === "undefined") return "";

  const gw = (process.env.NEXT_PUBLIC_GATEWAY_URL || "").trim().replace(/\/$/, "");
  let baseWs = "";
  if (gw) {
    baseWs = gw.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
  } else {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    baseWs = `${proto}//${window.location.host}`;
  }

  const url = new URL(`${baseWs}/ws/assistant/voice`);
  const token = getToken();
  if (token) {
    url.searchParams.set("access_token", token);
  }
  if (userId) {
    url.searchParams.set("user_id", userId);
  }
  return url.toString();
}

export function isExamInProgressError(err: unknown): boolean {
  if (!isAxiosError(err)) return false;
  if (err.response?.status !== 403) return false;
  const data = err.response.data as Record<string, unknown> | undefined;
  const detail = String(data?.detail ?? data?.code ?? data?.message ?? "");
  return detail.toUpperCase().includes("EXAM_IN_PROGRESS");
}

export function isServiceDegradedError(err: unknown): boolean {
  if (!isAxiosError(err)) return false;
  const status = err.response?.status;
  if (!err.response) return true;
  return status === 503 || status === 502 || status === 504 || status === 429;
}

export function formatAssistantError(err: unknown): string {
  if (isExamInProgressError(err)) {
    return "AI Copilot is locked while an exam or placement attempt is in progress.";
  }
  if (isAxiosError(err)) {
    const status = err.response?.status;
    const data = err.response?.data as Record<string, unknown> | undefined;
    const detail = typeof data?.detail === "string" ? data.detail.trim() : "";
    if (status === 401) {
      return "Please sign in to use the AI Assistant.";
    }
    if (status === 429) {
      return "Too many requests right now. Please wait a moment and retry.";
    }
    if (status === 503 || status === 502 || status === 504 || !err.response) {
      return (
        detail ||
        "AI service is temporarily unavailable (503). No response was fabricated — please retry in a moment."
      );
    }
    if (detail) return detail;
  }
  if (err instanceof Error && err.message) return err.message;
  return "Assistant is temporarily unavailable. Please retry.";
}
