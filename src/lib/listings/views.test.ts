import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import {
  countByListingId,
  loadLandlordListingStats,
  recordListingView,
} from "./views";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("countByListingId", () => {
  it("counts rows per listing_id", () => {
    expect(
      countByListingId([
        { listing_id: "lst-1" },
        { listing_id: "lst-2" },
        { listing_id: "lst-1" },
        { listing_id: "lst-1" },
      ]),
    ).toEqual({ "lst-1": 3, "lst-2": 1 });
  });

  it("returns an empty object for empty rows", () => {
    expect(countByListingId([])).toEqual({});
  });
});

describe("recordListingView (#281)", () => {
  it("inserts listing_id and viewer_id without calling .select()", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const from = vi.fn().mockReturnValue({ insert });
    const client = { from } as unknown as SupabaseClient<Database>;

    await recordListingView(client, "lst-1", "rnt-1");

    expect(from).toHaveBeenCalledWith("listing_views");
    expect(insert).toHaveBeenCalledWith({
      listing_id: "lst-1",
      viewer_id: "rnt-1",
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("silently ignores unique violation (23505) for repeat views by the same renter", async () => {
    const insert = vi.fn().mockResolvedValue({
      error: { code: "23505", message: "duplicate key value" },
    });
    const from = vi.fn().mockReturnValue({ insert });
    const client = { from } as unknown as SupabaseClient<Database>;

    await recordListingView(client, "lst-1", "rnt-1");
    expect(console.error).not.toHaveBeenCalled();
  });

  it("logs other database errors without throwing", async () => {
    const insert = vi.fn().mockResolvedValue({
      error: { code: "08006", message: "connection lost" },
    });
    const from = vi.fn().mockReturnValue({ insert });
    const client = { from } as unknown as SupabaseClient<Database>;

    await expect(
      recordListingView(client, "lst-1", "rnt-1"),
    ).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledTimes(1);
  });
});

describe("loadLandlordListingStats (#282)", () => {
  it("skips querying when listingIds is empty", async () => {
    const from = vi.fn();
    const client = { from } as unknown as SupabaseClient<Database>;

    const result = await loadLandlordListingStats(client, []);
    expect(result).toEqual({ viewsByListing: {}, inquiriesByListing: {} });
    expect(from).not.toHaveBeenCalled();
  });

  it("aggregates unique view counts and conversation inquiry counts per listing", async () => {
    const viewsIn = vi.fn().mockResolvedValue({
      data: [
        { listing_id: "lst-1" },
        { listing_id: "lst-1" },
        { listing_id: "lst-2" },
      ],
      error: null,
    });
    const convsIn = vi.fn().mockResolvedValue({
      data: [{ listing_id: "lst-1" }, { listing_id: "lst-3" }],
      error: null,
    });

    const from = vi.fn((table: string) => ({
      select: vi.fn().mockReturnValue({
        in: table === "listing_views" ? viewsIn : convsIn,
      }),
    }));
    const client = { from } as unknown as SupabaseClient<Database>;

    const result = await loadLandlordListingStats(client, [
      "lst-1",
      "lst-2",
      "lst-3",
    ]);

    expect(from).toHaveBeenCalledWith("listing_views");
    expect(from).toHaveBeenCalledWith("conversations");
    expect(result).toEqual({
      viewsByListing: { "lst-1": 2, "lst-2": 1 },
      inquiriesByListing: { "lst-1": 1, "lst-3": 1 },
    });
  });

  it("returns null for viewsByListing when listing_views fails without throwing", async () => {
    const from = vi.fn((table: string) => ({
      select: vi.fn().mockReturnValue({
        in: vi
          .fn()
          .mockResolvedValue(
            table === "listing_views"
              ? { data: null, error: { message: "timeout" } }
              : { data: [{ listing_id: "lst-1" }], error: null },
          ),
      }),
    }));
    const client = { from } as unknown as SupabaseClient<Database>;

    const result = await loadLandlordListingStats(client, ["lst-1"]);
    expect(result).toEqual({
      viewsByListing: null,
      inquiriesByListing: { "lst-1": 1 },
    });
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it("returns null for inquiriesByListing when conversations fails without throwing", async () => {
    const from = vi.fn((table: string) => ({
      select: vi.fn().mockReturnValue({
        in: vi
          .fn()
          .mockResolvedValue(
            table === "conversations"
              ? { data: null, error: { message: "connection lost" } }
              : { data: [{ listing_id: "lst-1" }], error: null },
          ),
      }),
    }));
    const client = { from } as unknown as SupabaseClient<Database>;

    const result = await loadLandlordListingStats(client, ["lst-1"]);
    expect(result).toEqual({
      viewsByListing: { "lst-1": 1 },
      inquiriesByListing: null,
    });
    expect(console.error).toHaveBeenCalledTimes(1);
  });
});
