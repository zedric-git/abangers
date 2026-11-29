/**
 * RLS & trigger test for public.bookings (S3-10.1 / #127).
 *
 * Checks supabase/migrations/0020_create_bookings.sql:
 * - Reading: renters see only their own bookings; landlords see only bookings
 *   on their own listings; admin sees none; anon gets 42501.
 * - Inserting: only renters, only for themselves, not on fully_occupied
 *   listings; landlords, admin, and anon get 42501.
 * - Trigger: decrements available_rooms and sets fully_occupied at 0;
 *   refuses with 42501 when available_rooms = 0; 23505 on duplicate booking
 *   rolls back the trigger's update.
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

const SANTOS_BOARDING_HOUSE = "a1b2c3d4-0000-4000-8000-000000000001";
const IT_PARK_STUDIO_ROOMS = "a1b2c3d4-0000-4000-8000-000000000003";
const BUDGET_ROOMS_USJR = "a1b2c3d4-0000-4000-8000-000000000006";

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
    expect(aRows?.map((r) => r.id)).not.toContain(SEED_BOOKING_2);

    const { data: bRows, error: bErr } = await landlordB.client
      .from(TABLE)
      .select("id");
    expect(bErr).toBeNull();
    expect(bRows?.map((r) => r.id)).toContain(SEED_BOOKING_2);
    expect(bRows?.map((r) => r.id)).not.toContain(SEED_BOOKING_1);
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
  it("blocks non-renters, wrong renter_id, fully_occupied listings, and anon", async () => {
    for (const user of [landlordA, admin]) {
      const { error } = await user.client.from(TABLE).insert({
        renter_id: user.userId,
        listing_id: SANTOS_BOARDING_HOUSE,
        status: "cancelled",
      });
      expect(error?.code).toBe("42501");
    }

    const { error: wrongRenter } = await renterA.client.from(TABLE).insert({
      renter_id: renterB.userId,
      listing_id: SANTOS_BOARDING_HOUSE,
      status: "cancelled",
    });
    expect(wrongRenter?.code).toBe("42501");

    const { error: fullListing } = await renterB.client.from(TABLE).insert({
      renter_id: renterB.userId,
      listing_id: IT_PARK_STUDIO_ROOMS,
    });
    expect(fullListing?.code).toBe("42501");
    expect(fullListing?.message).toContain("no rooms left");

    const anon = newClient();
    const { error: anonErr } = await anon.from(TABLE).insert({
      renter_id: renterA.userId,
      listing_id: SANTOS_BOARDING_HOUSE,
    });
    expect(anonErr?.code).toBe("42501");
  });

  it("refuses duplicate booking per renter per listing (23505) without changing rooms", async () => {
    const { data: before } = await landlordB.client
      .from("listings")
      .select("available_rooms")
      .eq("id", BUDGET_ROOMS_USJR)
      .single();

    const { error } = await renterB.client.from(TABLE).insert({
      renter_id: renterB.userId,
      listing_id: BUDGET_ROOMS_USJR,
    });
    expect(error?.code).toBe("23505");
    expect(error?.message).toContain("bookings_one_per_renter_listing");

    const { data: after } = await landlordB.client
      .from("listings")
      .select("available_rooms")
      .eq("id", BUDGET_ROOMS_USJR)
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
