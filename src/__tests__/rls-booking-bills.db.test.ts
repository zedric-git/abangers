/**
 * RLS & trigger test for public.booking_bills (S3-18.1 / #383).
 *
 * Checks supabase/migrations/0029_create_booking_bills.sql:
 * - Reading: landlords see bills on their own bookings only; renters see
 *   their own bills only; admin sees none; anon gets 42501.
 * - Inserting: only the booking's landlord, only on 'reserved' or 'active'
 *   bookings, only as 'unpaid' with null payment fields; forged
 *   landlord_id/renter_id are replaced by the trigger; billing another
 *   landlord's booking fails with 42501; renter/admin/anon get 42501.
 * - Updating: landlord1 can edit unpaid bills, mark unpaid -> paid
 *   (payment_method required, paid_at set by trigger), undo paid -> unpaid
 *   (clears payment fields), and void unpaid -> void; forbidden transitions,
 *   editing paid/void bills, and non-granted columns raise 42501; cross-user
 *   updates match 0 rows; existing unpaid bills remain settleable after a
 *   booking moves to completed or cancelled.
 * - Deleting: nobody has DELETE permission (42501).
 *
 * Run with: npm run test:db
 */

import { beforeAll, describe, expect, it } from "vitest";
import {
  ADMIN_EMAIL,
  LANDLORD_A_EMAIL,
  LANDLORD_B_EMAIL,
  RENTER_B_EMAIL,
  RENTER_EMAIL,
  newClient,
  signedInAs,
  type SeedUser,
} from "./db-helpers";

const TABLE = "booking_bills";

const SEED_BOOKING_1 = "d1b2c3d4-0000-4000-8000-000000000001";
const SEED_BILL_PAID = "31b2c3d4-0000-4000-8000-000000000001";
const SEED_BILL_UNPAID = "31b2c3d4-0000-4000-8000-000000000002";
const SEED_BILL_OVERDUE = "31b2c3d4-0000-4000-8000-000000000003";
const SEED_BILL_VOID = "31b2c3d4-0000-4000-8000-000000000004";
const SEED_BILL_RESERVE_DEPOSIT = "31b2c3d4-0000-4000-8000-000000000005";
const SEED_BILL_COMPLETED = "31b2c3d4-0000-4000-8000-000000000006";

let renterA: SeedUser;
let renterB: SeedUser;
let landlordA: SeedUser;
let landlordB: SeedUser;
let admin: SeedUser;

beforeAll(async () => {
  [renterA, renterB, landlordA, landlordB, admin] = await Promise.all([
    signedInAs(RENTER_EMAIL),
    signedInAs(RENTER_B_EMAIL),
    signedInAs(LANDLORD_A_EMAIL),
    signedInAs(LANDLORD_B_EMAIL),
    signedInAs(ADMIN_EMAIL),
  ]);
});

async function createTempListingWithBooking(
  landlord: SeedUser,
  renter: SeedUser,
  title: string,
) {
  const { data: listing, error: listingErr } = await landlord.client
    .from("listings")
    .insert({
      landlord_id: landlord.userId,
      title,
      monthly_rent: 4000,
      available_rooms: 2,
      total_rooms: 2,
      city: "Cebu City",
      property_type: "Boarding House",
      occupancy_type: "Bedspace",
      allowed_gender: "Any / Co-ed",
      address: "Test St, Cebu City",
      contact_info: "09175550101",
      availability_status: "available",
    })
    .select("id")
    .single();

  expect(listingErr).toBeNull();
  const listingId = listing!.id;

  const { data: booking, error: bookingErr } = await renter.client
    .from("bookings")
    .insert({ renter_id: renter.userId, listing_id: listingId })
    .select("id")
    .single();

  expect(bookingErr).toBeNull();

  return { listingId, bookingId: booking!.id };
}

