import { z } from "zod";
import { TIME_PATTERN, timeToSeconds } from "./visit-request";

/**
 * Landlord visit availability schema (S3-01.3 / #106), matching
 * public.landlord_visit_availability (0019_create_landlord_visit_availability.sql):
 * - available_days: Postgres isodow numbers (1 = Monday .. 7 = Sunday), >= 1 day
 * - start_time / end_time: whole hours only (60-minute slots), end > start
 */

export const WEEKDAY_OPTIONS = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 7, label: "Sun" },
] as const;

const WHOLE_HOUR_PATTERN = /^([01]\d|2[0-3]):00(:00)?$/;

/** Strips trailing ":00" seconds from a Postgres time string ("09:00:00" -> "09:00"). */
export function normalizeTimeHHMM(time: string): string {
  const parts = time.split(":");
  if (parts.length >= 2) {
    return `${parts[0]}:${parts[1]}`;
  }
  return time;
}

export const WHOLE_HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => {
  const hh = String(hour).padStart(2, "0");
  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 || 12;
  return {
    value: `${hh}:00`,
    label: `${hour12}:00 ${period}`,
  };
});

export const visitAvailabilitySchema = z
  .object({
    available_days: z
      .array(z.number().int().min(1).max(7))
      .min(1, "Select at least one day for physical visits.")
      .transform((days) => Array.from(new Set(days)).sort((a, b) => a - b)),
    start_time: z
      .string()
      .regex(TIME_PATTERN, "Choose a valid start time.")
      .regex(
        WHOLE_HOUR_PATTERN,
        "Visiting hours must be whole hours (e.g. 9:00 AM).",
      ),
    end_time: z
      .string()
      .regex(TIME_PATTERN, "Choose a valid end time.")
      .regex(
        WHOLE_HOUR_PATTERN,
        "Visiting hours must be whole hours (e.g. 5:00 PM).",
      ),
  })
  .refine(
    (data) => timeToSeconds(data.end_time) > timeToSeconds(data.start_time),
    {
      message: "Latest end time must be after earliest start time.",
      path: ["end_time"],
    },
  );

export type VisitAvailabilityInput = z.input<typeof visitAvailabilitySchema>;
