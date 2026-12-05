import { normalizeTimeHHMM } from "./validations/visit-availability";
import { timeToSeconds } from "./validations/visit-request";

/**
 * Shared 60-minute slot generator and ISO weekday helpers for visit requests
 * (#109, #108), matching `public.landlord_visit_availability` (0019).
 */

export const VISIT_SLOT_MINUTES = 60;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface VisitSlot {
  /** 24-hour HH:MM start time (e.g. "09:00"). */
  startTime: string;
  /** 24-hour HH:MM end time (e.g. "10:00"). */
  endTime: string;
  /** Human-readable 12-hour slot label (e.g. "9:00 AM – 10:00 AM"). */
  label: string;
}

function formatHour12(hhmm: string): string {
  const [hStr, mStr = "00"] = hhmm.split(":");
  const h = Number(hStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${mStr} ${period}`;
}

function secondsToHHMM(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Computes the Postgres `isodow` weekday (1 = Monday .. 7 = Sunday) directly
 * from a `YYYY-MM-DD` date string without relying on the browser's local
 * timezone. Returns `null` if `dateStr` is not a valid calendar date.
 */
export function getIsoWeekday(dateStr: string): number | null {
  const match = DATE_PATTERN.exec(dateStr.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  const jsDay = utcDate.getUTCDay(); // 0 = Sunday .. 6 = Saturday
  return jsDay === 0 ? 7 : jsDay;
}

/**
 * Generates 60-minute visit slots between `startTime` and `endTime`
 * (e.g. "09:00" to "17:00" -> 8 slots). Accepts both "HH:MM" and "HH:MM:SS".
 */
export function generateDaySlots(
  startTime: string,
  endTime: string,
): VisitSlot[] {
  const startSec = timeToSeconds(normalizeTimeHHMM(startTime));
  const endSec = timeToSeconds(normalizeTimeHHMM(endTime));
  const slotSec = VISIT_SLOT_MINUTES * 60;

  if (
    !Number.isFinite(startSec) ||
    !Number.isFinite(endSec) ||
    startSec < 0 ||
    endSec > 24 * 3600 ||
    endSec <= startSec
  ) {
    return [];
  }

  const slots: VisitSlot[] = [];
  for (let cur = startSec; cur + slotSec <= endSec; cur += slotSec) {
    const start = secondsToHHMM(cur);
    const end = secondsToHHMM(cur + slotSec);
    slots.push({
      startTime: start,
      endTime: end,
      label: `${formatHour12(start)} – ${formatHour12(end)}`,
    });
  }

  return slots;
}

/**
 * Returns true when `visitDate` falls on one of `availability.available_days`
 * and `(startTime, endTime)` matches an exact 60-minute slot within the
 * landlord's configured hours.
 */
export function isValidSlotForAvailability(
  visitDate: string,
  startTime: string,
  endTime: string,
  availability: {
    available_days: number[];
    start_time: string;
    end_time: string;
  },
): boolean {
  const weekday = getIsoWeekday(visitDate);
  if (weekday === null || !availability.available_days.includes(weekday)) {
    return false;
  }

  const normStart = normalizeTimeHHMM(startTime);
  const normEnd = normalizeTimeHHMM(endTime);
  const slots = generateDaySlots(
    availability.start_time,
    availability.end_time,
  );

  return slots.some(
    (slot) => slot.startTime === normStart && slot.endTime === normEnd,
  );
}

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const SHORT_DAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export interface AvailableVisitDate {
  /** YYYY-MM-DD in Philippine time. */
  date: string;
  /** Postgres isodow (1 = Monday .. 7 = Sunday). */
  weekday: number;
  /** Short weekday label ("Mon", "Tue", ...). */
  shortDay: string;
  /** Short month + day ("Nov 30", ...). */
  monthDay: string;
  /** True when `date` is today on the Philippine clock. */
  isToday: boolean;
}

/**
 * Returns today's `YYYY-MM-DD` date string on the Philippine clock (`Asia/Manila`, UTC+8).
 */
export function getManilaTodayString(now: Date = new Date()): string {
  return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Returns the open dates in the next `daysAhead` days (default 14, starting
 * from today's Philippine date) that fall on `availableDays`.
 */
export function getAvailableDatesForNextDays(
  availableDays: number[],
  daysAhead = 14,
  now: Date = new Date(),
): AvailableVisitDate[] {
  const todayStr = getManilaTodayString(now);
  const [y, m, d] = todayStr.split("-").map(Number);
  const startUtcMs = Date.UTC(y, m - 1, d);
  const dayMs = 24 * 60 * 60 * 1000;

  const result: AvailableVisitDate[] = [];
  for (let i = 0; i < daysAhead; i++) {
    const dt = new Date(startUtcMs + i * dayMs);
    const dateStr = dt.toISOString().slice(0, 10);
    const weekday = getIsoWeekday(dateStr);
    if (weekday === null || !availableDays.includes(weekday)) continue;

    result.push({
      date: dateStr,
      weekday,
      shortDay: SHORT_DAYS[weekday] ?? "",
      monthDay: `${SHORT_MONTHS[dt.getUTCMonth()] ?? ""} ${dt.getUTCDate()}`,
      isToday: i === 0,
    });
  }

  return result;
}
