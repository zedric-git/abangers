"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  cannotAnswerVisit,
  completeVisitRequest,
  confirmVisitRequest,
  declineVisitRequest,
  type AnswerVisitResult,
} from "@/lib/answer-visit-request";
import type {
  DeclineVisitInput,
  VisitRequestIdInput,
} from "@/lib/validations/visit-request";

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
