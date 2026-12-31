import type { RoleplaySessionSync } from "@/services/roleplay";

const OUTBOX_PREFIX = "langfens:roleplay-outbox:v1:";
export const ROLEPLAY_OUTBOX_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface OutboxEntry {
  snapshot: RoleplaySessionSync;
  updatedAtMs: number;
  expiresAtMs: number;
}

type OutboxMap = Record<string, OutboxEntry>;

function storageKey(userId: string): string {
  return `${OUTBOX_PREFIX}${userId.trim()}`;
}

function readMap(userId: string, nowMs = Date.now()): OutboxMap {
  if (typeof window === "undefined" || !userId.trim()) return {};
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OutboxEntry>;
    if (!parsed || typeof parsed !== "object") return {};
    const active: OutboxMap = {};
    let pruned = false;
    for (const [sid, entry] of Object.entries(parsed)) {
      if (
        entry &&
        typeof entry === "object" &&
        entry.snapshot &&
        typeof entry.expiresAtMs === "number" &&
        entry.expiresAtMs > nowMs &&
        entry.snapshot.expectedUserId === userId.trim()
      ) {
        active[sid] = entry;
      } else {
        pruned = true;
      }
    }
    if (pruned) {
      writeMap(userId, active);
    }
    return active;
  } catch {
    return {};
  }
}

function writeMap(userId: string, map: OutboxMap): void {
  if (typeof window === "undefined" || !userId.trim()) return;
  const key = storageKey(userId);
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(map));
    }
  } catch {
    // Ignore quota or private-browsing storage errors.
  }
}

/**
 * Enqueue or deduplicate a Roleplay session snapshot in the per-user localStorage outbox (D07).
 * Strictly scoped by userId, bounded by a 24h TTL, and rejects snapshots without expectedUserId.
 */
export function enqueueRoleplayOutbox(
  snapshot: RoleplaySessionSync,
  nowMs = Date.now()
): boolean {
  const userId = (snapshot.expectedUserId ?? "").trim();
  const sid = (snapshot.externalSessionId ?? "").trim();
  if (!userId || !sid) return false;

  const map = readMap(userId, nowMs);
  const existing = map[sid];
  const incomingTurns = Array.isArray(snapshot.turns) ? snapshot.turns.length : 0;
  const existingTurns = Array.isArray(existing?.snapshot?.turns)
    ? existing.snapshot.turns.length
    : 0;

  if (existing && existingTurns > incomingTurns) {
    // Never regress a newer snapshot with a stale older turn count.
    return false;
  }

  map[sid] = {
    snapshot: { ...snapshot, expectedUserId: userId },
    updatedAtMs: nowMs,
    expiresAtMs: nowMs + ROLEPLAY_OUTBOX_TTL_MS,
  };
  writeMap(userId, map);
  return true;
}

export function listRoleplayOutbox(
  userId: string,
  nowMs = Date.now()
): RoleplaySessionSync[] {
  const map = readMap(userId, nowMs);
  return Object.values(map)
    .sort((a, b) => a.updatedAtMs - b.updatedAtMs)
    .map((entry) => entry.snapshot);
}

export function removeRoleplayOutboxSession(
  userId: string,
  externalSessionId: string
): void {
  const uid = (userId ?? "").trim();
  const sid = (externalSessionId ?? "").trim();
  if (!uid || !sid) return;
  const map = readMap(uid);
  if (sid in map) {
    delete map[sid];
    writeMap(uid, map);
  }
}

export function clearRoleplayOutboxForUser(userId?: string | null): void {
  if (typeof window === "undefined") return;
  const uid = (userId ?? "").trim();
  if (!uid) return;
  try {
    window.localStorage.removeItem(storageKey(uid));
  } catch {
    // ignore
  }
}

/**
 * Explicitly removes every roleplay outbox entry across all user scopes.
 * Called on logout, account erasure, AI memory wipe, and session deletion.
 */
export function clearAllRoleplayOutboxes(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(OUTBOX_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}
