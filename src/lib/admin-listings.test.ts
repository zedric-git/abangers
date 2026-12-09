import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  filterAdminListings,
  formatRent,
  loadAdminListings,
  roomsLabel,
  toAdminListing,
  type AdminListing,
  type AdminListingRow,
} from "./admin-listings";

function row(id: string, overrides: Partial<AdminListingRow> = {}) {
  return {
    id,
    title: `Listing ${id}`,
    address: "123 Osmeña Blvd",
    city: "Cebu City",
    property_type: "Boarding House",
    total_rooms: 8,
    available_rooms: 3,
    monthly_rent: 4500,
    availability_status: "available",
    created_at: "2026-10-01T02:00:00Z",
    landlord: { full_name: "Juan Dela Cruz" },
    ...overrides,
  } satisfies AdminListingRow;
}

describe("toAdminListing (#310)", () => {
  it("keeps what the table shows", () => {
    expect(toAdminListing(row("a"))).toEqual({
      id: "a",
      title: "Listing a",
      address: "123 Osmeña Blvd",
      city: "Cebu City",
      propertyType: "Boarding House",
      totalRooms: 8,
      availableRooms: 3,
      monthlyRent: 4500,
      availabilityStatus: "available",
      landlordName: "Juan Dela Cruz",
      createdAt: "2026-10-01T02:00:00Z",
    });
  });

  it("shows a missing or blank landlord name, city or type as missing", () => {
    expect(
      toAdminListing(
        row("a", { landlord: null, city: " ", property_type: null }),
      ),
    ).toMatchObject({ landlordName: null, city: null, propertyType: null });
    expect(
      toAdminListing(row("b", { landlord: { full_name: "  " } })).landlordName,
    ).toBeNull();
  });

  it("reads an unknown status as Available, like the rest of the app", () => {
    expect(
      toAdminListing(row("a", { availability_status: "weird" }))
        .availabilityStatus,
    ).toBe("available");
  });
});

describe("filterAdminListings (#310)", () => {
  const listings: AdminListing[] = [
    toAdminListing(row("a", { title: "Sunny Dorm" })),
    toAdminListing(
      row("b", {
        availability_status: "fully_occupied",
        city: "Mandaue",
        landlord: { full_name: "Ana Reyes" },
      }),
    ),
    toAdminListing(row("c", { availability_status: "almost_full" })),
  ];
  const ids = (list: AdminListing[]) => list.map((listing) => listing.id);

  it("shows every listing with no search and All", () => {
    expect(ids(filterAdminListings(listings, "", "all"))).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("filters by availability", () => {
    expect(ids(filterAdminListings(listings, "", "fully_occupied"))).toEqual([
      "b",
    ]);
    expect(ids(filterAdminListings(listings, "", "almost_full"))).toEqual([
      "c",
    ]);
  });

  it("searches the title, city and landlord, ignoring case", () => {
    expect(ids(filterAdminListings(listings, "sunny", "all"))).toEqual(["a"]);
    expect(ids(filterAdminListings(listings, "MANDAUE", "all"))).toEqual(["b"]);
    expect(ids(filterAdminListings(listings, "reyes", "all"))).toEqual(["b"]);
  });

  it("applies the search and the status together", () => {
    expect(ids(filterAdminListings(listings, "sunny", "almost_full"))).toEqual(
      [],
    );
  });
});

describe("what a row says", () => {
  it("writes the rooms with and without a total", () => {
    expect(roomsLabel(3, 8)).toBe("3 of 8 rooms free");
    expect(roomsLabel(0, 1)).toBe("0 of 1 room free");
    expect(roomsLabel(1, null)).toBe("1 room free");
  });

  it("writes the rent in pesos", () => {
    expect(formatRent(4500)).toBe("₱4,500");
  });
});

describe("loadAdminListings (#310)", () => {
  // A fake client that records the visibility filter and answers with `result`.
  function fakeClient(result: { data: unknown; error: unknown }) {
    const filters: [string, unknown][] = [];
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => {
        filters.push([column, value]);
        return query;
      },
      order: () => Promise.resolve(result),
    };
    const client = { from: () => query } as unknown as SupabaseClient<Database>;
    return { client, filters };
  }

  it("reads published listings only", async () => {
    const { client, filters } = fakeClient({ data: [row("a")], error: null });
    const result = await loadAdminListings(client);

    expect(filters).toEqual([["visibility", "published"]]);
    expect(result).toEqual({
      ok: true,
      listings: [expect.objectContaining({ id: "a" })],
    });
  });

  it("fails if the read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient({ data: null, error: { message: "boom" } });
    expect(await loadAdminListings(client)).toEqual({ ok: false });
  });
});
