import axios, { AxiosError, AxiosInstance, AxiosRequestConfig } from "axios";
import { getToken as getCookieToken, setTokenCookie } from "./cookie";

type ServiceKey =
  | "auth"
  | "exam"
  | "attempt"
  | "vocabulary"
  | "speaking"
  | "ai"
  | "generation"
  | "writing"
  | "dictionary"
  | "gamification"
  | "analytics"
  | "notification"
  | "studyplan"
  | "course";

const GATEWAY_BASE = process.env.NEXT_PUBLIC_GATEWAY_URL || "";
const buildBase = (suffix: string) =>
  GATEWAY_BASE ? `${GATEWAY_BASE}${suffix}` : suffix;

const BASE_URL: Record<ServiceKey, string> = {
  auth: buildBase("/api-auth"),
  exam: buildBase("/api-exams"),
  attempt: buildBase("/api-attempts"),
  vocabulary: buildBase("/api-vocabulary"),
  speaking: buildBase("/api-speaking"),
  ai: buildBase("/api-ai"),
  generation: buildBase("/api-generation"),
  writing: buildBase("/api-writing"),
  dictionary: buildBase("/api-dictionary"),
  gamification: buildBase("/api-gamification"),
  analytics: buildBase("/api-analytics"),
  notification: buildBase("/api-notification"),
  studyplan: buildBase("/api-study-plan"),
  course: buildBase("/api-course"),
};

const DEFAULT_TIMEOUT_MS = 8_000;
const AUTH_REFRESH_TIMEOUT_MS = 8_000;
const SUBMIT_OR_INSIGHTS_TIMEOUT_MS = 30_000;
const UPLOAD_OR_VOCAB_AI_TIMEOUT_MS = 60_000;
const LONG_AI_TIMEOUT_MS = 90_000;
const GRADING_OR_GENERATION_TIMEOUT_MS = 120_000;

const SERVICE_DEFAULT_TIMEOUT: Record<ServiceKey, number> = {
  auth: DEFAULT_TIMEOUT_MS,
  exam: DEFAULT_TIMEOUT_MS,
  attempt: DEFAULT_TIMEOUT_MS,
  vocabulary: DEFAULT_TIMEOUT_MS,
  speaking: DEFAULT_TIMEOUT_MS,
  ai: LONG_AI_TIMEOUT_MS,
  generation: GRADING_OR_GENERATION_TIMEOUT_MS,
  writing: DEFAULT_TIMEOUT_MS,
  dictionary: DEFAULT_TIMEOUT_MS,
  gamification: DEFAULT_TIMEOUT_MS,
  analytics: DEFAULT_TIMEOUT_MS,
  notification: DEFAULT_TIMEOUT_MS,
  studyplan: DEFAULT_TIMEOUT_MS,
  course: DEFAULT_TIMEOUT_MS,
};

