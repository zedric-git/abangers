import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { normalizeTimeHHMM } from "./validations/visit-availability";
import {
  visitRequestSchema,
  type VisitRequestInput,
} from "./validations/visit-request";
import { getLandlordAvailability } from "./visit-availability";
import { isValidSlotForAvailability } from "./visit-slots";
import { hasVisitStarted } from "./visit-status";

/**
 * Server-side visit request creation (#109, S3-02.3).
 *
 * Validates the request with `visitRequestSchema`, loads the listing and
 * the landlord's configured hours on the server, verifies the slot is open
 * and hasn't started on the Philippine clock, inserts into `visit_requests`
 * through RLS, and maps Postgres error codes to structured reasons for #108.
 */

export type CreateVisitFailureReason =
  | "not_signed_in"
  | "not_renter"
  | "validation"
  | "not_found"
  | "listing_full"
  | "outside_hours"
  | "started"
  | "slot_taken"
  | "already_requested"
  | "failed";

export type CreateVisitRequestResult =
  | { ok: true; visitId: string }
  | { ok: false; reason: CreateVisitFailureReason; message: string };

export interface ActiveVisitRequestSummary {
  id: string;
  visit_date: string;
  start_time: string;
  end_time: string;
  status: "pending" | "confirmed";
}

/**
 * Loads the signed-in renter's unstarted active (`pending` or `confirmed`)
 * visit request for `listingId`, if one exists (#108, #327).
 * Passed requests no longer block new bookings, so we read all pending/confirmed
 * rows without `.maybeSingle()` and keep the unstarted one.
 */
export async function getActiveVisitRequestForListing(
  supabase: SupabaseClient<Database>,
  renterId: string,
  listingId: string,
  now: Date = new Date(),
): Promise<ActiveVisitRequestSummary | null> {
  const { data, error } = await supabase
    .from("visit_requests")
    .select("id, visit_date, start_time, end_time, status")
    .eq("renter_id", renterId)
    .eq("listing_id", listingId)
    .in("status", ["pending", "confirmed"])
    .order("visit_date", { ascending: false })
    .order("start_time", { ascending: false });

  if (error) {
    console.error(
      "Failed to load active visit request for listing:",
      error.message,
    );
    return null;
  }

  const active = (data ?? []).find(
    (row) =>
      (row.status === "pending" || row.status === "confirmed") &&
      !hasVisitStarted(row.visit_date, row.start_time, now),
  );
  if (!active) return null;

  return {
    id: active.id,
    visit_date: active.visit_date,
    start_time: active.start_time,
    end_time: active.end_time,
    status: active.status === "confirmed" ? "confirmed" : "pending",
  };
}

const SLOT_TAKEN_INDEX = "visit_requests_one_active_request_per_slot";
const ALREADY_REQUESTED_INDEX = "visit_requests_one_active_request_per_listing";

function fail(
  reason: CreateVisitFailureReason,
  message: string,
): CreateVisitRequestResult {
  return { ok: false, reason, message };
}

export async function createVisitRequest(
  supabase: SupabaseClient<Database>,
  input: VisitRequestInput,
  now: Date = new Date(),
): Promise<CreateVisitRequestResult> {
  const parsed = visitRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      "validation",
      parsed.error.issues[0]?.message ?? "Please check your visit details.",
    );
  }

  const { listing_id, visit_date, start_time, end_time, attendees, message } =
    parsed.data;

  // 1. Verify signed-in renter.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    return fail("not_signed_in", "Please sign in to request a visit.");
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
    return fail("not_renter", "Only renters can request a property visit.");
  }

  // 2. Load the listing to get its landlord_id and availability status.
  const { data: listing, error: listingError } = await supabase
    .from("listings")
    .select("id, landlord_id, availability_status")
    .eq("id", listing_id)
    .maybeSingle();

  if (listingError) {
    console.error("Failed to load listing for visit:", listingError.message);
    return fail("failed", "We couldn't load this listing. Please try again.");
  }

  if (!listing) {
    return fail("not_found", "This listing is no longer available.");
  }

  if (listing.availability_status === "fully_occupied") {
    return fail("listing_full", "This property is already fully occupied.");
  }

  // 3. Load landlord's configured hours on the server (#106).
  const availResult = await getLandlordAvailability(
    supabase,
    listing.landlord_id,
  );
  if (!availResult.ok) {
    return fail(
      "failed",
      "We couldn't verify the landlord's visiting hours. Please try again.",
    );
  }

  if (!availResult.availability) {
    return fail(
      "outside_hours",
      "This landlord hasn't set visiting hours yet.",
    );
  }

  // 4. Verify the requested date and 60-minute slot fall inside available hours.
  if (
    !isValidSlotForAvailability(
      visit_date,
      start_time,
      end_time,
      availResult.availability,
    )
  ) {
    return fail(
      "outside_hours",
      "That time is outside the landlord's available visiting hours.",
    );
  }

  // 5. Verify the slot hasn't started yet on the Philippine clock (#123).
  if (hasVisitStarted(visit_date, start_time, now)) {
    return fail(
      "started",
      "That time slot has already started. Please choose a later slot.",
    );
  }

  // 6. Insert into visit_requests through RLS.
  const { data: inserted, error: insertError } = await supabase
    .from("visit_requests")
    .insert({
      listing_id,
      landlord_id: listing.landlord_id,
      renter_id: user.id,
      visit_date,
      start_time: normalizeTimeHHMM(start_time),
      end_time: normalizeTimeHHMM(end_time),
      attendees,
      message,
    })
    .select("id")
    .single();

  if (insertError) {
    if (insertError.code === "23505") {
      const errText = `${insertError.message ?? ""} ${insertError.details ?? ""}`;
      if (errText.includes(ALREADY_REQUESTED_INDEX)) {
        return fail(
          "already_requested",
          "You already have an active visit request for this listing.",
        );
      }
      if (errText.includes(SLOT_TAKEN_INDEX)) {
        return fail(
          "slot_taken",
          "That time slot was just taken. Please choose another time.",
        );
      }
      return fail(
        "slot_taken",
        "That time slot is no longer available. Please choose another time.",
      );
    }

    if (insertError.code === "42501") {
      // 0017's insert policy gives 42501 for both "slot already started" and
      // "listing is fully occupied". Re-check the Philippine clock to tell them apart.
      if (hasVisitStarted(visit_date, start_time, now)) {
        return fail(
          "started",
          "That time slot has already started. Please choose a later slot.",
        );
      }
      return fail(
        "listing_full",
        "This property is already fully occupied or no longer accepting visits.",
      );
    }

    if (insertError.code === "23514") {
      return fail(
        "failed",
        "Your visit request couldn't be saved. Please check the details and try again.",
      );
    }

    console.error("Failed to create visit request:", insertError);
    return fail(
      "failed",
      "We couldn't submit your visit request. Please try again.",
    );
  }

  return { ok: true, visitId: inserted.id };
}
