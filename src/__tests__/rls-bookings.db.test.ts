/**
 * RLS & trigger test for public.bookings (S3-10.1 / #127, S3-13.3 / #362).
 *
 * Checks supabase/migrations/0020_create_bookings.sql and 0028_booking_stages.sql:
 * - Reading: renters see only their own bookings; landlords see only bookings
 *   on their own listings; admin sees none; anon gets 42501.
 * - Inserting: only renters, only for themselves, not on fully_occupied
 *   listings; landlords, admin, and anon get 42501.
 * - Triggers: decrements available_rooms and sets fully_occupied at 0;
 *   refuses with 42501 when available_rooms = 0; 23505 on duplicate reserved/
 *   active booking rolls back the trigger's update.
 * - Stage transitions (0028): reserved -> active -> completed or
 *   reserved -> cancelled; room given back up to total_rooms; fully_occupied
 *   becomes almost_full; column-scoped update grant; re-booking allowed after
 *   cancel/complete.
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

const TABLE = "bookings";
const SEED_BOOKING_1 = "d1b2c3d4-0000-4000-8000-000000000001";
const SEED_BOOKING_2 = "d1b2c3d4-0000-4000-8000-000000000002";
const SEED_BOOKING_3 = "d1b2c3d4-0000-4000-8000-000000000003";
const SEED_BOOKING_4 = "d1b2c3d4-0000-4000-8000-000000000004";
const SEED_BOOKING_5 = "d1b2c3d4-0000-4000-8000-000000000005";

const ABELLANA_BUNK_HOUSE = "a1b2c3d4-0000-4000-8000-000000000001";
const IT_PARK_STUDIO_UNITS = "a1b2c3d4-0000-4000-8000-000000000003";
const MABOLO_SINGLE_ROOMS = "a1b2c3d4-0000-4000-8000-000000000006";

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

describe("bookings: reading", () => {
  it("renters read only their own bookings", async () => {
    const { data, error } = await renterA.client
      .from(TABLE)
      .select("id, renter_id");
    expect(error).toBeNull();
    expect(data?.every((r) => r.renter_id === renterA.userId)).toBe(true);
    expect(data?.map((r) => r.id)).toContain(SEED_BOOKING_1);
    expect(data?.map((r) => r.id)).not.toContain(SEED_BOOKING_2);
  });

  it("landlords read only bookings on their own listings", async () => {
    const { data: aRows, error: aErr } = await landlordA.client
      .from(TABLE)
      .select("id");
    expect(aErr).toBeNull();
    expect(aRows?.map((r) => r.id)).toContain(SEED_BOOKING_1);
    expect(aRows?.map((r) => r.id)).toContain(SEED_BOOKING_3);
    expect(aRows?.map((r) => r.id)).not.toContain(SEED_BOOKING_2);

    const { data: bRows, error: bErr } = await landlordB.client
      .from(TABLE)
      .select("id");
    expect(bErr).toBeNull();
    expect(bRows?.map((r) => r.id)).toContain(SEED_BOOKING_2);
    expect(bRows?.map((r) => r.id)).toContain(SEED_BOOKING_4);
    expect(bRows?.map((r) => r.id)).toContain(SEED_BOOKING_5);
    expect(bRows?.map((r) => r.id)).not.toContain(SEED_BOOKING_1);
    expect(bRows?.map((r) => r.id)).not.toContain(SEED_BOOKING_3);
  });

  it("admin reads no bookings and anon gets 42501", async () => {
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

describe("bookings: inserting and trigger", () => {
  it("blocks fully_occupied listings and anon", async () => {
    const { error: fullListing } = await renterB.client.from(TABLE).insert({
      renter_id: renterB.userId,
      listing_id: IT_PARK_STUDIO_UNITS,
    });
    expect(fullListing?.code).toBe("42501");
    expect(fullListing?.message).toContain("no rooms left");

    const anon = newClient();
    const { error: anonErr } = await anon.from(TABLE).insert({
      renter_id: renterA.userId,
      listing_id: ABELLANA_BUNK_HOUSE,
    });
    expect(anonErr?.code).toBe("42501");
  });

  it("blocks non-renters, wrong renter_id, and non-reserved statuses on insert", async () => {
    const { data: tempListing, error: createErr } = await landlordA.client
      .from("listings")
      .insert({
        landlord_id: landlordA.userId,
        title: "Temp Insert Guard Test Listing",
        monthly_rent: 3000,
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

    expect(createErr).toBeNull();
    const tempId = tempListing!.id;

    try {
      // Omit status so default 'reserved' passes status check and RLS tests
      // role and renter_id directly (isolated on temp listing).
      for (const user of [landlordA, admin]) {
        const { error } = await user.client.from(TABLE).insert({
          renter_id: user.userId,
          listing_id: tempId,
        });
        expect(error?.code).toBe("42501");
      }

      const { error: wrongRenter } = await renterA.client.from(TABLE).insert({
        renter_id: renterB.userId,
        listing_id: tempId,
      });
      expect(wrongRenter?.code).toBe("42501");

      for (const status of ["active", "cancelled", "completed"] as const) {
        const { error } = await renterA.client.from(TABLE).insert({
          renter_id: renterA.userId,
          listing_id: tempId,
          status,
        });
        expect(error?.code).toBe("42501");
      }

      const { data: afterBlockedInserts } = await landlordA.client
        .from("listings")
        .select("available_rooms, availability_status")
        .eq("id", tempId)
        .single();
      expect(afterBlockedInserts).toEqual({
        available_rooms: 2,
        availability_status: "available",
      });
    } finally {
      await landlordA.client.from("listings").delete().eq("id", tempId);
    }
  });

  it("refuses duplicate booking per renter per listing (23505) without changing rooms", async () => {
    const { data: before } = await landlordB.client
      .from("listings")
      .select("available_rooms")
      .eq("id", MABOLO_SINGLE_ROOMS)
      .single();

    const { error } = await renterB.client.from(TABLE).insert({
      renter_id: renterB.userId,
      listing_id: MABOLO_SINGLE_ROOMS,
    });
    expect(error?.code).toBe("23505");
    expect(error?.message).toContain("bookings_one_per_renter_listing");

    const { data: after } = await landlordB.client
      .from("listings")
      .select("available_rooms")
      .eq("id", MABOLO_SINGLE_ROOMS)
      .single();
    expect(after?.available_rooms).toBe(before?.available_rooms);
  });

  it("decrements available_rooms, sets fully_occupied at 0, and trigger refuses at 0", async () => {
    const { data: tempListing, error: createErr } = await landlordA.client
      .from("listings")
      .insert({
        landlord_id: landlordA.userId,
        title: "Temp Booking Test Listing",
        monthly_rent: 3000,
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

    expect(createErr).toBeNull();
    const tempId = tempListing!.id;

    try {
      const first = await renterA.client
        .from(TABLE)
        .insert({ renter_id: renterA.userId, listing_id: tempId });
      expect(first.error).toBeNull();

      const afterFirst = await landlordA.client
        .from("listings")
        .select("available_rooms, availability_status")
        .eq("id", tempId)
        .single();
      expect(afterFirst.data).toEqual({
        available_rooms: 1,
        availability_status: "available",
      });

      // Policy check: marking fully_occupied while rooms remain (1 left)
      // blocks booking via RLS (42501) and rolls back the trigger's update.
      await landlordA.client
        .from("listings")
        .update({ availability_status: "fully_occupied" })
        .eq("id", tempId);

      const blockedByPolicy = await renterB.client
        .from(TABLE)
        .insert({ renter_id: renterB.userId, listing_id: tempId });
      expect(blockedByPolicy.error?.code).toBe("42501");
      expect(blockedByPolicy.error?.message).toContain("row-level security");

      const afterPolicyRefusal = await landlordA.client
        .from("listings")
        .select("available_rooms, availability_status")
        .eq("id", tempId)
        .single();
      expect(afterPolicyRefusal.data).toEqual({
        available_rooms: 1,
        availability_status: "fully_occupied",
      });

      await landlordA.client
        .from("listings")
        .update({ availability_status: "available" })
        .eq("id", tempId);

      const second = await renterB.client
        .from(TABLE)
        .insert({ renter_id: renterB.userId, listing_id: tempId });
      expect(second.error).toBeNull();

      const afterSecond = await landlordA.client
        .from("listings")
        .select("available_rooms, availability_status")
        .eq("id", tempId)
        .single();
      expect(afterSecond.data).toEqual({
        available_rooms: 0,
        availability_status: "fully_occupied",
      });

      // Reset status to available while available_rooms = 0 so the trigger's
      // own 42501 refusal is tested directly (runs before the unique index).
      await landlordA.client
        .from("listings")
        .update({ availability_status: "available" })
        .eq("id", tempId);

      const third = await renterA.client
        .from(TABLE)
        .insert({ renter_id: renterA.userId, listing_id: tempId });
      expect(third.error?.code).toBe("42501");
      expect(third.error?.message).toContain("no rooms left");
    } finally {
      await landlordA.client.from("listings").delete().eq("id", tempId);
    }
  });
});

describe("bookings: stage transitions and room return (0028)", () => {
  it("enforces stage transitions, ownership/role rules, column grants, re-booking, and room counts", async () => {
    const { data: tempListing, error: createErr } = await landlordA.client
      .from("listings")
      .insert({
        landlord_id: landlordA.userId,
        title: "Temp Booking Stages Test Listing",
        monthly_rent: 3500,
        available_rooms: 2,
        total_rooms: 2,
        city: "Cebu City",
        property_type: "Boarding House",
        occupancy_type: "Bedspace",
        allowed_gender: "Any / Co-ed",
        address: "Test Ave, Cebu City",
        contact_info: "09175550101",
        availability_status: "available",
      })
      .select("id")
      .single();

    expect(createErr).toBeNull();
    const tempId = tempListing!.id;

    try {
      // 1. Renter A inserts -> defaults to 'reserved' (-1 room -> 1 left).
      const { data: bookingA1, error: insertA1Err } = await renterA.client
        .from(TABLE)
        .insert({ renter_id: renterA.userId, listing_id: tempId })
        .select("id, status")
        .single();
      expect(insertA1Err).toBeNull();
      expect(bookingA1?.status).toBe("reserved");

      // Landlord confirms move-in (reserved -> active), room count unchanged.
      const moveInRes = await landlordA.client
        .from(TABLE)
        .update({ status: "active" })
        .eq("id", bookingA1!.id)
        .select("id, status")
        .single();
      expect(moveInRes.error).toBeNull();
      expect(moveInRes.data?.status).toBe("active");

      const afterMoveIn = await landlordA.client
        .from("listings")
        .select("available_rooms, availability_status")
        .eq("id", tempId)
        .single();
      expect(afterMoveIn.data).toEqual({
        available_rooms: 1,
        availability_status: "available",
      });

      // 2. Renter B takes the last room -> 0 left, fully_occupied.
      const { data: bookingB1, error: insertB1Err } = await renterB.client
        .from(TABLE)
        .insert({ renter_id: renterB.userId, listing_id: tempId })
        .select("id, status")
        .single();
      expect(insertB1Err).toBeNull();
      expect(bookingB1?.status).toBe("reserved");

      // Landlord cancels B1 (reserved -> cancelled) -> +1 room, fully_occupied -> almost_full.
      const landlordCancel = await landlordA.client
        .from(TABLE)
        .update({ status: "cancelled" })
        .eq("id", bookingB1!.id)
        .select("id, status")
        .single();
      expect(landlordCancel.error).toBeNull();
      expect(landlordCancel.data?.status).toBe("cancelled");

      const afterCancel = await landlordA.client
        .from("listings")
        .select("available_rooms, availability_status")
        .eq("id", tempId)
        .single();
      expect(afterCancel.data).toEqual({
        available_rooms: 1,
        availability_status: "almost_full",
      });

      // Landlord ends A1 stay (active -> completed) -> +1 room (2), status stays almost_full.
      const endStay = await landlordA.client
        .from(TABLE)
        .update({ status: "completed" })
        .eq("id", bookingA1!.id)
        .select("id, status")
        .single();
      expect(endStay.error).toBeNull();
      expect(endStay.data?.status).toBe("completed");

      const afterEndStay = await landlordA.client
        .from("listings")
        .select("available_rooms, availability_status")
        .eq("id", tempId)
        .single();
      expect(afterEndStay.data).toEqual({
        available_rooms: 2,
        availability_status: "almost_full",
      });

      // 3. Renter B re-books after cancel, tries forbidden transitions, then cancels own reserved booking.
      const { data: bookingB2, error: insertB2Err } = await renterB.client
        .from(TABLE)
        .insert({ renter_id: renterB.userId, listing_id: tempId })
        .select("id")
        .single();
      expect(insertB2Err).toBeNull();

      // Renter cannot hold two reserved/active bookings on the same listing (23505).
      const dupBooking = await renterB.client
        .from(TABLE)
        .insert({ renter_id: renterB.userId, listing_id: tempId });
      expect(dupBooking.error?.code).toBe("23505");
      expect(dupBooking.error?.message).toContain(
        "bookings_one_per_renter_listing",
      );

      // Renter cannot confirm move-in or end stay (42501).
      const renterMoveIn = await renterB.client
        .from(TABLE)
        .update({ status: "active" })
        .eq("id", bookingB2!.id);
      expect(renterMoveIn.error?.code).toBe("42501");

      const renterComplete = await renterB.client
        .from(TABLE)
        .update({ status: "completed" })
        .eq("id", bookingB2!.id);
      expect(renterComplete.error?.code).toBe("42501");

      // Renter cancels own reserved booking (+1 room back to 2).
      const renterCancel = await renterB.client
        .from(TABLE)
        .update({ status: "cancelled" })
        .eq("id", bookingB2!.id)
        .select("id, status")
        .single();
      expect(renterCancel.error).toBeNull();
      expect(renterCancel.data?.status).toBe("cancelled");

      const afterRenterCancel = await landlordA.client
        .from("listings")
        .select("available_rooms")
        .eq("id", tempId)
        .single();
      expect(afterRenterCancel.data?.available_rooms).toBe(2);

      // 4. Renter A re-books after completed, landlord moves to active; renter cannot cancel or complete active.
      const { data: bookingA2, error: insertA2Err } = await renterA.client
        .from(TABLE)
        .insert({ renter_id: renterA.userId, listing_id: tempId })
        .select("id")
        .single();
      expect(insertA2Err).toBeNull();

      const moveInA2 = await landlordA.client
        .from(TABLE)
        .update({ status: "active" })
        .eq("id", bookingA2!.id);
      expect(moveInA2.error).toBeNull();

      const cancelActive = await renterA.client
        .from(TABLE)
        .update({ status: "cancelled" })
        .eq("id", bookingA2!.id);
      expect(cancelActive.error?.code).toBe("42501");

      const completeActive = await renterA.client
        .from(TABLE)
        .update({ status: "completed" })
        .eq("id", bookingA2!.id);
      expect(completeActive.error?.code).toBe("42501");

      // Active cannot go back to reserved (42501).
      const backToReserved = await landlordA.client
        .from(TABLE)
        .update({ status: "reserved" })
        .eq("id", bookingA2!.id);
      expect(backToReserved.error?.code).toBe("42501");

      // 5. Other landlord and other renter cannot update (no row back).
      const otherLandlord = await landlordB.client
        .from(TABLE)
        .update({ status: "completed" })
        .eq("id", bookingA2!.id)
        .select("id");
      expect(otherLandlord.error).toBeNull();
      expect(otherLandlord.data).toEqual([]);

      const otherRenter = await renterB.client
        .from(TABLE)
        .update({ status: "cancelled" })
        .eq("id", bookingA2!.id)
        .select("id");
      expect(otherRenter.error).toBeNull();
      expect(otherRenter.data).toEqual([]);

      // 6. Final statuses (cancelled / completed) cannot transition again (42501).
      const reviveCompleted = await landlordA.client
        .from(TABLE)
        .update({ status: "active" })
        .eq("id", bookingA1!.id);
      expect(reviveCompleted.error?.code).toBe("42501");

      const reviveCancelled = await renterB.client
        .from(TABLE)
        .update({ status: "reserved" })
        .eq("id", bookingB1!.id);
      expect(reviveCancelled.error?.code).toBe("42501");

      // 7. No other column can change (42501 column-scoped grant), and delete is refused.
      const colErrLandlord = await landlordA.client
        .from(TABLE)
        .update({ created_at: new Date().toISOString() })
        .eq("id", bookingA2!.id);
      expect(colErrLandlord.error?.code).toBe("42501");

      const deleteErr = await landlordA.client
        .from(TABLE)
        .delete()
        .eq("id", bookingA2!.id);
      expect(deleteErr.error?.code).toBe("42501");

      // 8. Room count stops at total_rooms even if available_rooms is already at total_rooms.
      const { data: bookingB3 } = await renterB.client
        .from(TABLE)
        .insert({ renter_id: renterB.userId, listing_id: tempId })
        .select("id")
        .single();

      await landlordA.client
        .from("listings")
        .update({ available_rooms: 2 })
        .eq("id", tempId);

      const capCancel = await landlordA.client
        .from(TABLE)
        .update({ status: "cancelled" })
        .eq("id", bookingB3!.id);
      expect(capCancel.error).toBeNull();

      const cappedListing = await landlordA.client
        .from("listings")
        .select("available_rooms")
        .eq("id", tempId)
        .single();
      expect(cappedListing.data?.available_rooms).toBe(2);
    } finally {
      await landlordA.client.from("listings").delete().eq("id", tempId);
    }
  });
});
