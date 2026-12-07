"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  cannotAnswerVisit,
  completeVisitRequest,
  confirmVisitRequest,
  declineVisitRequest,
  markVisitNoShow,
  type AnswerVisitResult,
} from "@/lib/answer-visit-request";
import type { VisitAvailabilityInput } from "@/lib/validations/visit-availability";
import type {
  DeclineVisitInput,
  VisitRequestIdInput,
} from "@/lib/validations/visit-request";
import {
  saveLandlordAvailability,
  type SaveAvailabilityResult,
} from "@/lib/visit-availability";

async function withSignedInLandlord(
  run: (
    supabase: Awaited<ReturnType<typeof createClient>>,
  ) => Promise<AnswerVisitResult>,
): Promise<AnswerVisitResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      return cannotAnswerVisit("not_signed_in");
    }

    const result = await run(supabase);
    if (result.ok) {
      revalidatePath("/dashboard/landlord/visit-requests");
      revalidatePath("/dashboard/renter/visits");
    }
    return result;
  } catch (err) {
    console.error("Visit request action error:", err);
    return cannotAnswerVisit("save_failed");
  }
}

/** Confirms a pending visit request (#111). */
export async function confirmVisitRequestAction(
  input: VisitRequestIdInput,
): Promise<AnswerVisitResult> {
  return withSignedInLandlord((supabase) =>
    confirmVisitRequest(supabase, input),
  );
}

/** Declines a pending visit request with an optional reason (#111). */
export async function declineVisitRequestAction(
  input: DeclineVisitInput,
): Promise<AnswerVisitResult> {
  return withSignedInLandlord((supabase) =>
    declineVisitRequest(supabase, input),
  );
}

/** Marks a confirmed visit request as completed (#123). */
export async function completeVisitRequestAction(
  input: VisitRequestIdInput,
): Promise<AnswerVisitResult> {
  return withSignedInLandlord((supabase) =>
    completeVisitRequest(supabase, input),
  );
}

/** Marks a confirmed visit request as no-show (#327). */
export async function markVisitNoShowAction(
  input: VisitRequestIdInput,
): Promise<AnswerVisitResult> {
  return withSignedInLandlord((supabase) => markVisitNoShow(supabase, input));
}

/** Saves or updates the signed-in landlord's visiting hours (#106). */
export async function saveVisitAvailabilityAction(
  input: VisitAvailabilityInput,
): Promise<SaveAvailabilityResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      return {
        ok: false,
        reason: "not_signed_in",
        message: "Sign in to save your visiting hours.",
      };
    }

    const result = await saveLandlordAvailability(supabase, user.id, input);
    if (result.ok) {
      revalidatePath("/dashboard/landlord/visit-requests");
    }
    return result;
  } catch (err) {
    console.error("Save visit availability action error:", err);
    return {
      ok: false,
      reason: "save_failed",
      message: "We couldn't save your visiting hours. Please try again.",
    };
  }
}
