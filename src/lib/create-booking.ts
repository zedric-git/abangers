import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  ACTIVE_BOOKING_STATUSES,
  bookingSchema,
  type BookingInput,
  type BookingStatus,
} from "./validations/booking";

/**
 * Server-side room booking creation (#129, S3-10.3).
 *
 * Validates the request with `bookingSchema`, verifies the signed-in renter
 * and listing availability, inserts into `bookings` through RLS (letting
 * migration 0020's trigger decrement `available_rooms` and set
 * `fully_occupied` at 0), and maps Postgres error codes to structured reasons.
 */

export type CreateBookingFailureReason =
  | "not_signed_in"
  | "not_renter"
  | "validation"
  | "not_found"
  | "no_rooms"
  | "already_booked"
  | "failed";

export type CreateBookingResult =
  | { ok: true; bookingId: string }
  | { ok: false; reason: CreateBookingFailureReason; message: string };

export interface ActiveBookingSummary {
  id: string;
  status: Extract<BookingStatus, "reserved" | "active">;
  created_at: string;
}

const ALREADY_BOOKED_INDEX = "bookings_one_per_renter_listing";

function fail(
  reason: CreateBookingFailureReason,
  message: string,
): CreateBookingResult {
  return { ok: false, reason, message };
}

/**
 * Loads the signed-in renter's active (`reserved` or `active`) booking for
 * `listingId`, if one exists (#128, #362). Returns `null` when none exists or
 * on read error.
 */
export async function getActiveBookingForListing(
  supabase: SupabaseClient<Database>,
  renterId: string,
  listingId: string,
): Promise<ActiveBookingSummary | null> {
  const { data, error } = await supabase
    .from("bookings")
    .select("id, status, created_at")
    .eq("renter_id", renterId)
    .eq("listing_id", listingId)
    .in("status", [...ACTIVE_BOOKING_STATUSES])
    .maybeSingle();

  if (error) {
    console.error("Failed to load active booking for listing:", error.message);
    return null;
  }

  if (!data) return null;

  return {
    id: data.id,
    status: data.status === "active" ? "active" : "reserved",
    created_at: data.created_at,
  };
}

export async function createBooking(
  supabase: SupabaseClient<Database>,
  input: BookingInput,
): Promise<CreateBookingResult> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "validation",
      parsed.error.issues[0]?.message ?? "Invalid booking details.",
    );
  }

  const { listing_id } = parsed.data;

  // 1. Verify signed-in renter before inserting so 42501 on insert means no rooms left.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    return fail("not_signed_in", "Please sign in to reserve a room.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to check renter role:", profileError.message);
    return fail("failed", "We couldn't verify your account. Please try again.");
  }

  if (!profile || profile.role !== "renter") {
    return fail("not_renter", "Only renters can reserve a room.");
  }

  // 2. Load the listing to check it exists and has rooms left.
  const { data: listing, error: listingError } = await supabase
    .from("listings")
    .select("id, available_rooms, availability_status")
    .eq("id", listing_id)
    .maybeSingle();

  if (listingError) {
    console.error("Failed to load listing for booking:", listingError.message);
    return fail("failed", "We couldn't load this listing. Please try again.");
  }

  if (!listing) {
    return fail("not_found", "This listing is no longer available.");
  }

  if (
    listing.availability_status === "fully_occupied" ||
    listing.available_rooms <= 0
  ) {
    return fail("no_rooms", "All rooms at this property are already taken.");
  }

  // 3. Insert booking; 0020's trigger decrements available_rooms.
  const { data: inserted, error: insertError } = await supabase
    .from("bookings")
    .insert({
      renter_id: user.id,
      listing_id,
    })
    .select("id")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      if (
        insertError.message.includes(ALREADY_BOOKED_INDEX) ||
        insertError.details?.includes(ALREADY_BOOKED_INDEX)
      ) {
        return fail(
          "already_booked",
          "You already have an active reservation for this property.",
        );
      }
    }

    if (insertError.code === "42501") {
      return fail(
        "no_rooms",
        "All rooms were just taken. Please check other listings.",
      );
    }

    console.error("Failed to create booking:", insertError.message);
    return fail(
      "failed",
      "We couldn't complete your reservation. Please try again.",
    );
  }

  return { ok: true, bookingId: inserted.id };
}
