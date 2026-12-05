"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createBooking, type CreateBookingResult } from "@/lib/create-booking";
import type { BookingInput } from "@/lib/validations/booking";

/**
 * Creates a simulated room reservation for the signed-in renter (#129, S3-10.3).
 */
export async function createBookingAction(
  input: BookingInput,
): Promise<CreateBookingResult> {
  try {
    const supabase = await createClient();
    const result = await createBooking(supabase, input);

    if (result.ok) {
      revalidatePath(`/dashboard/renter/listings/${input.listing_id}`);
      revalidatePath("/dashboard/renter");
      revalidatePath("/dashboard/landlord/renter-management");
    }

    return result;
  } catch (err) {
    console.error("Create booking action error:", err);
    return {
      ok: false,
      reason: "failed",
      message: "We couldn't complete your reservation. Please try again.",
    };
  }
}
