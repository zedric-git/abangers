/**
 * RLS test for public.listings (S1-11.3 / #75) — runs against a real
 * Supabase, signed in as the seed landlords: CI's throwaway one on every
 * PR, and the SHARED project after a database merge or when run by hand.
 *
 * Checks the policies in supabase/migrations/0001_init.sql, 0007 and 0010
 * (0011 rewrote 0010's insert policy with readable escapes, same rule;
 * 0012 made its contact number a PH mobile number, 09 + 9 digits), and
 * 0024's column grants for guests:
 * - Landlord A cannot update, delete, or insert-as Landlord B's listings.
 * - Anonymous visitors can read listings but not write them.
 * - Guests can read only the columns in PUBLIC_LISTING_COLUMNS (#338,
 *   0024): not contact_info, landlord_id or updated_at, and not `*`. A
 *   signed-in renter still reads every column.
 * - A renter cannot create a listing, even under their own id (#173).
 * - Landlord A can still update their own listing (so we know the
 *   "blocked" results above are RLS working, not every write failing).
 * - Only a verified landlord with a complete profile can create a listing
 *   (#201, 0010), and createListingAction's own check agrees:
 *   - A (verified, complete profile) gets past the insert policy;
 *   - A without a contact number, or without any social link (even with
 *     profile_completed = true), is turned away (#206), and so is A with
 *     11 digits that aren't a PH mobile number (#225, 0012);
 *   - B (complete profile, not verified) is turned away, but can still
 *     edit their existing listings.
 *
 * SEED DATA (supabase/seed.sql, #206): landlord1 (A) is verified and
 * landlord2 (B) isn't, and both have complete profiles. If a test says
 * otherwise, run `npm run db:seed`.
 *
 * SAFE ON SHARED DATA: every write here is either blocked by RLS (so
 * nothing changes) or writes a listing's current title back to itself.
 * The #201 inserts also use monthly_rent 0, which a CHECK always refuses,
 * so they can never be saved (see neverSavedListing below). The #206 and
 * #225 profile tests change A's contact number or social links for a
 * moment and put the old values back in a `finally`.
 * If RLS is ever broken and a write gets through, or a run is stopped in
 * the middle of a profile test, run `npm run db:seed` to restore the seed
 * accounts and listings.
 *
 * Run with: npm run test:db   (needs .env.local and the seed data loaded)
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import {
  checkCanCreateListings,
  isProfileComplete,
  type ListingProfile,
} from "@/lib/auth/can-create-listings";
import {
  loadBrowsableListings,
  PUBLIC_LISTING_COLUMNS,
} from "@/lib/public-listings";
import {
  LANDLORD_A_EMAIL,
  LANDLORD_A_SUBMISSION_ID,
  LANDLORD_B_EMAIL,
  RENTER_EMAIL,
  newClient,
  signedInAs,
  type SeedUser,
} from "./db-helpers";

// Fixed seed listing ids (see supabase/seed.sql).
const LANDLORD_A_LISTING_ID = "a1b2c3d4-0000-4000-8000-000000000001";
const LANDLORD_B_LISTING_ID = "a1b2c3d4-0000-4000-8000-000000000004";

describe("listings RLS", () => {
  let landlordA: SupabaseClient;
  let landlordBId: string;
  let landlordBListingTitle: string;

  beforeAll(async () => {
    const a = await signedInAs(LANDLORD_A_EMAIL);
    const b = await signedInAs(LANDLORD_B_EMAIL);
    landlordA = a.client;
    landlordBId = b.userId;

    // Remember B's title so we can prove A's attempts didn't change it.
    const { data, error } = await b.client
      .from("listings")
      .select("title, landlord_id")
      .eq("id", LANDLORD_B_LISTING_ID)
      .single();
    if (error) throw error;
    expect(data.landlord_id).toBe(landlordBId);
    landlordBListingTitle = data.title;
  });

  it("landlord A cannot update landlord B's listing", async () => {
    // RLS doesn't raise an error here — it filters the row out, so the
    // update matches 0 rows. `.select()` returns the rows that changed.
    const { data, error } = await landlordA
      .from("listings")
      .update({ title: "Hijacked by landlord A" })
      .eq("id", LANDLORD_B_LISTING_ID)
      .select();
    expect(error).toBeNull();
    expect(data).toEqual([]);

    const { data: after } = await landlordA
      .from("listings")
      .select("title")
      .eq("id", LANDLORD_B_LISTING_ID)
      .single();
    expect(after?.title).toBe(landlordBListingTitle);
  });

  it("landlord A cannot delete landlord B's listing", async () => {
    const { data, error } = await landlordA
      .from("listings")
      .delete()
      .eq("id", LANDLORD_B_LISTING_ID)
      .select();
    expect(error).toBeNull();
    expect(data).toEqual([]);

    const { count } = await landlordA
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("id", LANDLORD_B_LISTING_ID);
    expect(count).toBe(1);
  });

  it("landlord A cannot insert a listing owned by landlord B", async () => {
    const { error } = await landlordA.from("listings").insert({
      landlord_id: landlordBId,
      title: "Should never exist",
      monthly_rent: 1000,
      address: "Nowhere",
      contact_info: "n/a",
    });
    // Insert WITH CHECK failures do raise: Postgres 42501.
    expect(error?.code).toBe("42501");
  });

  it("landlord A can update their own listing", async () => {
    // Write the current title back to itself: proves the policy allows
    // the owner without actually changing shared data.
    const { data: own } = await landlordA
      .from("listings")
      .select("title")
      .eq("id", LANDLORD_A_LISTING_ID)
      .single();
    expect(own).not.toBeNull();

    const { data, error } = await landlordA
      .from("listings")
      .update({ title: own!.title })
      .eq("id", LANDLORD_A_LISTING_ID)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("anonymous visitors can read but not write listings", async () => {
    const anon = newClient();

    const { data: rows, error: readError } = await anon
      .from("listings")
      .select("id")
      .eq("id", LANDLORD_B_LISTING_ID);
    expect(readError).toBeNull();
    expect(rows).toHaveLength(1);

    // anon has no UPDATE grant at all (0002_grant_table_privileges.sql),
    // so this is a permission error rather than a silent 0-row update.
    const { error: writeError } = await anon
      .from("listings")
      .update({ title: "Hijacked by anon" })
      .eq("id", LANDLORD_B_LISTING_ID);
    expect(writeError?.code).toBe("42501");
  });

  // #173: the insert policy used to check only auth.uid() = landlord_id.
  it("a renter cannot create a listing, even under their own id", async () => {
    const renter = await signedInAs(RENTER_EMAIL);

    const { data, error } = await renter.client
      .from("listings")
      .insert({
        landlord_id: renter.userId,
        title: "Renter-posted listing (should be blocked)",
        monthly_rent: 1000,
        address: "Nowhere",
        contact_info: "n/a",
      })
      .select("id");

    // If the policy is ever broken, remove the stray row so shared data
    // stays clean (the renter owns it, so the delete policy allows it).
    if (data?.length) {
      await renter.client
        .from("listings")
        .delete()
        .in(
          "id",
          data.map((row) => row.id),
        );
    }

    expect(error?.code).toBe("42501");
  });
});

// #338: guests can read only the columns in PUBLIC_LISTING_COLUMNS (0024),
// so the database itself keeps the landlords' contact details from them.
describe("listing columns a guest can read (#338)", () => {
  it("a guest gets the browse pages' listings", async () => {
    // The same query /listings runs for a guest.
    const { data, error } = await loadBrowsableListings(newClient());
    expect(error).toBeNull();
    expect(data?.length).toBeGreaterThan(0);
  });

  it("a guest can open a listing by id with the public columns", async () => {
    // What a guest's listing page selects (S3-14.1, #333).
    const { data, error } = await newClient()
      .from("listings")
      .select(PUBLIC_LISTING_COLUMNS)
      .eq("id", LANDLORD_B_LISTING_ID)
      .single();
    expect(error).toBeNull();
    expect(data?.id).toBe(LANDLORD_B_LISTING_ID);
  });

  // Asking for a column anon wasn't granted refuses the whole query, and
  // "*" includes contact_info, so it's refused too.
  it.each(["*", "contact_info", "landlord_id", "updated_at"])(
    "a guest can't select %s",
    async (columns) => {
      const { data, error } = await newClient()
        .from("listings")
        .select(columns)
        .eq("id", LANDLORD_B_LISTING_ID);
      expect(error?.code).toBe("42501");
      expect(data).toBeNull();
    },
  );

  it("a signed-in renter still reads every column, contact info included", async () => {
    const renter = await signedInAs(RENTER_EMAIL);

    const { data, error } = await renter.client
      .from("listings")
      .select("*")
      .eq("id", LANDLORD_B_LISTING_ID)
      .single();
    expect(error).toBeNull();
    expect(data?.contact_info).toEqual(expect.stringMatching(/\S/));
  });
});

/**
 * A listing that can never be saved: monthly_rent 0 breaks the
 * listings_monthly_rent_check CHECK. Postgres runs RLS checks *before*
 * CHECK constraints, so the error says which one stopped the insert:
 * 42501 = RLS refused it, 23514 = RLS allowed it and the CHECK stopped it.
 */
