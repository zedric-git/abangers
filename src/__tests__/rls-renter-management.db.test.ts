/**
 * RLS isolation tests for the Renter Management page (#285, S3-13.2).
 *
 * Calls #284's `loadLandlordRenters` directly against the seeded Supabase
 * database (no service-role key, read-only queries) to verify that:
 * 1. landlord1 sees only landlord1's bookings and active visit requests.
 * 2. landlord1 querying with landlord2's id gets nothing back (RLS blocks it).
 * 3. renter1 querying with landlord1's id sees only renter1's own booking
 *    and renter1's own confirmed visit (request 2), not renter2's request 1.
 * 4. anon receives 42501 (permission denied).
 */

import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLandlordRenters } from "@/lib/renters/load-landlord-renters";
import type { Database } from "@/types/database";
import {
  LANDLORD_A_EMAIL,
  LANDLORD_B_EMAIL,
  newClient,
  RENTER_EMAIL,
  signedInAs,
  VISIT_REQUEST_IDS,
  type SeedUser,
} from "./db-helpers";

const SEED_RENTER1_BOOKING_ID = "d1b2c3d4-0000-4000-8000-000000000001";
const SEED_RENTER2_BOOKING_ID = "d1b2c3d4-0000-4000-8000-000000000002";
const SEED_LANDLORD1_RESERVED_ID = "d1b2c3d4-0000-4000-8000-000000000003";
const SEED_COMPLETED_BOOKING_ID = "d1b2c3d4-0000-4000-8000-000000000004";
const SEED_CANCELLED_BOOKING_ID = "d1b2c3d4-0000-4000-8000-000000000005";

describe("Renter Management RLS (#285)", () => {
  let landlord1: SeedUser;
  let landlord2: SeedUser;
  let renter1: SeedUser;

  beforeAll(async () => {
    [landlord1, landlord2, renter1] = await Promise.all([
      signedInAs(LANDLORD_A_EMAIL),
      signedInAs(LANDLORD_B_EMAIL),
      signedInAs(RENTER_EMAIL),
    ]);
  });

  it("lets landlord1 see only landlord1's bookings and active visit requests", async () => {
    const result = await loadLandlordRenters(
      landlord1.client as SupabaseClient<Database>,
      landlord1.userId,
    );

    expect(result.ok).toBe(true);

    const reservedIds = result.reservedRenters.map((r) => r.id);
    expect(reservedIds).toContain(SEED_LANDLORD1_RESERVED_ID);
    expect(reservedIds).not.toContain(SEED_RENTER1_BOOKING_ID);
    expect(reservedIds).not.toContain(SEED_RENTER2_BOOKING_ID);
    expect(reservedIds).not.toContain(SEED_COMPLETED_BOOKING_ID);
    expect(reservedIds).not.toContain(SEED_CANCELLED_BOOKING_ID);

    const tenantIds = result.tenants.map((t) => t.id);
    expect(tenantIds).toContain(SEED_RENTER1_BOOKING_ID);
    expect(tenantIds).not.toContain(SEED_LANDLORD1_RESERVED_ID);
    expect(tenantIds).not.toContain(SEED_RENTER2_BOOKING_ID);
    expect(tenantIds).not.toContain(SEED_COMPLETED_BOOKING_ID);
    expect(tenantIds).not.toContain(SEED_CANCELLED_BOOKING_ID);

    const interestedIds = result.interestedRenters.map((r) => r.id);
    expect(interestedIds).toContain(VISIT_REQUEST_IDS.pending);
    expect(interestedIds).toContain(VISIT_REQUEST_IDS.confirmedYesterday);
    expect(interestedIds).not.toContain(VISIT_REQUEST_IDS.landlordBPending);
    expect(interestedIds).not.toContain(VISIT_REQUEST_IDS.confirmedSoon);
  });

  it("blocks landlord1 from reading landlord2's renters even when passing landlord2's id", async () => {
    const result = await loadLandlordRenters(
      landlord1.client as SupabaseClient<Database>,
      landlord2.userId,
    );

    expect(result.ok).toBe(true);
    expect(result.reservedRenters).toEqual([]);
    expect(result.tenants).toEqual([]);
    expect(result.interestedRenters).toEqual([]);
  });

  it("limits renter1 to renter1's own booking and confirmed visit when querying landlord1's id", async () => {
    const result = await loadLandlordRenters(
      renter1.client as SupabaseClient<Database>,
      landlord1.userId,
    );

    expect(result.ok).toBe(true);

    expect(result.reservedRenters).toEqual([]);
    expect(result.tenants.map((t) => t.id)).toEqual([SEED_RENTER1_BOOKING_ID]);
    expect(result.interestedRenters.map((r) => r.id)).toEqual([
      VISIT_REQUEST_IDS.confirmedYesterday,
    ]);
    expect(result.interestedRenters.map((r) => r.id)).not.toContain(
      VISIT_REQUEST_IDS.pending,
    );
  });

  it("denies signed-out (anon) queries with 42501", async () => {
    const anon = newClient() as SupabaseClient<Database>;
    const result = await loadLandlordRenters(anon, landlord1.userId);

    expect(result.ok).toBe(false);
    expect(result.reservedRenters).toEqual([]);
    expect(result.tenants).toEqual([]);
    expect(result.interestedRenters).toEqual([]);
    expect(result.error?.code).toBe("42501");
  });
});
