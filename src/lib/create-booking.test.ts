import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createBooking } from "./create-booking";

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
