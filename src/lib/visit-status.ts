export type VisitStatus =
  "pending" | "confirmed" | "completed" | "declined" | "cancelled";

export type VisitActorRole = "landlord" | "renter";

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const TIME_ONLY_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formats a Date as YYYY-MM-DD on the Philippine clock (UTC+8, no DST).
 */
function toManilaDateString(date: Date): string {
  return new Date(date.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

function normalizeDateString(visitDate: string | Date): string | null {
  if (visitDate instanceof Date) {
    return Number.isNaN(visitDate.getTime())
      ? null
      : toManilaDateString(visitDate);
  }
  const trimmed = visitDate.trim();
  if (DATE_ONLY_PATTERN.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : toManilaDateString(parsed);
}

function normalizeTimeString(startTime: string): string | null {
  const trimmed = startTime.trim();
  if (!TIME_ONLY_PATTERN.test(trimmed)) return null;
  return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
}

/**
 * Returns true once `visitDate` (+ optional `startTime`) has been reached on
 * the Philippine clock (`Asia/Manila`, UTC+8), matching 0017's database rule.
 */
export function hasVisitStarted(
  visitDate: string | Date,
  startTime?: string,
  now: Date = new Date(),
): boolean {
  const dateStr = normalizeDateString(visitDate);
  if (!dateStr || Number.isNaN(now.getTime())) return false;

  if (startTime !== undefined) {
    const timeStr = normalizeTimeString(startTime);
    if (!timeStr) return false;
    const startMs = Date.parse(`${dateStr}T${timeStr}+08:00`);
    return !Number.isNaN(startMs) && now.getTime() >= startMs;
  }

  return toManilaDateString(now) >= dateStr;
}

/**
 * Validates whether a visit request can legally transition from `current` to
 * `next` (matching 0017's trigger).
 *
 * Rules:
 * - Landlord: pending -> confirmed | declined; confirmed -> completed (once started).
 * - Renter: pending | confirmed -> cancelled (before it starts).
 * - Completed, Declined, and Cancelled are terminal states.
 */
export function canTransitionVisitStatus(
  current: VisitStatus,
  next: VisitStatus,
  role?: VisitActorRole,
): boolean {
  if (current === next) return false;

  if (role === "landlord") {
    if (current === "pending") {
      return next === "confirmed" || next === "declined";
    }
    if (current === "confirmed") {
      return next === "completed";
    }
    return false;
  }

  if (role === "renter") {
    if (current === "pending" || current === "confirmed") {
      return next === "cancelled";
    }
    return false;
  }

  switch (current) {
    case "pending":
      return (
        next === "confirmed" || next === "declined" || next === "cancelled"
      );
    case "confirmed":
      return next === "completed" || next === "cancelled";
    case "completed":
    case "declined":
    case "cancelled":
      return false;
    default:
      return false;
  }
}

/**
 * Determines if a confirmed visit can be marked as completed by the landlord
 * (#123, #27) using the Philippine clock.
 */
export function canMarkCompleted(
  status: VisitStatus,
  visitDate?: string | Date,
  startTimeOrReference?: string | Date,
  now?: Date,
): boolean {
  if (status !== "confirmed") return false;
  if (!visitDate) return true;

  if (
    typeof startTimeOrReference === "string" &&
    TIME_ONLY_PATTERN.test(startTimeOrReference.trim())
  ) {
    return hasVisitStarted(visitDate, startTimeOrReference, now);
  }

  const refDate =
    startTimeOrReference !== undefined
      ? new Date(startTimeOrReference)
      : (now ?? new Date());
  return hasVisitStarted(visitDate, undefined, refDate);
}
