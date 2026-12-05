import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  visitAvailabilitySchema,
  type VisitAvailabilityInput,
} from "./validations/visit-availability";

export type LandlordVisitAvailability = Pick<
  Database["public"]["Tables"]["landlord_visit_availability"]["Row"],
  "available_days" | "start_time" | "end_time"
>;

export type LoadAvailabilityResult =
  | { ok: true; availability: LandlordVisitAvailability | null }
  | { ok: false; availability: null; error: string };

export type SaveAvailabilityResult =
  | { ok: true; availability: LandlordVisitAvailability }
  | {
      ok: false;
      reason: "not_signed_in" | "not_allowed" | "validation" | "save_failed";
      message: string;
    };

/**
 * Loads a landlord's saved visiting days and hours from
 * `public.landlord_visit_availability`. Returns `availability: null` when
 * the landlord has not configured hours yet.
 */
export async function getLandlordAvailability(
  supabase: SupabaseClient<Database>,
  landlordId: string,
): Promise<LoadAvailabilityResult> {
  const { data, error } = await supabase
    .from("landlord_visit_availability")
    .select("available_days, start_time, end_time")
    .eq("landlord_id", landlordId)
    .maybeSingle();

  if (error) {
    console.error("Failed to load landlord visit availability:", error.message);
    return { ok: false, availability: null, error: error.message };
  }

  return { ok: true, availability: data };
}

/**
 * Validates and upserts the landlord's visiting schedule in
 * `public.landlord_visit_availability`.
 */
export async function saveLandlordAvailability(
  supabase: SupabaseClient<Database>,
  landlordId: string,
  input: VisitAvailabilityInput,
): Promise<SaveAvailabilityResult> {
  const parsed = visitAvailabilitySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "validation",
      message:
        parsed.error.issues[0]?.message ??
        "Please check your visiting days and hours.",
    };
  }

  const { available_days, start_time, end_time } = parsed.data;

  const { data, error } = await supabase
    .from("landlord_visit_availability")
    .upsert(
      {
        landlord_id: landlordId,
        available_days,
        start_time,
        end_time,
      },
      { onConflict: "landlord_id" },
    )
    .select("available_days, start_time, end_time")
    .maybeSingle();

  if (error) {
    if (error.code === "42501") {
      return {
        ok: false,
        reason: "not_allowed",
        message: "Only landlords can save visiting hours.",
      };
    }
    if (error.code === "23514") {
      return {
        ok: false,
        reason: "validation",
        message:
          "Select at least one day and make sure end time is after start time.",
      };
    }
    console.error("Failed to save landlord visit availability:", error);
    return {
      ok: false,
      reason: "save_failed",
      message: "We couldn't save your visiting hours. Please try again.",
    };
  }

  if (!data) {
    return {
      ok: false,
      reason: "not_allowed",
      message: "Only landlords can save visiting hours.",
    };
  }

  return { ok: true, availability: data };
}
