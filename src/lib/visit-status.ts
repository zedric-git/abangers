export type VisitStatus =
  "pending" | "confirmed" | "completed" | "no_show" | "declined" | "cancelled";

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
 * Returns true when a pending visit request's start time has already passed on
 * the Philippine clock ("No response").
 */
export function isUnansweredPassedVisit(
  status: VisitStatus,
  visitDate: string | Date,
  startTime?: string,
  now: Date = new Date(),
): boolean {
  return status === "pending" && hasVisitStarted(visitDate, startTime, now);
}

/**
 * Validates whether a visit request can legally transition from `current` to
 * `next` (matching 0027's trigger).
 *
 * Rules:
 * - Landlord: pending -> confirmed (before start) | declined; confirmed -> completed | no_show (once started).
 * - Renter: pending | confirmed -> cancelled (before it starts).
 * - Completed, No-Show, Declined, and Cancelled are terminal states.
 */
export function canTransitionVisitStatus(
  current: VisitStatus,
  next: VisitStatus,
  role?: VisitActorRole,
  options?: { hasStarted?: boolean },
): boolean {
  if (current === next) return false;

  if (role === "landlord") {
    if (current === "pending") {
      if (next === "confirmed") return options?.hasStarted !== true;
      return next === "declined";
    }
    if (current === "confirmed") {
      return next === "completed" || next === "no_show";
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
      if (next === "confirmed") return options?.hasStarted !== true;
      return next === "declined" || next === "cancelled";
    case "confirmed":
      return next === "completed" || next === "no_show" || next === "cancelled";
    case "completed":
    case "no_show":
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
  startTime?: string,
  now: Date = new Date(),
): boolean {
  if (status !== "confirmed") return false;
  if (!visitDate) return true;
  return hasVisitStarted(visitDate, startTime, now);
}