describe("booking_bills: reading", () => {
  it("landlords read only bills on their own bookings", async () => {
    const { data: aRows, error: aErr } = await landlordA.client
      .from(TABLE)
      .select("id");
    expect(aErr).toBeNull();
    const aIds = aRows?.map((r) => r.id) ?? [];
    expect(aIds).toContain(SEED_BILL_PAID);
    expect(aIds).toContain(SEED_BILL_UNPAID);
    expect(aIds).toContain(SEED_BILL_OVERDUE);
    expect(aIds).toContain(SEED_BILL_VOID);
    expect(aIds).not.toContain(SEED_BILL_RESERVE_DEPOSIT);
    expect(aIds).not.toContain(SEED_BILL_COMPLETED);

    const { data: bRows, error: bErr } = await landlordB.client
      .from(TABLE)
      .select("id");
    expect(bErr).toBeNull();
    const bIds = bRows?.map((r) => r.id) ?? [];
    expect(bIds).toContain(SEED_BILL_RESERVE_DEPOSIT);
    expect(bIds).toContain(SEED_BILL_COMPLETED);
    expect(bIds).not.toContain(SEED_BILL_PAID);
  });

  it("renters read only their own bills", async () => {
    const { data: r1Rows, error: r1Err } = await renterA.client
      .from(TABLE)
      .select("id, renter_id");
    expect(r1Err).toBeNull();
    expect(r1Rows?.every((r) => r.renter_id === renterA.userId)).toBe(true);
    const r1Ids = r1Rows?.map((r) => r.id) ?? [];
    expect(r1Ids).toContain(SEED_BILL_PAID);
    expect(r1Ids).toContain(SEED_BILL_COMPLETED);
    expect(r1Ids).not.toContain(SEED_BILL_RESERVE_DEPOSIT);

    const { data: r2Rows, error: r2Err } = await renterB.client
      .from(TABLE)
      .select("id, renter_id");
    expect(r2Err).toBeNull();
    expect(r2Rows?.every((r) => r.renter_id === renterB.userId)).toBe(true);
    const r2Ids = r2Rows?.map((r) => r.id) ?? [];
    expect(r2Ids).toContain(SEED_BILL_RESERVE_DEPOSIT);
    expect(r2Ids).not.toContain(SEED_BILL_PAID);
  });

  it("admin reads none and anon gets 42501", async () => {
    const { data: adminRows, error: adminErr } = await admin.client
      .from(TABLE)
      .select("id");
    expect(adminErr).toBeNull();
    expect(adminRows).toEqual([]);

    const anon = newClient();
    const { error: anonErr } = await anon.from(TABLE).select("id");
    expect(anonErr?.code).toBe("42501");
  });
});

