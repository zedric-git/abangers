"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  createVisitRequest,
  type CreateVisitRequestResult,
} from "@/lib/create-visit-request";
import type { VisitRequestInput } from "@/lib/validations/visit-request";

/**
 * Saves a renter's visit request for a listing (#109, S3-02.3).
 * Refreshes the listing detail page and My Visits on success.
 */
export async function createVisitRequestAction(
  input: VisitRequestInput,
): Promise<CreateVisitRequestResult> {
  try {
    const supabase = await createClient();
    const result = await createVisitRequest(supabase, input);

    if (result.ok) {
      revalidatePath(`/dashboard/renter/listings/${input.listing_id}`);
      revalidatePath("/dashboard/renter/visits");
      revalidatePath("/dashboard/landlord/visit-requests");
    }

    return result;
  } catch (err) {
    console.error("Create visit request action error:", err);
    return {
      ok: false,
      reason: "failed",
      message: "We couldn't submit your visit request. Please try again.",
    };
  }
}
