/**
 * RLS test for public.listing_views (S3-12.1 / #280) — runs against a real
 * Supabase, signed in as the seed accounts: CI's throwaway one on every PR,
 * and the SHARED project after a database merge or when run by hand.
 *
 * Checks the policies and grants in supabase/migrations/0026_create_listing_views.sql:
 * - Renters can record a view for themselves (without reading it back).
 * - Renters cannot spoof another user's viewer_id.
 * - Landlords and anonymous visitors cannot insert views (42501).
 * - Landlords can read view rows ONLY for their own listings.
 * - Renters (non-owners) querying listing_views receive 0 rows ([]).
 * - Anonymous visitors querying listing_views receive 42501 (no SELECT grant).
 *
 * SAFE ON SHARED DATA: renter insert tests never leave rows behind — one uses
 * a non-existent listing_id (stopped by FK 23503 after passing RLS) and the
 * other repeats a seed view (stopped by unique constraint 23505 after passing
 * RLS). None of the inserts chain `.select()` (a renter has no SELECT policy,
 * so `.select()` would fail with 42501 before FK/unique checks).
 *
 * Run with: npm run test:db   (needs .env.local and seed data loaded)
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import {
  LANDLORD_A_EMAIL,
  LANDLORD_B_EMAIL,
  RENTER_B_EMAIL,
  RENTER_EMAIL,
  newClient,
  signedInAs,
} from "./db-helpers";

// Fixed seed listing ids from supabase/seed.sql.
const LANDLORD_A_LISTING_1 = "a1b2c3d4-0000-4000-8000-000000000001";
const LANDLORD_A_LISTING_2 = "a1b2c3d4-0000-4000-8000-000000000002";
const LANDLORD_B_LISTING_1 = "a1b2c3d4-0000-4000-8000-000000000004";

// Non-existent listing UUID: proves a renter's insert passes RLS without
// persisting any row (stopped by the listing_id foreign key, 23503).
const NON_EXISTENT_LISTING = "00000000-0000-0000-0000-000000000099";

describe("public.listing_views RLS policies (0026 / #280)", () => {
  let renterAClient: SupabaseClient;
  let renterAId: string;
  let renterBId: string;
  let landlordAClient: SupabaseClient;
  let landlordAId: string;
  let landlordBClient: SupabaseClient;
  let anonClient: SupabaseClient;

  beforeAll(async () => {
    anonClient = newClient();
    const [renterA, renterB, landlordA, landlordB] = await Promise.all([
      signedInAs(RENTER_EMAIL),
      signedInAs(RENTER_B_EMAIL),
      signedInAs(LANDLORD_A_EMAIL),
      signedInAs(LANDLORD_B_EMAIL),
    ]);

    renterAClient = renterA.client;
    renterAId = renterA.userId;
    renterBId = renterB.userId;
    landlordAClient = landlordA.client;
    landlordAId = landlordA.userId;
    landlordBClient = landlordB.client;
  });

  it("allows a renter's insert past RLS (stopped by FK 23503 on a non-existent listing, no .select())", async () => {
    // Plain insert without .select() so Postgres checks only the INSERT policy.
    const { error } = await renterAClient.from("listing_views").insert({
      listing_id: NON_EXISTENT_LISTING,
      viewer_id: renterAId,
    });
    expect(error?.code).toBe("23503");
  });

  it("allows a renter's duplicate seed view past RLS and enforces unique (listing_id, viewer_id) (23505)", async () => {
    // Seed section 11 already records renter1's view on LANDLORD_A_LISTING_1.
    const { error } = await renterAClient.from("listing_views").insert({
      listing_id: LANDLORD_A_LISTING_1,
      viewer_id: renterAId,
    });
    expect(error?.code).toBe("23505");
  });

  it("blocks a renter from recording a view under another user's viewer_id (42501)", async () => {
    const { error } = await renterAClient.from("listing_views").insert({
      listing_id: NON_EXISTENT_LISTING,
      viewer_id: renterBId,
    });
    expect(error?.code).toBe("42501");
  });

  it("blocks a landlord from inserting a listing view (renter role check, 42501)", async () => {
    const { error } = await landlordAClient.from("listing_views").insert({
      listing_id: NON_EXISTENT_LISTING,
      viewer_id: landlordAId,
    });
    expect(error?.code).toBe("42501");
  });

  it("blocks anonymous visitors from inserting or reading listing_views (42501)", async () => {
    const { error: insertError } = await anonClient
      .from("listing_views")
      .insert({
        listing_id: NON_EXISTENT_LISTING,
        viewer_id: renterAId,
      });
    expect(insertError?.code).toBe("42501");

    const { data, error: selectError } = await anonClient
      .from("listing_views")
      .select("id, listing_id");
    expect(selectError?.code).toBe("42501");
    expect(data).toBeNull();
  });

  it("lets landlord A read views for their own listings, and none for landlord B's", async () => {
    const { data: ownListing1, error: err1 } = await landlordAClient
      .from("listing_views")
      .select("id, listing_id, viewer_id")
      .eq("listing_id", LANDLORD_A_LISTING_1);
    expect(err1).toBeNull();
    expect(ownListing1?.length).toBeGreaterThanOrEqual(2);

    const { data: ownListing2, error: err2 } = await landlordAClient
      .from("listing_views")
      .select("id, listing_id, viewer_id")
      .eq("listing_id", LANDLORD_A_LISTING_2);
    expect(err2).toBeNull();
    expect(ownListing2?.length).toBeGreaterThanOrEqual(1);

    const { data: otherLandlordRows, error: errOther } = await landlordAClient
      .from("listing_views")
      .select("id, listing_id")
      .eq("listing_id", LANDLORD_B_LISTING_1);
    expect(errOther).toBeNull();
    expect(otherLandlordRows).toEqual([]);
  });

  it("lets landlord B read views for their own listing, and none for landlord A's", async () => {
    const { data: ownRows, error: errOwn } = await landlordBClient
      .from("listing_views")
      .select("id, listing_id")
      .eq("listing_id", LANDLORD_B_LISTING_1);
    expect(errOwn).toBeNull();
    expect(ownRows?.length).toBeGreaterThanOrEqual(1);

    const { data: otherRows, error: errOther } = await landlordBClient
      .from("listing_views")
      .select("id, listing_id")
      .eq("listing_id", LANDLORD_A_LISTING_1);
    expect(errOther).toBeNull();
    expect(otherRows).toEqual([]);
  });

  it("returns 0 rows when a signed-in renter queries listing_views", async () => {
    const { data, error } = await renterAClient
      .from("listing_views")
      .select("id, listing_id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});
