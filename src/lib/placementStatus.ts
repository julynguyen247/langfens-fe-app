/** Placement completion (submission) and a final grade are separate states.
 * A timed-out GRADED response may still have asynchronous skills pending. */
export function isProvisionalPlacementStatus(value: {
  status?: unknown;
  pendingSkills?: unknown;
} | null | undefined): boolean {
  if (!value) return false;
  return String(value.status ?? "").toUpperCase() === "SUBMITTED" ||
    (Array.isArray(value.pendingSkills) && value.pendingSkills.length > 0);
}

export function finalPlacementLevel(value: {
  status?: unknown;
  pendingSkills?: unknown;
  level?: unknown;
} | null | undefined): string | null {
  return !isProvisionalPlacementStatus(value) && typeof value?.level === "string" && value.level.trim()
    ? value.level
    : null;
}
