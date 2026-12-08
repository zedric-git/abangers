import { z } from "zod";

/** Every status a booking can have: 0028's bookings_status_check. */
export const BOOKING_STATUSES = [
  "reserved",
  "active",
  "cancelled",
  "completed",
] as const;

export const bookingStatusSchema = z.enum(BOOKING_STATUSES);

export type BookingStatus = z.infer<typeof bookingStatusSchema>;

/** Statuses that hold a room and block duplicate bookings on a listing. */
export const ACTIVE_BOOKING_STATUSES = [
  "reserved",
  "active",
] as const satisfies readonly BookingStatus[];

export const bookingSchema = z.object({
  listing_id: z.string().uuid("Invalid listing ID."),
});

export type BookingInput = z.infer<typeof bookingSchema>;

export const bookingActionSchema = z.object({
  bookingId: z.string().uuid("Invalid booking ID."),
});

export type BookingActionInput = z.infer<typeof bookingActionSchema>;
