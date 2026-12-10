import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  declineVisitSchema,
  visitRequestIdSchema,
  type DeclineVisitInput,
  type VisitRequestIdInput,
} from "@/lib/validations/visit-request";

export type AnswerVisitReason =
  | "not_signed_in"
  | "invalid_input"
  | "already_answered"
  | "already_started"
  | "not_started"
  | "not_allowed"
  | "save_failed";

export type AnswerVisitResult =
  { ok: true } | { ok: false; reason: AnswerVisitReason; message: string };

const MESSAGES: Record<AnswerVisitReason, string> = {
  not_signed_in: "You've been logged out. Log in again and try again.",
  invalid_input: "Invalid visit request.",
  already_answered:
    "This visit request was already updated or cancelled in the meantime.",
  already_started:
    "This visit time has already passed, so it can't be confirmed anymore.",
  not_started: "This visit hasn't started yet (Philippine time).",
  not_allowed: "You don't have permission to update this visit request.",
  save_failed: "We couldn't update this visit request. Please try again.",
};

export function cannotAnswerVisit(
  reason: AnswerVisitReason,
  message = MESSAGES[reason],
): AnswerVisitResult {
  return { ok: false, reason, message };
}

function mapUpdateError(error: { code?: string }): AnswerVisitResult {
  return cannotAnswerVisit(
    error.code === "42501" ? "not_allowed" : "save_failed",
  );
}

/**
 * Confirms a pending visit request (#111). Filters by `.eq("status", "pending")`
 * so concurrent updates return `already_answered` instead of overwriting.
 */
export async function confirmVisitRequest(
  supabase: SupabaseClient<Database>,
  values: VisitRequestIdInput,
): Promise<AnswerVisitResult> {
  const parsed = visitRequestIdSchema.safeParse(values);
  if (!parsed.success) {
    return cannotAnswerVisit("invalid_input", parsed.error.issues[0]?.message);
  }

  const { data: updated, error } = await supabase
    .from("visit_requests")
    .update({ status: "confirmed" })
    .eq("id", parsed.data.visitId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Confirm visit request error:", error);
    return cannotAnswerVisit(
      error.code === "42501" ? "already_started" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotAnswerVisit("already_answered");
}

/**
 * Declines a pending visit request with an optional reason (#111). Empty
 * reasons become `null` so 0017's CHECK rule passes.
 */
export async function declineVisitRequest(
  supabase: SupabaseClient<Database>,
  values: DeclineVisitInput,
): Promise<AnswerVisitResult> {
  const parsed = declineVisitSchema.safeParse(values);
  if (!parsed.success) {
    return cannotAnswerVisit("invalid_input", parsed.error.issues[0]?.message);
  }

  const { data: updated, error } = await supabase
    .from("visit_requests")
    .update({
      status: "declined",
      decline_reason: parsed.data.reason,
    })
    .eq("id", parsed.data.visitId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Decline visit request error:", error);
    return mapUpdateError(error);
  }

  return updated ? { ok: true } : cannotAnswerVisit("already_answered");
}

/**
 * Marks a confirmed visit as completed (#123). Filters by `.eq("status", "confirmed")`
 * so concurrent updates return no row (`already_answered`) instead of overwriting.
 * The database trigger (0017) enforces ownership and Philippine-time start check.
 */
export async function completeVisitRequest(
  supabase: SupabaseClient<Database>,
  values: VisitRequestIdInput,
): Promise<AnswerVisitResult> {
  const parsed = visitRequestIdSchema.safeParse(values);
  if (!parsed.success) {
    return cannotAnswerVisit("invalid_input", parsed.error.issues[0]?.message);
  }

  const { data: updated, error } = await supabase
    .from("visit_requests")
    .update({ status: "completed" })
    .eq("id", parsed.data.visitId)
    .eq("status", "confirmed")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Complete visit request error:", error);
    return cannotAnswerVisit(
      error.code === "42501" ? "not_started" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotAnswerVisit("already_answered");
}

/**
 * Marks a confirmed visit as no-show (#327). Filters by `.eq("status", "confirmed")`
 * and relies on 0027's trigger to enforce ownership and Philippine-time start check.
 */
export async function markVisitNoShow(
  supabase: SupabaseClient<Database>,
  values: VisitRequestIdInput,
): Promise<AnswerVisitResult> {
  const parsed = visitRequestIdSchema.safeParse(values);
  if (!parsed.success) {
    return cannotAnswerVisit("invalid_input", parsed.error.issues[0]?.message);
  }

  const { data: updated, error } = await supabase
    .from("visit_requests")
    .update({ status: "no_show" })
    .eq("id", parsed.data.visitId)
    .eq("status", "confirmed")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Mark visit no-show error:", error);
    return cannotAnswerVisit(
      error.code === "42501" ? "not_started" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotAnswerVisit("already_answered");
}