export function resolveRequestTimeout(service: ServiceKey, url?: string): number {
  const path = (url ?? "").toLowerCase();

  if (service === "generation") {
    return GRADING_OR_GENERATION_TIMEOUT_MS;
  }

  if (service === "ai") {
    if (path.includes("/scenarios")) return 10_000;
    if (path.includes("/batch-explain")) return GRADING_OR_GENERATION_TIMEOUT_MS;
    return LONG_AI_TIMEOUT_MS;
  }

  if (service === "writing") {
    if (path.includes("/writing/grade")) return GRADING_OR_GENERATION_TIMEOUT_MS;
    return DEFAULT_TIMEOUT_MS;
  }

  if (service === "speaking") {
    if (path.includes("/speaking/grade")) return GRADING_OR_GENERATION_TIMEOUT_MS;
    if (path.includes("/speaking/transcript")) return LONG_AI_TIMEOUT_MS;
    if (path.includes("/upload/audio")) return UPLOAD_OR_VOCAB_AI_TIMEOUT_MS;
    return DEFAULT_TIMEOUT_MS;
  }

  if (service === "vocabulary") {
    if (path.includes("/vocabulary/enrich") || path.includes("/vocabulary/extract")) {
      return UPLOAD_OR_VOCAB_AI_TIMEOUT_MS;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  if (service === "attempt") {
    if (path.includes("/attempt/submit")) return SUBMIT_OR_INSIGHTS_TIMEOUT_MS;
    return DEFAULT_TIMEOUT_MS;
  }

  if (service === "analytics") {
    if (path.includes("/analytics/ai-insights")) return SUBMIT_OR_INSIGHTS_TIMEOUT_MS;
    return DEFAULT_TIMEOUT_MS;
  }

  return SERVICE_DEFAULT_TIMEOUT[service];
}

const getToken = () => getCookieToken();

const setToken = (t: string | null) => {
  setTokenCookie(t);
};

// Raw axios instance for refresh — no interceptors, prevents infinite loop
const rawAuthClient = axios.create({
  baseURL: BASE_URL.auth,
  timeout: AUTH_REFRESH_TIMEOUT_MS,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

// Mutex: only one refresh at a time, others wait for the same promise
let refreshPromise: Promise<string | null> | null = null;

function isPublicPathname(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/dictionary")
  );
}

export async function refreshAccessToken(opts?: {
  redirectOnFailure?: boolean;
}): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  const shouldRedirect = opts?.redirectOnFailure ?? true;

  refreshPromise = rawAuthClient
    .post("/auth/refresh")
    .then((r) => {
      const newToken: string | null =
        typeof r.data?.data === "string" && r.data.data.length > 0
          ? r.data.data
          : null;
      setTokenCookie(newToken);
      return newToken;
    })
    .catch(() => {
      setToken(null);
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem("access_token");
        } catch {
          // ignore storage errors
        }
        if (shouldRedirect && !isPublicPathname(window.location.pathname)) {
          window.location.href = "/auth/login";
        }
      }
      return null;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

const apis = Object.fromEntries(
  (Object.keys(BASE_URL) as (keyof typeof BASE_URL)[]).map((k) => {
    const defaultTimeout = SERVICE_DEFAULT_TIMEOUT[k];
    const api = axios.create({
      baseURL: BASE_URL[k],
      timeout: defaultTimeout,
      withCredentials: true,
      headers: { "Content-Type": "application/json" },
    });

    // Attach token and endpoint-aware timeout
    api.interceptors.request.use((config) => {
      const tok = getToken();
      if (tok) {
        config.headers = config.headers ?? {};
        (config.headers as Record<string, string>).Authorization = `Bearer ${tok}`;
      }
      if (!config.timeout || config.timeout === defaultTimeout) {
        config.timeout = resolveRequestTimeout(k, config.url);
      }
      return config;
    });

    // Auto refresh token on 401
    api.interceptors.response.use(
      (res) => res,
      async (err: AxiosError) => {
        const original = err.config as
          | (AxiosRequestConfig & { _retry?: boolean })
          | undefined;

        if (err.response?.status === 401 && original && !original._retry) {
          original._retry = true;
          const newToken = await refreshAccessToken({ redirectOnFailure: true });

          if (newToken) {
            original.headers = original.headers ?? {};
            (original.headers as Record<string, string>).Authorization = `Bearer ${newToken}`;
            return api.request(original);
          }
        }

        return Promise.reject(err);
      }
    );

    return [k, api];
  })
) as Record<ServiceKey, AxiosInstance>;

// Exports
export const apisAuth = apis.auth;
export const apisExam = apis.exam;
export const apisAttempt = apis.attempt;
export const apisVocabulary = apis.vocabulary;
export const apisSpeaking = apis.speaking;
export const apisAi = apis.ai;
export const apisWriting = apis.writing;
export const apisDictionary = apis.dictionary;
export const apisGamification = apis.gamification;
export const apisAnalytics = apis.analytics;
export const apisNotification = apis.notification;
export const apisStudyplan = apis.studyplan;
export const apisCourse = apis.course;
export const apisGeneration = apis.generation;
const api = apisAuth;
export default api;