function neverSavedListing(ownerId: string) {
  return {
    landlord_id: ownerId,
    title: "RLS test listing (never saved)",
    monthly_rent: 0,
    address: "Nowhere",
    contact_info: "n/a",
  };
}

/** The profile columns the insert policy checks, read as `user`. */
async function listingProfileOf(user: SeedUser): Promise<ListingProfile> {
  const { data, error } = await user.client
    .from("profiles")
    .select(
      "role, full_name, contact_number, facebook_url, instagram_url, x_url",
    )
    .eq("id", user.userId)
    .single();
  if (error) throw error;
  return data;
}

/** The ids of `user`'s approved verifications (their own, under RLS). */
async function approvedVerificationIds(user: SeedUser): Promise<string[]> {
  const { data, error } = await user.client
    .from("landlord_verifications")
    .select("id")
    .eq("landlord_id", user.userId)
    .eq("status", "approved");
  if (error) throw error;
  return data.map((row) => row.id);
}

// #201: only landlords with a complete profile and an approved
// verification can create listings (0010). Existing listings stay up.
describe("listings insert rule: complete profile + approved verification", () => {
  let landlordA: SeedUser;
  let landlordB: SeedUser;

  beforeAll(async () => {
    landlordA = await signedInAs(LANDLORD_A_EMAIL);
    landlordB = await signedInAs(LANDLORD_B_EMAIL);
  });

  it("a verified landlord with a complete profile gets past the insert policy", async () => {
    // landlord1 is verified, with a complete profile, in the seed data
    // (#206).
    expect(isProfileComplete(await listingProfileOf(landlordA))).toBe(true);
    expect(await approvedVerificationIds(landlordA)).toEqual([
      LANDLORD_A_SUBMISSION_ID,
    ]);

    // A plain insert, without .select(), so only the INSERT policy decides.
    const { error } = await landlordA.client
      .from("listings")
      .insert(neverSavedListing(landlordA.userId));
    // 23514, not 42501: RLS allowed the insert, and only the CHECK
    // stopped it, so nothing was saved.
    expect(error?.code).toBe("23514");
    expect(error?.message).toContain("listings_monthly_rent_check");
  });

  it("createListingAction's check lets them in too", async () => {
    // Same rule, checked by the app before it inserts (read-only).
    const result = await checkCanCreateListings(
      landlordA.client,
      landlordA.userId,
    );
    expect(result).toEqual({ ok: true });
  });

  it("a verified landlord without a contact number cannot create a listing", async () => {
    const { data: before, error: readError } = await landlordA.client
      .from("profiles")
      .select("contact_number")
      .eq("id", landlordA.userId)
      .single();
    expect(readError).toBeNull();

    try {
      // Only the number goes: they're still verified, with a social link.
      const { error: blankError } = await landlordA.client
        .from("profiles")
        .update({ contact_number: null })
        .eq("id", landlordA.userId);
      expect(blankError).toBeNull();

      const { error } = await landlordA.client
        .from("listings")
        .insert(neverSavedListing(landlordA.userId));
      expect(error?.code).toBe("42501");
    } finally {
      // Put the real number back so shared data is unchanged.
      await landlordA.client
        .from("profiles")
        .update({ contact_number: before!.contact_number })
        .eq("id", landlordA.userId);
    }
  });

  it("a verified landlord whose number isn't a PH mobile number cannot create a listing", async () => {
    const { data: before, error: readError } = await landlordA.client
      .from("profiles")
      .select("contact_number")
      .eq("id", landlordA.userId)
      .single();
    expect(readError).toBeNull();

    try {
      // 11 digits, which 0010 / 0011 accepted, but no 9 after the 0: since
      // 0012 the number has to be 09 + 9 digits (#225).
      const { error: changeError } = await landlordA.client
        .from("profiles")
        .update({ contact_number: "08175550101" })
        .eq("id", landlordA.userId);
      expect(changeError).toBeNull();

      // The app's check turns them away too.
      expect(isProfileComplete(await listingProfileOf(landlordA))).toBe(false);

      const { error } = await landlordA.client
        .from("listings")
        .insert(neverSavedListing(landlordA.userId));
      expect(error?.code).toBe("42501");
    } finally {
      // Put the real number back so shared data is unchanged.
      await landlordA.client
        .from("profiles")
        .update({ contact_number: before!.contact_number })
        .eq("id", landlordA.userId);
    }
  });

  it("a verified landlord with no social links cannot create a listing, even with profile_completed = true", async () => {
    const { data: before, error: readError } = await landlordA.client
      .from("profiles")
      .select("facebook_url, instagram_url, x_url, profile_completed")
      .eq("id", landlordA.userId)
      .single();
    expect(readError).toBeNull();

    try {
      // No link (null), an empty one and one that's only spaces all count
      // as blank. profile_completed is a flag landlords can set
      // themselves, so the policy doesn't trust it (0010).
      const { error: blankError } = await landlordA.client
        .from("profiles")
        .update({
          facebook_url: null,
          instagram_url: "",
          x_url: "   ",
          profile_completed: true,
        })
        .eq("id", landlordA.userId);
      expect(blankError).toBeNull();

      const { error } = await landlordA.client
        .from("listings")
        .insert(neverSavedListing(landlordA.userId));
      expect(error?.code).toBe("42501");
    } finally {
      // Put the real links and flag back so shared data is unchanged.
      await landlordA.client
        .from("profiles")
        .update(before!)
        .eq("id", landlordA.userId);
    }
  });

  it("a landlord who isn't verified cannot create a listing", async () => {
    // landlord2 has a complete profile and no approved verification in
    // the seed data (#206), so this 42501 is only about verification.
    expect(isProfileComplete(await listingProfileOf(landlordB))).toBe(true);
    expect(await approvedVerificationIds(landlordB)).toEqual([]);

    // A plain insert, without .select(), so only the INSERT policy decides.
    const { error } = await landlordB.client
      .from("listings")
      .insert(neverSavedListing(landlordB.userId));
    expect(error?.code).toBe("42501");
  });

  it("createListingAction's check turns them down too, for not being verified", async () => {
    // Same rule, checked by the app before it inserts (read-only).
    const result = await checkCanCreateListings(
      landlordB.client,
      landlordB.userId,
    );
    expect(result).toMatchObject({ ok: false, reason: "not_verified" });
  });

  it("a landlord who isn't verified can still edit their existing listing", async () => {
    // 0010 only changed inserts: writing the current title back proves the
    // update policy still lets them in, without changing shared data.
    const { data: own } = await landlordB.client
      .from("listings")
      .select("title")
      .eq("id", LANDLORD_B_LISTING_ID)
      .single();
    expect(own).not.toBeNull();

    const { data, error } = await landlordB.client
      .from("listings")
      .update({ title: own!.title })
      .eq("id", LANDLORD_B_LISTING_ID)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });
});

