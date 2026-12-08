import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  bookingActionSchema,
  type BookingActionInput,
  type BookingStatus,
} from "@/lib/validations/booking";

export type UpdateBookingStatusReason =
  | "not_signed_in"
  | "invalid_input"
  | "already_changed"
  | "not_allowed"
  | "save_failed";

export type UpdateBookingStatusResult =
  | { ok: true }
  | { ok: false; reason: UpdateBookingStatusReason; message: string };

const MESSAGES: Record<UpdateBookingStatusReason, string> = {
  not_signed_in: "You've been logged out. Log in again and try again.",
  invalid_input: "Invalid booking.",
  already_changed:
    "This booking was already updated or cancelled in the meantime.",
  not_allowed: "You don't have permission to update this booking.",
  save_failed: "We couldn't update this booking. Please try again.",
};

export function cannotUpdateBookingStatus(
  reason: UpdateBookingStatusReason,
  message = MESSAGES[reason],
): UpdateBookingStatusResult {
  return { ok: false, reason, message };
}

/**
 * Transitions a booking's `status` from `expectedStatus` to `nextStatus` (#363, #359).
 *
 * Filters by `.eq("status", expectedStatus)` so concurrent updates return no
 * row (`already_changed`) instead of silently overwriting. Database triggers
 * and RLS (0028) enforce role/ownership rules and give the room back on
 * `cancelled` / `completed`.
 */
export async function updateBookingStatus(
  supabase: SupabaseClient<Database>,
  values: BookingActionInput,
  expectedStatus: Extract<BookingStatus, "reserved" | "active">,
  nextStatus: Extract<BookingStatus, "active" | "cancelled" | "completed">,
): Promise<UpdateBookingStatusResult> {
  const parsed = bookingActionSchema.safeParse(values);
  if (!parsed.success) {
    return cannotUpdateBookingStatus(
      "invalid_input",
      parsed.error.issues[0]?.message,
    );
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    return cannotUpdateBookingStatus("not_signed_in");
  }

  const { data: updated, error } = await supabase
    .from("bookings")
    .update({ status: nextStatus })
    .eq("id", parsed.data.bookingId)
    .eq("status", expectedStatus)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Update booking status error:", error);
    return cannotUpdateBookingStatus(
      error.code === "42501" ? "not_allowed" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotUpdateBookingStatus("already_changed");
}

/** Landlord confirms move-in (`reserved` -> `active`, room count unchanged). */
export function confirmMoveIn(
  supabase: SupabaseClient<Database>,
  values: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return updateBookingStatus(supabase, values, "reserved", "active");
}

/** Cancels a `reserved` booking (`reserved` -> `cancelled`, +1 room). */
export function cancelBookingReservation(
  supabase: SupabaseClient<Database>,
  values: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return updateBookingStatus(supabase, values, "reserved", "cancelled");
}

/** Landlord ends an active stay (`active` -> `completed`, +1 room). */
export function endBookingStay(
  supabase: SupabaseClient<Database>,
  values: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return updateBookingStatus(supabase, values, "active", "completed");
}
