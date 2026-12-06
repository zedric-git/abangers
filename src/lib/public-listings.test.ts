import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  BROWSABLE_LISTING_STATUSES,
  PUBLIC_LISTING_COLUMNS,
  loadBrowsableListings,
  loadPublicListing,
} from "./public-listings";

// Records each call the query makes, in order.
function makeMockClient() {
  const calls: unknown[][] = [];
  const query = {
    select: (...args: unknown[]) => {
      calls.push(["select", ...args]);
      return query;
    },
    eq: (...args: unknown[]) => {
      calls.push(["eq", ...args]);
      return query;
    },
    in: (...args: unknown[]) => {
      calls.push(["in", ...args]);
      return query;
    },
    order: (...args: unknown[]) => {
      calls.push(["order", ...args]);
      return query;
    },
    maybeSingle: (...args: unknown[]) => {
      calls.push(["maybeSingle", ...args]);
      return query;
    },
  };
  const client = {
    from: (table: string) => {
      calls.push(["from", table]);
      return query;
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, calls };
}

describe("the browse pages' listings (#309)", () => {
  it("shows available and almost-full listings", () => {
    expect(BROWSABLE_LISTING_STATUSES).toEqual(["available", "almost_full"]);
  });

  it("leaves fully occupied listings off", () => {
    expect(BROWSABLE_LISTING_STATUSES).not.toContain("fully_occupied");
  });

  it("loads published listings with those statuses, newest first", () => {
    const { client, calls } = makeMockClient();
    loadBrowsableListings(client);
    expect(calls).toEqual([
      ["from", "listings"],
      ["select", PUBLIC_LISTING_COLUMNS],
      ["eq", "visibility", "published"],
      ["in", "availability_status", ["available", "almost_full"]],
      ["order", "created_at", { ascending: false }],
    ]);
  });

  it("includes visibility for the browse query and never asks for contact details", () => {
    expect(PUBLIC_LISTING_COLUMNS).toContain("visibility");
    expect(PUBLIC_LISTING_COLUMNS).not.toContain("contact_info");
  });
});

describe("a guest's listing page (#333)", () => {
  it("loads one published listing with the public columns, never *", () => {
    const { client, calls } = makeMockClient();
    loadPublicListing(client, "listing-1");
    expect(calls).toEqual([
      ["from", "listings"],
      ["select", PUBLIC_LISTING_COLUMNS],
      ["eq", "id", "listing-1"],
      ["eq", "visibility", "published"],
      ["maybeSingle"],
    ]);
  });

  it("doesn't leave fully occupied listings out: their page still opens", () => {
    const { client, calls } = makeMockClient();
    loadPublicListing(client, "listing-1");
    expect(calls.some(([method]) => method === "in")).toBe(false);
  });
});