// S3-11 #275: landlords can archive listings and save drafts.
// RLS select policy ensures published listings are viewable by anyone,
// while drafts and archived listings are visible ONLY to the owner.
describe("listing visibility RLS (S3-11 #275)", () => {
  const ARCHIVED_ID = "a1b2c3d4-0000-4000-8000-000000000007";
  const DRAFT_ID = "a1b2c3d4-0000-4000-8000-000000000008";

  it("anonymous visitors cannot see drafts or archived listings", async () => {
    const anon = newClient();

    const { data: archived } = await anon
      .from("listings")
      .select(PUBLIC_LISTING_COLUMNS)
      .eq("id", ARCHIVED_ID);
    expect(archived).toEqual([]);

    const { data: draft } = await anon
      .from("listings")
      .select(PUBLIC_LISTING_COLUMNS)
      .eq("id", DRAFT_ID);
    expect(draft).toEqual([]);
  });

  it("signed-in renters cannot see drafts or archived listings", async () => {
    const renter = await signedInAs(RENTER_EMAIL);

    const { data: archived } = await renter.client
      .from("listings")
      .select("id, title, visibility")
      .eq("id", ARCHIVED_ID);
    expect(archived).toEqual([]);

    const { data: draft } = await renter.client
      .from("listings")
      .select("id, title, visibility")
      .eq("id", DRAFT_ID);
    expect(draft).toEqual([]);
  });

  it("another landlord cannot see drafts or archived listings", async () => {
    const landlordB = await signedInAs(LANDLORD_B_EMAIL);

    const { data: archived } = await landlordB.client
      .from("listings")
      .select("id, title, visibility")
      .eq("id", ARCHIVED_ID);
    expect(archived).toEqual([]);

    const { data: draft } = await landlordB.client
      .from("listings")
      .select("id, title, visibility")
      .eq("id", DRAFT_ID);
    expect(draft).toEqual([]);
  });

  it("the owning landlord can see their own drafts and archived listings", async () => {
    const landlordA = await signedInAs(LANDLORD_A_EMAIL);

    const { data: archived, error: archivedErr } = await landlordA.client
      .from("listings")
      .select("id, title, visibility")
      .eq("id", ARCHIVED_ID)
      .single();
    expect(archivedErr).toBeNull();
    expect(archived?.visibility).toBe("archived");

    const { data: draft, error: draftErr } = await landlordA.client
      .from("listings")
      .select("id, title, visibility")
      .eq("id", DRAFT_ID)
      .single();
    expect(draftErr).toBeNull();
    expect(draft?.visibility).toBe("draft");
  });

  it("loadBrowsableListings hides a landlord's own drafts and archived listings on /listings", async () => {
    const landlordA = await signedInAs(LANDLORD_A_EMAIL);

    const { data, error } = await loadBrowsableListings(landlordA.client);
    expect(error).toBeNull();
    const ids = (data ?? []).map((row) => row.id);
    expect(ids).toContain(LANDLORD_A_LISTING_ID);
    expect(ids).not.toContain(ARCHIVED_ID);
    expect(ids).not.toContain(DRAFT_ID);
  });

  it("the owning landlord can update visibility to archive and restore", async () => {
    const landlordA = await signedInAs(LANDLORD_A_EMAIL);

    // Read initial visibility (archived)
    const { data: initial } = await landlordA.client
      .from("listings")
      .select("visibility")
      .eq("id", ARCHIVED_ID)
      .single();
    expect(initial?.visibility).toBe("archived");

    try {
      // Temporarily restore to published
      const { data: restored, error: restoreErr } = await landlordA.client
        .from("listings")
        .update({ visibility: "published" })
        .eq("id", ARCHIVED_ID)
        .eq("visibility", "archived")
        .select("id, visibility");
      expect(restoreErr).toBeNull();
      expect(restored).toHaveLength(1);
      expect(restored![0].visibility).toBe("published");

      // Now anonymous visitors can see it while published
      const { data: anonSeen } = await newClient()
        .from("listings")
        .select(PUBLIC_LISTING_COLUMNS)
        .eq("id", ARCHIVED_ID);
      expect(anonSeen).toHaveLength(1);

      // Re-archive it
      const { data: reArchived, error: archiveErr } = await landlordA.client
        .from("listings")
        .update({ visibility: "archived" })
        .eq("id", ARCHIVED_ID)
        .eq("visibility", "published")
        .select("id, visibility");
      expect(archiveErr).toBeNull();
      expect(reArchived).toHaveLength(1);
      expect(reArchived![0].visibility).toBe("archived");

      // Anonymous visitors cannot see it again
      const { data: anonBlocked } = await newClient()
        .from("listings")
        .select(PUBLIC_LISTING_COLUMNS)
        .eq("id", ARCHIVED_ID);
      expect(anonBlocked).toEqual([]);
    } finally {
      // Ensure row is restored to 'archived' in case of test failure
      await landlordA.client
        .from("listings")
        .update({ visibility: "archived" })
        .eq("id", ARCHIVED_ID);
    }
  });
});
