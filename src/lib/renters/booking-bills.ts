import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  addBillActionSchema,
  billActionSchema,
  editBillActionSchema,
  markBillPaidSchema,
  type AddBillActionInput,
  type BillActionInput,
  type EditBillActionInput,
  type MarkBillPaidInput,
} from "@/lib/validations/bill";

export type BillMutationReason =
  | "not_signed_in"
  | "invalid_input"
  | "already_changed"
  | "not_allowed"
  | "save_failed";

export type BillMutationResult =
  { ok: true } | { ok: false; reason: BillMutationReason; error: string };

const MESSAGES: Record<BillMutationReason, string> = {
  not_signed_in: "You've been logged out. Log in again and try again.",
  invalid_input: "Please check the bill details and try again.",
  already_changed: "This bill changed in the meantime. Refresh and try again.",
  not_allowed: "You don't have permission to update this bill.",
  save_failed: "We couldn't save this bill. Please try again.",
};

export function cannotMutateBill(
  reason: BillMutationReason,
  error = MESSAGES[reason],
): BillMutationResult {
  return { ok: false, reason, error };
}

async function requireAuthenticatedUser(supabase: SupabaseClient<Database>) {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;
  return user;
}

/** Inserts an unpaid bill on a landlord's `reserved` or `active` booking (#384). */
export async function addBookingBill(
  supabase: SupabaseClient<Database>,
  values: AddBillActionInput,
): Promise<BillMutationResult> {
  const parsed = addBillActionSchema.safeParse(values);
  if (!parsed.success) {
    return cannotMutateBill("invalid_input", parsed.error.issues[0]?.message);
  }

  const user = await requireAuthenticatedUser(supabase);
  if (!user) return cannotMutateBill("not_signed_in");

  // Trigger 0029 (`set_booking_bill_parties`) replaces landlord_id and renter_id
  // from booking_id; we send user.id to satisfy the generated Insert type.
  const { error } = await supabase.from("booking_bills").insert({
    booking_id: parsed.data.bookingId,
    landlord_id: user.id,
    renter_id: user.id,
    category: parsed.data.category,
    label: parsed.data.label,
    amount: parsed.data.amount,
    due_date: parsed.data.dueDate,
    note: parsed.data.note,
  });

  if (error) {
    console.error("Add booking bill error:", error);
    return cannotMutateBill(
      error.code === "42501" ? "not_allowed" : "save_failed",
    );
  }

  return { ok: true };
}

/** Updates an `unpaid` bill's details, guarding against concurrent status changes (#384). */
export async function editBookingBill(
  supabase: SupabaseClient<Database>,
  values: EditBillActionInput,
): Promise<BillMutationResult> {
  const parsed = editBillActionSchema.safeParse(values);
  if (!parsed.success) {
    return cannotMutateBill("invalid_input", parsed.error.issues[0]?.message);
  }

  const user = await requireAuthenticatedUser(supabase);
  if (!user) return cannotMutateBill("not_signed_in");

  const { data: updated, error } = await supabase
    .from("booking_bills")
    .update({
      category: parsed.data.category,
      label: parsed.data.label,
      amount: parsed.data.amount,
      due_date: parsed.data.dueDate,
      note: parsed.data.note,
    })
    .eq("id", parsed.data.billId)
    .eq("status", "unpaid")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Edit booking bill error:", error);
    return cannotMutateBill(
      error.code === "42501" ? "not_allowed" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotMutateBill("already_changed");
}

/** Marks an `unpaid` bill as `paid` with method and optional reference (#384). */
export async function markBookingBillPaid(
  supabase: SupabaseClient<Database>,
  values: MarkBillPaidInput,
): Promise<BillMutationResult> {
  const parsed = markBillPaidSchema.safeParse(values);
  if (!parsed.success) {
    return cannotMutateBill("invalid_input", parsed.error.issues[0]?.message);
  }

  const user = await requireAuthenticatedUser(supabase);
  if (!user) return cannotMutateBill("not_signed_in");

  const { data: updated, error } = await supabase
    .from("booking_bills")
    .update({
      status: "paid",
      payment_method: parsed.data.paymentMethod,
      payment_reference: parsed.data.paymentReference,
    })
    .eq("id", parsed.data.billId)
    .eq("status", "unpaid")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Mark booking bill paid error:", error);
    return cannotMutateBill(
      error.code === "42501" ? "not_allowed" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotMutateBill("already_changed");
}

/** Undoes a mistaken `paid` mark (`paid` -> `unpaid`, trigger clears payment fields). */
export async function undoBookingBillPaid(
  supabase: SupabaseClient<Database>,
  values: BillActionInput,
): Promise<BillMutationResult> {
  const parsed = billActionSchema.safeParse(values);
  if (!parsed.success) {
    return cannotMutateBill("invalid_input", parsed.error.issues[0]?.message);
  }

  const user = await requireAuthenticatedUser(supabase);
  if (!user) return cannotMutateBill("not_signed_in");

  const { data: updated, error } = await supabase
    .from("booking_bills")
    .update({ status: "unpaid" })
    .eq("id", parsed.data.billId)
    .eq("status", "paid")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Undo booking bill paid error:", error);
    return cannotMutateBill(
      error.code === "42501" ? "not_allowed" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotMutateBill("already_changed");
}

/** Voids an `unpaid` bill (`unpaid` -> `void`, final). */
export async function voidBookingBill(
  supabase: SupabaseClient<Database>,
  values: BillActionInput,
): Promise<BillMutationResult> {
  const parsed = billActionSchema.safeParse(values);
  if (!parsed.success) {
    return cannotMutateBill("invalid_input", parsed.error.issues[0]?.message);
  }

  const user = await requireAuthenticatedUser(supabase);
  if (!user) return cannotMutateBill("not_signed_in");

  const { data: updated, error } = await supabase
    .from("booking_bills")
    .update({ status: "void" })
    .eq("id", parsed.data.billId)
    .eq("status", "unpaid")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Void booking bill error:", error);
    return cannotMutateBill(
      error.code === "42501" ? "not_allowed" : "save_failed",
    );
  }

  return updated ? { ok: true } : cannotMutateBill("already_changed");
}
