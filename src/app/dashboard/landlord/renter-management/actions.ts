"use server";

import { revalidatePath } from "next/cache";
import {
  addBookingBill,
  cannotMutateBill,
  editBookingBill,
  markBookingBillPaid,
  undoBookingBillPaid,
  voidBookingBill,
  type BillMutationResult,
} from "@/lib/renters/booking-bills";
import { createClient } from "@/lib/supabase/server";
import {
  cancelBookingReservation,
  cannotUpdateBookingStatus,
  confirmMoveIn,
  endBookingStay,
  type UpdateBookingStatusResult,
} from "@/lib/update-booking-status";
import type {
  AddBillActionInput,
  BillActionInput,
  EditBillActionInput,
  MarkBillPaidInput,
} from "@/lib/validations/bill";
import type { BookingActionInput } from "@/lib/validations/booking";

async function runBookingStatusAction(
  run: (
    supabase: Awaited<ReturnType<typeof createClient>>,
  ) => Promise<UpdateBookingStatusResult>,
): Promise<UpdateBookingStatusResult> {
  try {
    const supabase = await createClient();
    const result = await run(supabase);

    if (result.ok) {
      revalidatePath("/dashboard/landlord/renter-management");
      revalidatePath("/dashboard/landlord/listings", "layout");
      revalidatePath("/dashboard/renter");
      revalidatePath("/dashboard/renter/listings", "layout");
      revalidatePath("/dashboard/renter/bookings");
      revalidatePath("/listings", "layout");
    }

    return result;
  } catch (err) {
    console.error("Booking status action error:", err);
    return cannotUpdateBookingStatus("save_failed");
  }
}

async function runBillMutationAction(
  run: (
    supabase: Awaited<ReturnType<typeof createClient>>,
  ) => Promise<BillMutationResult>,
): Promise<BillMutationResult> {
  try {
    const supabase = await createClient();
    const result = await run(supabase);

    if (result.ok) {
      revalidatePath("/dashboard/landlord/renter-management");
      revalidatePath("/dashboard/renter/bookings");
    }

    return result;
  } catch (err) {
    console.error("Booking bill action error:", err);
    return cannotMutateBill("save_failed");
  }
}

/** Confirms move-in for a `reserved` booking (`reserved` -> `active`, #363). */
export async function confirmMoveInAction(
  input: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return runBookingStatusAction((supabase) => confirmMoveIn(supabase, input));
}

/** Cancels a `reserved` booking (`reserved` -> `cancelled`, #363). */
export async function cancelReservationAction(
  input: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return runBookingStatusAction((supabase) =>
    cancelBookingReservation(supabase, input),
  );
}

/** Ends an `active` stay (`active` -> `completed`, #363). */
export async function endStayAction(
  input: BookingActionInput,
): Promise<UpdateBookingStatusResult> {
  return runBookingStatusAction((supabase) => endBookingStay(supabase, input));
}

/** Adds an unpaid bill to a `reserved` or `active` booking (#384). */
export async function addBillAction(
  input: AddBillActionInput,
): Promise<BillMutationResult> {
  return runBillMutationAction((supabase) => addBookingBill(supabase, input));
}

/** Edits an unpaid bill's details (#384). */
export async function editBillAction(
  input: EditBillActionInput,
): Promise<BillMutationResult> {
  return runBillMutationAction((supabase) => editBookingBill(supabase, input));
}

/** Marks an unpaid bill as paid with method and optional reference (#384). */
export async function markBillPaidAction(
  input: MarkBillPaidInput,
): Promise<BillMutationResult> {
  return runBillMutationAction((supabase) =>
    markBookingBillPaid(supabase, input),
  );
}

/** Undoes a mistaken paid mark (`paid` -> `unpaid`, #384). */
export async function undoBillPaidAction(
  input: BillActionInput,
): Promise<BillMutationResult> {
  return runBillMutationAction((supabase) =>
    undoBookingBillPaid(supabase, input),
  );
}

/** Voids an unpaid bill (`unpaid` -> `void`, #384). */
export async function voidBillAction(
  input: BillActionInput,
): Promise<BillMutationResult> {
  return runBillMutationAction((supabase) => voidBookingBill(supabase, input));
}
