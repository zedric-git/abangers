"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  cancelBookingReservation,
  cannotUpdateBookingStatus,
  type UpdateBookingStatusResult,
} from "@/lib/update-booking-status";
import type { BookingActionInput } from "@/lib/validations/booking";

/** Cancels a `reserved` booking from My Bookings (`reserved` -> `cancelled`, #359). */
export async function cancelRenterBookingAction(
  input: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  try {
    const supabase = await createClient();
    const result = await cancelBookingReservation(supabase, input);

    if (result.ok) {
      revalidatePath("/dashboard/renter/bookings");
      revalidatePath("/dashboard/renter");
      revalidatePath("/dashboard/renter/listings", "layout");
      revalidatePath("/listings", "layout");
      revalidatePath("/dashboard/landlord/renter-management");
      revalidatePath("/dashboard/landlord/listings", "layout");
    }

    return result;
  } catch (err) {
    console.error("Cancel renter booking action error:", err);
    return cannotUpdateBookingStatus("save_failed");
  }
}
