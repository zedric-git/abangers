"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  cancelVisitRequest,
  cannotCancelVisit,
  type CancelVisitResult,
} from "@/lib/renter-visits";
import type { CancelVisitInput } from "@/lib/validations/visit-request";

/**
 * Cancels a pending or confirmed visit request for the signed-in renter (#114).
 */
export async function cancelVisitRequestAction(
  input: CancelVisitInput,
  expectedStatus?: "pending" | "confirmed",
): Promise<CancelVisitResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      return cannotCancelVisit("not_signed_in");
    }

    const result = await cancelVisitRequest(supabase, input, expectedStatus);
    if (result.ok) {
      revalidatePath("/dashboard/renter/visits");
      revalidatePath("/dashboard/landlord/visit-requests");
    }
    return result;
  } catch (err) {
    console.error("cancelVisitRequestAction error:", err);
    return cannotCancelVisit("save_failed");
  }
}
