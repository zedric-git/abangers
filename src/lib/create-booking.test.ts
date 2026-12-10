import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createBooking, getActiveBookingForListing } from "./create-booking";

const VALID_LISTING_ID = "a1b2c3d4-0000-4000-8000-000000000001";

interface FakeOptions {
  user?: { id: string } | null;
  role?: string | null;
  listing?: {
    id: string;
    available_rooms: number;
    availability_status: string;
  } | null;
  insertError?: { code: string; message: string; details?: string } | null;
  insertedId?: string;
}

function makeFakeSupabase(opts: FakeOptions): SupabaseClient<Database> {
  return {
    auth: {
      getUser: async () => ({
        data: {
          user: opts.user === undefined ? { id: "renter-1" } : opts.user,
        },
        error: null,
      }),
    },
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data:
                  opts.role === null ? null : { role: opts.role ?? "renter" },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "listings") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data:
                  opts.listing === undefined
                    ? {
                        id: VALID_LISTING_ID,
                        available_rooms: 3,
                        availability_status: "available",
                      }
                    : opts.listing,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "bookings") {
        return {
          insert: () => ({
            select: () => ({
              single: async () =>
                opts.insertError
                  ? { data: null, error: opts.insertError }
                  : {
                      data: { id: opts.insertedId ?? "booking-1" },
                      error: null,
                    },
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
}

describe("createBooking", () => {
  it("returns validation error for invalid listing_id", async () => {
    const res = await createBooking(makeFakeSupabase({}), {
      listing_id: "bad-id",
    });
    expect(res).toEqual({
      ok: false,
      reason: "validation",
      message: "Invalid listing ID.",
    });
  });

  it("returns not_signed_in when user is missing", async () => {
    const res = await createBooking(makeFakeSupabase({ user: null }), {
      listing_id: VALID_LISTING_ID,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_signed_in");
  });

  it("returns not_renter when user is a landlord", async () => {
    const res = await createBooking(makeFakeSupabase({ role: "landlord" }), {
      listing_id: VALID_LISTING_ID,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_renter");
  });

  it("returns not_found when listing does not exist", async () => {
    const res = await createBooking(makeFakeSupabase({ listing: null }), {
      listing_id: VALID_LISTING_ID,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_found");
  });

  it("returns no_rooms when listing is fully_occupied or 0 rooms", async () => {
    const res = await createBooking(
      makeFakeSupabase({
        listing: {
          id: VALID_LISTING_ID,
          available_rooms: 0,
          availability_status: "fully_occupied",
        },
      }),
      { listing_id: VALID_LISTING_ID },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("no_rooms");
  });

  it("maps 23505 on bookings_one_per_renter_listing to already_booked", async () => {
    const res = await createBooking(
      makeFakeSupabase({
        insertError: {
          code: "23505",
          message:
            'duplicate key value violates unique constraint "bookings_one_per_renter_listing"',
        },
      }),
      { listing_id: VALID_LISTING_ID },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_booked");
  });

  it("maps 42501 on insert to no_rooms", async () => {
    const res = await createBooking(
      makeFakeSupabase({
        insertError: {
          code: "42501",
          message: "new row violates row-level security policy",
        },
      }),
      { listing_id: VALID_LISTING_ID },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("no_rooms");
  });

  it("maps unexpected DB errors to failed", async () => {
    const res = await createBooking(
      makeFakeSupabase({
        insertError: { code: "50000", message: "connection lost" },
      }),
      { listing_id: VALID_LISTING_ID },
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("failed");
  });

  it("returns ok: true with bookingId on success", async () => {
    const res = await createBooking(
      makeFakeSupabase({ insertedId: "booking-123" }),
      { listing_id: VALID_LISTING_ID },
    );
    expect(res).toEqual({ ok: true, bookingId: "booking-123" });
  });
});

function makeActiveBookingClient(result: {
  data: { id: string; status: string; created_at: string } | null;
  error: { message: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const inFn = vi.fn().mockReturnValue({ maybeSingle });
  const eqListing = vi.fn().mockReturnValue({ in: inFn });
  const eqRenter = vi.fn().mockReturnValue({ eq: eqListing });
  const selectFn = vi.fn().mockReturnValue({ eq: eqRenter });

  const client = {
    from: vi.fn((table: string) => {
      if (table === "bookings") return { select: selectFn };
      throw new Error(`Unexpected table: ${table}`);
    }),
  } as unknown as SupabaseClient<Database>;

  return { client, inFn };
}

describe("getActiveBookingForListing", () => {
  it("queries reserved and active statuses and returns the active summary", async () => {
    const { client, inFn } = makeActiveBookingClient({
      data: {
        id: "booking-1",
        status: "active",
        created_at: "2026-12-07T08:00:00Z",
      },
      error: null,
    });

    const res = await getActiveBookingForListing(
      client,
      "renter-1",
      VALID_LISTING_ID,
    );

    expect(inFn).toHaveBeenCalledWith("status", ["reserved", "active"]);
    expect(res).toEqual({
      id: "booking-1",
      status: "active",
      created_at: "2026-12-07T08:00:00Z",
    });
  });

  it("returns null when no reserved/active booking exists or on read error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const empty = makeActiveBookingClient({ data: null, error: null });
    expect(
      await getActiveBookingForListing(
        empty.client,
        "renter-1",
        VALID_LISTING_ID,
      ),
    ).toBeNull();

    const failed = makeActiveBookingClient({
      data: null,
      error: { message: "connection lost" },
    });
    expect(
      await getActiveBookingForListing(
        failed.client,
        "renter-1",
        VALID_LISTING_ID,
      ),
    ).toBeNull();
    spy.mockRestore();
  });
});
