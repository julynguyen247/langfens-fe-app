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

export async function callAi(
  cfg: AiConfig,
  _systemPrompt: string,
  userPrompt: string,
  context?: AutogenContext
): Promise<string> {
  if (!cfg.endpoint.trim()) {
    throw new Error("AI authoring service is not configured.");
  }

  const base = cfg.endpoint.replace(/\/+$/, "");
  const url =
    base.endsWith("/api-ai") || base.endsWith("/api")
      ? `${base}/v1/autogen/questions`
      : `${base}/api/v1/autogen/questions`;

  const token = typeof window !== "undefined" ? getToken() : null;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      type: context?.type ?? "MULTIPLE_CHOICE_SINGLE",
      skill: context?.skill ?? "READING",
      passage: context?.passage ?? userPrompt,
      count: context?.count ?? 1,
      difficulty: context?.difficulty ?? 3,
      extra_context: context?.extraContext ?? "",
    }),
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error("Your administrator session does not have permission to generate questions.");
    }
    if (res.status === 429) {
      throw new Error("Too many generation requests. Please wait a moment and try again.");
    }
    throw new Error(`Question generation failed (HTTP ${res.status}). Please try again.`);
  }
  const data = await res.json();
  return JSON.stringify(data.questions ?? []);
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
