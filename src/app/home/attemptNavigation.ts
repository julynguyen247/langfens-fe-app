// ====================================
// TYPES
// ====================================
import type { Attempt } from "./types";

export type AttemptWithStatus = Attempt & { status?: string };

const IN_PROGRESS_STATUSES = new Set(["IN_PROGRESS", "STARTED", "DOING"]);

// ====================================
// HELPER FUNCTIONS
// ====================================
export function isInProgressObjectiveAttempt(a: AttemptWithStatus): boolean {
  if (a.skill !== "Reading" && a.skill !== "Listening" && a.skill !== "Placement") return false;
  if (a.status) {
    return IN_PROGRESS_STATUSES.has(a.status.trim().toUpperCase());
  }
  return a.score === undefined;
}

export function buildAttemptUrl(a: AttemptWithStatus) {
  if (a.skill === "Placement") {
    return isInProgressObjectiveAttempt(a)
      ? `/placement/${a.id}`
      : `/placement/${a.id}/result`;
  }
  if (a.skill === "Writing") return `/attempts/${a.id}?source=writing`;
  if (a.skill === "Speaking") return `/attempts/${a.id}?source=speaking`;
  if (isInProgressObjectiveAttempt(a)) {
    return `/do-test/${a.skill.toLowerCase()}/${a.id}`;
  }
  return `/attempts/${a.id}?source=attempt`;
}
