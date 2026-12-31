const ASSISTANT_STORAGE_PREFIX = "langfens:assistant:session";
const GENERATION_PREFIX = "langfens:assistant:session-generation";
export const ASSISTANT_SESSION_CLEARED_EVENT = "langfens:assistant:session-cleared";

export function assistantSessionKey(userId: string | null): string {
  return userId ? `${ASSISTANT_STORAGE_PREFIX}:${userId}` : ASSISTANT_STORAGE_PREFIX;
}

export function assistantSessionGenerationKey(userId: string | null): string {
  return userId ? `${GENERATION_PREFIX}:${userId}` : GENERATION_PREFIX;
}

export function readAssistantSessionGeneration(userId: string | null): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(assistantSessionGenerationKey(userId));
  } catch {
    return null;
  }
}

/**
 * Called only after the server confirms a memory wipe. The generation fence
 * invalidates pending writes in other tabs; the event resets mounted same-tab
 * consumers. Keep unrelated storage and other users' sessions untouched.
 */
export function clearAssistantSessionForUser(userId: string | null): boolean {
  if (typeof window === "undefined") return true;
  let cleared = true;
  const generation = `${Date.now()}-${Math.random()}`;
  for (const scope of new Set([userId, null])) {
    try {
      window.localStorage.setItem(assistantSessionGenerationKey(scope), generation);
    } catch {
      cleared = false;
    }
    try {
      window.localStorage.removeItem(assistantSessionKey(scope));
    } catch {
      cleared = false;
    }
    window.dispatchEvent(new CustomEvent(ASSISTANT_SESSION_CLEARED_EVENT, {
      detail: assistantSessionKey(scope),
    }));
  }
  return cleared;
}
