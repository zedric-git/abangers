import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { VisitStatus } from "@/lib/visit-status";
import {
  cancelVisitSchema,
  type CancelVisitInput,
} from "@/lib/validations/visit-request";
import type { RenterVisitRequest } from "@/types/visit-request";

export type LoadRenterVisitsResult =
  { ok: true; visits: RenterVisitRequest[] } | { ok: false; visits: [] };

export type CancelVisitReason =
  | "not_signed_in"
  | "invalid_input"
  | "already_changed"
  | "not_allowed"
  | "save_failed";

export type CancelVisitResult =
  { ok: true } | { ok: false; reason: CancelVisitReason; message: string };

const LANDLORD_FK = "profiles!visit_requests_landlord_id_fkey";
const LISTING_FK = "listings!visit_requests_listing_id_fkey";

const MESSAGES: Record<CancelVisitReason, string> = {
  not_signed_in: "You've been logged out. Log in again and try again.",
  invalid_input: "Invalid visit request.",
  already_changed:
    "This visit request was already answered, cancelled, or has already started.",
  not_allowed:
    "This visit can no longer be cancelled (visits cannot be cancelled once they start).",
  save_failed: "We couldn't cancel this visit request. Please try again.",
};

export function cannotCancelVisit(
  reason: CancelVisitReason,
  message = MESSAGES[reason],
): CancelVisitResult {
  return { ok: false, reason, message };
}

/**
 * Loads all visit requests for `renterId` (#114), including listing and
 * landlord details, ordered by scheduled date and start time.
 */
export async function loadRenterVisits(
  supabase: SupabaseClient<Database>,
  renterId: string,
): Promise<LoadRenterVisitsResult> {
  const { data, error } = await supabase
    .from("visit_requests")
    .select(
      `
        id,
        listing_id,
        landlord_id,
        visit_date,
        start_time,
        end_time,
        attendees,
        message,
        status,
        decline_reason,
        created_at,
        listing:${LISTING_FK}(id, title, address, monthly_rent),
        landlord:${LANDLORD_FK}(id, full_name, contact_number)
      `,
    )
    .eq("renter_id", renterId)
    .order("visit_date", { ascending: true })
    .order("start_time", { ascending: true });

  if (error) {
    console.error("Load renter visits error:", error);
    return { ok: false, visits: [] };
  }

  return {
    ok: true,
    visits: (data ?? []).map((row) => ({
      id: row.id,
      listingId: row.listing_id,
      listingTitle: row.listing?.title?.trim() || "Listing",
      listingAddress: row.listing?.address?.trim() || "",
      monthlyRent: row.listing?.monthly_rent ?? 0,
      landlordId: row.landlord_id,
      landlordName: row.landlord?.full_name?.trim() || "Landlord",
      landlordPhone: row.landlord?.contact_number?.trim() || null,
      visitDate: row.visit_date,
      startTime: row.start_time,
      endTime: row.end_time,
      attendees: row.attendees,
      message: row.message ?? null,
      status: row.status as VisitStatus,
      declineReason: row.decline_reason ?? null,
      createdAt: row.created_at,
    })),
  };
}

/**
 * Cancels a pending or confirmed visit request (#114). Filters by the
 * status shown on the card (`expectedStatus`) so concurrent changes return no
 * row (`already_changed`). The database trigger (0017) enforces the
 * Philippine-time start check.
 */
export async function cancelVisitRequest(
  supabase: SupabaseClient<Database>,
  values: CancelVisitInput,
  expectedStatus?: "pending" | "confirmed",
): Promise<CancelVisitResult> {
  const parsed = cancelVisitSchema.safeParse(values);
  if (!parsed.success) {
    return cannotCancelVisit("invalid_input", parsed.error.issues[0]?.message);
  }

  const baseQuery = supabase
    .from("visit_requests")
    .update({ status: "cancelled" })
    .eq("id", parsed.data.visitId);

  const filteredQuery = expectedStatus
    ? baseQuery.eq("status", expectedStatus)
    : baseQuery.in("status", ["pending", "confirmed"]);

  const { data: updated, error } = await filteredQuery
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Cancel visit request error:", error);
    return cannotCancelVisit(
      error.code === "42501" ? "not_allowed" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotCancelVisit("already_changed");
}
