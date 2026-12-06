import { getToken } from "@/utils/cookie";

export type AiProvider = "server-proxy";

export interface AiConfig {
  provider: AiProvider;
  endpoint: string;
  maxTokens: number;
}

export interface AutogenContext {
  type: string;
  skill: string;
  count: number;
  difficulty: number;
  passage?: string;
  extraContext?: string;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  provider: "server-proxy",
  endpoint:
    process.env.NEXT_PUBLIC_AI_SERVICE_URL ||
    (process.env.NEXT_PUBLIC_GATEWAY_URL
      ? `${process.env.NEXT_PUBLIC_GATEWAY_URL}/api-ai`
      : "/api-ai"),
  maxTokens: 4096,
};

export function isAiConfigured(cfg: AiConfig): boolean {
  return Boolean(cfg.endpoint.trim());
}

/**
 * Calls the real ai-service assistant endpoint (/v1/assistant/chat) instead of the
 * retired /v1/autogen/questions route (avoiding 404s). Supports structured JSON replies
 * for single-question drafting and degrades gracefully when AI is unavailable.
 */
export async function callAi(
  cfg: AiConfig,
  systemPrompt: string,
  userPrompt: string,
  context?: AutogenContext
): Promise<string> {
  if (!cfg.endpoint.trim()) {
    throw new Error("AI authoring service is not configured.");
  }

  const base = cfg.endpoint.replace(/\/+$/, "");
  const url =
    base.endsWith("/api-ai") || base.endsWith("/api")
      ? `${base}/v1/assistant/chat`
      : `${base}/api/v1/assistant/chat`;

  const token = typeof window !== "undefined" ? getToken() : null;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const promptEnvelope = [
    systemPrompt ? `Instructions:\n${systemPrompt}` : "",
    context
      ? `Target Type: ${context.type} | Skill: ${context.skill} | Count: ${context.count} | Difficulty: ${context.difficulty}`
      : "",
    userPrompt,
    "Return ONLY valid JSON matching the requested schema.",
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 1950);

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      message: promptEnvelope,
      mode: "tutor",
      page_context: {
        surface: "admin_author",
        entityId: context?.type,
      },
    }),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error("Your administrator session does not have permission to invoke AI authoring.");
    }
    if (res.status === 429) {
      throw new Error("Too many AI requests. Please wait a moment and try again.");
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error("AI service is currently degraded or offline. You can author manually or use AI Workbench.");
    }
    throw new Error(`AI request failed (HTTP ${res.status}). Use AI Workbench for full paper generation.`);
  }

  const data = await res.json();
  if (Array.isArray(data?.questions)) {
    return JSON.stringify(data.questions);
  }
  if (typeof data?.reply === "string") {
    return data.reply;
  }
  return JSON.stringify(data);
}

export function tryParseLlmJson(text: string): unknown[] | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  const tryParse = (s: string): unknown | null => {
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  };
  let parsed = tryParse(withoutFences);
  if (parsed == null) {
    const match = withoutFences.match(/(\[[\s\S]*\]|\{[\s\S]*\})/);
    if (match) parsed = tryParse(match[1]);
  }
  if (parsed == null) return null;
  return Array.isArray(parsed) ? parsed : [parsed];
}
