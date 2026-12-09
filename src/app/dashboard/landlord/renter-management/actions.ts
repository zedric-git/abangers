"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  cancelBookingReservation,
  cannotUpdateBookingStatus,
  confirmMoveIn,
  endBookingStay,
  type UpdateBookingStatusResult,
} from "@/lib/update-booking-status";
import type { BookingActionInput } from "@/lib/validations/booking";

async function runBookingStatusAction(
  run: (
    supabase: Awaited<ReturnType<typeof createClient>>,
  ) => Promise<UpdateBookingStatusResult>,
): Promise<UpdateBookingStatusResult> {
  try {
    const supabase = await createClient();
    const result = await run(supabase);

    if (result.ok) {
      revalidatePath("/dashboard/landlord/renter-management");
      revalidatePath("/dashboard/landlord/listings", "layout");
      revalidatePath("/dashboard/renter");
      revalidatePath("/dashboard/renter/listings", "layout");
      revalidatePath("/dashboard/renter/bookings");
      revalidatePath("/listings", "layout");
    }

    return result;
  } catch (err) {
    console.error("Booking status action error:", err);
    return cannotUpdateBookingStatus("save_failed");
  }
}

/** Confirms move-in for a `reserved` booking (`reserved` -> `active`, #363). */
export async function confirmMoveInAction(
  input: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return runBookingStatusAction((supabase) => confirmMoveIn(supabase, input));
}

/** Cancels a `reserved` booking (`reserved` -> `cancelled`, #363). */
export async function cancelReservationAction(
  input: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return runBookingStatusAction((supabase) =>
    cancelBookingReservation(supabase, input),
  );
}

/** Ends an `active` stay (`active` -> `completed`, #363). */
export async function endStayAction(
  input: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return runBookingStatusAction((supabase) => endBookingStay(supabase, input));
}
