import { z } from "zod";

export const bookingSchema = z.object({
  listing_id: z.string().uuid("Invalid listing ID."),
});

export type BookingInput = z.infer<typeof bookingSchema>;