describe("booking_bills: inserting, triggers, transitions, and grants", () => {
  it("supports landlord add, edit, pay, undo, void, forged-party override, and rejects bad writes", async () => {
    const { listingId, bookingId } = await createTempListingWithBooking(
      landlordA,
      renterA,
      "Temp Bills Lifecycle Listing",
    );

    try {
      // Forged landlord_id and renter_id are replaced by the booking's parties.
      const { data: created, error: createErr } = await landlordA.client
        .from(TABLE)
        .insert({
          booking_id: bookingId,
          landlord_id: landlordB.userId,
          renter_id: renterB.userId,
          category: "electricity",
          label: "Electricity (Sub-meter)",
          amount: 850,
          due_date: "2026-12-20",
          note: "71 kWh @ ₱12/kWh",
        })
        .select("*")
        .single();

      expect(createErr).toBeNull();
      expect(created?.landlord_id).toBe(landlordA.userId);
      expect(created?.renter_id).toBe(renterA.userId);
      expect(created?.status).toBe("unpaid");
      expect(created?.paid_at).toBeNull();
      expect(created?.payment_method).toBeNull();
      expect(created?.payment_reference).toBeNull();

      // Wait briefly so updated_at strictly advances on update.
      await new Promise((r) => setTimeout(r, 15));

      // Edit unpaid bill details.
      const { data: edited, error: editErr } = await landlordA.client
        .from(TABLE)
        .update({
          category: "water",
          label: "Water Utility (Updated)",
          amount: 320.5,
          due_date: "2026-12-22",
          note: "Corrected meter reading",
        })
        .eq("id", created!.id)
        .select("*")
        .single();

      expect(editErr).toBeNull();
      expect(edited?.category).toBe("water");
      expect(edited?.label).toBe("Water Utility (Updated)");
      expect(Number(edited?.amount)).toBe(320.5);
      expect(edited?.due_date).toBe("2026-12-22");
      expect(edited?.note).toBe("Corrected meter reading");
      expect(new Date(edited!.updated_at).getTime()).toBeGreaterThan(
        new Date(created!.updated_at).getTime(),
      );

      // Cannot mark paid without payment_method (CHECK -> 23514).
      const missingMethod = await landlordA.client
        .from(TABLE)
        .update({ status: "paid" })
        .eq("id", created!.id);
      expect(missingMethod.error?.code).toBe("23514");

      await new Promise((r) => setTimeout(r, 15));

      // Mark unpaid -> paid (trigger sets paid_at and updated_at advances).
      const { data: paid, error: payErr } = await landlordA.client
        .from(TABLE)
        .update({
          status: "paid",
          payment_method: "gcash",
          payment_reference: "GCASH-12345",
        })
        .eq("id", created!.id)
        .select("*")
        .single();

      expect(payErr).toBeNull();
      expect(paid?.status).toBe("paid");
      expect(paid?.paid_at).not.toBeNull();
      expect(paid?.payment_method).toBe("gcash");
      expect(paid?.payment_reference).toBe("GCASH-12345");
      expect(new Date(paid!.updated_at).getTime()).toBeGreaterThan(
        new Date(edited!.updated_at).getTime(),
      );

      // Paid bill cannot be edited or moved directly to void (42501).
      const editPaid = await landlordA.client
        .from(TABLE)
        .update({ amount: 999 })
        .eq("id", created!.id);
      expect(editPaid.error?.code).toBe("42501");

      const voidPaid = await landlordA.client
        .from(TABLE)
        .update({ status: "void" })
        .eq("id", created!.id);
      expect(voidPaid.error?.code).toBe("42501");

      // Undo paid -> unpaid clears paid_at, payment_method, and payment_reference
      // even if payment fields are sent alongside the undo.
      const { data: undone, error: undoErr } = await landlordA.client
        .from(TABLE)
        .update({
          status: "unpaid",
          payment_method: "cash",
          payment_reference: "SHOULD-CLEAR",
        })
        .eq("id", created!.id)
        .select("*")
        .single();

      expect(undoErr).toBeNull();
      expect(undone?.status).toBe("unpaid");
      expect(undone?.paid_at).toBeNull();
      expect(undone?.payment_method).toBeNull();
      expect(undone?.payment_reference).toBeNull();

      // Void unpaid -> void.
      const { data: voided, error: voidErr } = await landlordA.client
        .from(TABLE)
        .update({ status: "void" })
        .eq("id", created!.id)
        .select("*")
        .single();

      expect(voidErr).toBeNull();
      expect(voided?.status).toBe("void");

      // Void is final (cannot edit or transition to unpaid/paid -> 42501).
      const voidPatches: Record<string, unknown>[] = [
        { status: "unpaid" },
        { status: "paid", payment_method: "cash" },
        { label: "Changed After Void" },
      ];
      for (const patch of voidPatches) {
        const res = await landlordA.client
          .from(TABLE)
          .update(patch)
          .eq("id", created!.id);
        expect(res.error?.code).toBe("42501");
      }

      // Non-granted columns cannot be updated (42501).
      const colPatches: Record<string, unknown>[] = [
        { paid_at: new Date().toISOString() },
        { updated_at: new Date().toISOString() },
        { booking_id: SEED_BOOKING_1 },
        { landlord_id: landlordB.userId },
        { renter_id: renterB.userId },
      ];
      for (const colPatch of colPatches) {
        const res = await landlordA.client
          .from(TABLE)
          .update(colPatch)
          .eq("id", created!.id);
        expect(res.error?.code).toBe("42501");
      }

      // Inserting as paid/void or with payment fields filled is refused (42501).
      const badInserts: Record<string, unknown>[] = [
        {
          booking_id: bookingId,
          category: "rent",
          label: "Pre-paid",
          amount: 1000,
          due_date: "2026-12-20",
          status: "paid",
          paid_at: new Date().toISOString(),
          payment_method: "cash",
        },
        {
          booking_id: bookingId,
          category: "rent",
          label: "Pre-void",
          amount: 1000,
          due_date: "2026-12-20",
          status: "void",
        },
        {
          booking_id: bookingId,
          category: "rent",
          label: "Unpaid with method",
          amount: 1000,
          due_date: "2026-12-20",
          status: "unpaid",
          payment_method: "cash",
        },
      ];
      for (const badInsert of badInserts) {
        const res = await landlordA.client.from(TABLE).insert(badInsert);
        expect(res.error?.code).toBe("42501");
      }

      // Cross-user writes & delete attempts fail cleanly.
      const landlordBOtherUpdate = await landlordB.client
        .from(TABLE)
        .update({ label: "Hijacked" })
        .eq("id", created!.id)
        .select("id");
      expect(landlordBOtherUpdate.error).toBeNull();
      expect(landlordBOtherUpdate.data).toEqual([]);

      const renterUpdate = await renterA.client
        .from(TABLE)
        .update({ label: "Renter Edit" })
        .eq("id", created!.id)
        .select("id");
      expect(renterUpdate.error).toBeNull();
      expect(renterUpdate.data).toEqual([]);

      // Landlord2 cannot bill landlord1's booking (trigger yields NULL parties,
      // then RLS WITH CHECK runs before NOT NULL and refuses with 42501).
      const landlordBBill = await landlordB.client.from(TABLE).insert({
        booking_id: bookingId,
        category: "rent",
        label: "Wrong Landlord",
        amount: 1000,
        due_date: "2026-12-20",
      });
      expect(landlordBBill.error?.code).toBe("42501");

      // Renter, admin, and anon cannot insert (42501).
      for (const caller of [renterA.client, admin.client, newClient()]) {
        const res = await caller.from(TABLE).insert({
          booking_id: bookingId,
          category: "rent",
          label: "Unauthorized Bill",
          amount: 1000,
          due_date: "2026-12-20",
        });
        expect(res.error?.code).toBe("42501");
      }

      // Nobody can delete a bill (42501).
      for (const caller of [
        landlordA.client,
        renterA.client,
        admin.client,
        newClient(),
      ]) {
        const res = await caller.from(TABLE).delete().eq("id", created!.id);
        expect(res.error?.code).toBe("42501");
      }
    } finally {
      await landlordA.client.from("listings").delete().eq("id", listingId);
    }
  });

  it("blocks new bills after completed/cancelled, while allowing existing unpaid bills to be settled", async () => {
    const { listingId, bookingId } = await createTempListingWithBooking(
      landlordA,
      renterA,
      "Temp Bills Stage Rules Listing",
    );

    try {
      // Allowed while reserved.
      const reservedBill = await landlordA.client
        .from(TABLE)
        .insert({
          booking_id: bookingId,
          category: "deposit",
          label: "Reservation Deposit",
          amount: 2000,
          due_date: "2026-12-20",
        })
        .select("id")
        .single();
      expect(reservedBill.error).toBeNull();

      // Move reserved -> active; still allowed to add new bills.
      const moveIn = await landlordA.client
        .from("bookings")
        .update({ status: "active" })
        .eq("id", bookingId);
      expect(moveIn.error).toBeNull();

      const activeBill = await landlordA.client
        .from(TABLE)
        .insert({
          booking_id: bookingId,
          category: "rent",
          label: "First Month Rent",
          amount: 4000,
          due_date: "2026-12-25",
        })
        .select("id")
        .single();
      expect(activeBill.error).toBeNull();

      // End stay: active -> completed. New bills refused (42501), existing unpaid bill still payable.
      const endStay = await landlordA.client
        .from("bookings")
        .update({ status: "completed" })
        .eq("id", bookingId);
      expect(endStay.error).toBeNull();

      const afterCompleteInsert = await landlordA.client.from(TABLE).insert({
        booking_id: bookingId,
        category: "other",
        label: "Late Charge",
        amount: 500,
        due_date: "2026-12-30",
      });
      expect(afterCompleteInsert.error?.code).toBe("42501");

      const settleExisting = await landlordA.client
        .from(TABLE)
        .update({ status: "paid", payment_method: "cash" })
        .eq("id", activeBill.data!.id)
        .select("status")
        .single();
      expect(settleExisting.error).toBeNull();
      expect(settleExisting.data?.status).toBe("paid");

      // Also check reserved -> cancelled blocks new bills (42501).
      const { data: booking2, error: b2Err } = await renterB.client
        .from("bookings")
        .insert({ renter_id: renterB.userId, listing_id: listingId })
        .select("id")
        .single();
      expect(b2Err).toBeNull();

      const cancelB2 = await landlordA.client
        .from("bookings")
        .update({ status: "cancelled" })
        .eq("id", booking2!.id);
      expect(cancelB2.error).toBeNull();

      const afterCancelInsert = await landlordA.client.from(TABLE).insert({
        booking_id: booking2!.id,
        category: "deposit",
        label: "Cancelled Fee",
        amount: 500,
        due_date: "2026-12-30",
      });
      expect(afterCancelInsert.error?.code).toBe("42501");
    } finally {
      await landlordA.client.from("listings").delete().eq("id", listingId);
    }
  });
});
