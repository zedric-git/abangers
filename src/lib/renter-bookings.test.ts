import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  bookingStatusLabel,
  filterRenterBookingsByTab,
  loadRenterBookings,
  type RenterBookingItem,
} from "./renter-bookings";

interface FakeBookingsResult {
  data: unknown[] | null;
  error: { code?: string; message?: string } | null;
}

function makeFakeClient(result: FakeBookingsResult) {
  const orderSpy = vi.fn().mockResolvedValue(result);
  const eqSpy = vi.fn().mockReturnValue({ order: orderSpy });
  const selectSpy = vi.fn().mockReturnValue({ eq: eqSpy });
  const fromSpy = vi.fn((table: string) => {
    if (table === "bookings") return { select: selectSpy };
    throw new Error(`Unexpected table: ${table}`);
  });

  const client = { from: fromSpy } as unknown as SupabaseClient<Database>;
  return { client, selectSpy, eqSpy, orderSpy };
}

describe("bookingStatusLabel", () => {
  it("maps booking statuses to renter-facing labels", () => {
    expect(bookingStatusLabel("reserved")).toBe("Reserved");
    expect(bookingStatusLabel("active")).toBe("You live here");
    expect(bookingStatusLabel("completed")).toBe("Completed");
    expect(bookingStatusLabel("cancelled")).toBe("Cancelled");
  });
});

describe("loadRenterBookings", () => {
  it("loads bookings newest first with cover_image, images[0], and null listing fallback", async () => {
    const { client, selectSpy, eqSpy, orderSpy } = makeFakeClient({
      data: [
        {
          id: "booking-1",
          listing_id: "listing-1",
          status: "reserved",
          created_at: "2026-12-07T10:00:00Z",
          listings: {
            id: "listing-1",
            title: "Santos Boarding House",
            address: "Nasipit Rd, Talamban",
            city: "Cebu City",
            monthly_rent: 3500,
            cover_image: "https://example.com/cover.jpg",
            images: ["https://example.com/fallback.jpg"],
          },
        },
        {
          id: "booking-2",
          listing_id: "listing-2",
          status: "active",
          created_at: "2026-12-06T08:00:00Z",
          listings: {
            id: "listing-2",
            title: "Lahug Bedspace",
            address: "Gorordo Ave",
            city: null,
            monthly_rent: 4500,
            cover_image: null,
            images: ["https://example.com/first.jpg"],
          },
        },
        {
          id: "booking-3",
          listing_id: "listing-3",
          status: "cancelled",
          created_at: "2026-12-05T08:00:00Z",
          listings: null,
        },
      ],
      error: null,
    });

    const result = await loadRenterBookings(client, "renter-1");

    expect(selectSpy.mock.calls[0]?.[0]).not.toContain("listings!inner");
    expect(eqSpy).toHaveBeenCalledWith("renter_id", "renter-1");
    expect(orderSpy).toHaveBeenCalledWith("created_at", { ascending: false });
    expect(result).toEqual({
      ok: true,
      bookings: [
        {
          id: "booking-1",
          listingId: "listing-1",
          status: "reserved",
          statusLabel: "Reserved",
          bookedAt: "2026-12-07T10:00:00Z",
          listing: {
            id: "listing-1",
            title: "Santos Boarding House",
            address: "Nasipit Rd, Talamban",
            city: "Cebu City",
            monthlyRent: 3500,
            coverPhoto: "https://example.com/cover.jpg",
          },
        },
        {
          id: "booking-2",
          listingId: "listing-2",
          status: "active",
          statusLabel: "You live here",
          bookedAt: "2026-12-06T08:00:00Z",
          listing: {
            id: "listing-2",
            title: "Lahug Bedspace",
            address: "Gorordo Ave",
            city: null,
            monthlyRent: 4500,
            coverPhoto: "https://example.com/first.jpg",
          },
        },
        {
          id: "booking-3",
          listingId: "listing-3",
          status: "cancelled",
          statusLabel: "Cancelled",
          bookedAt: "2026-12-05T08:00:00Z",
          listing: null,
        },
      ],
    });
  });

  it("returns ok: true with empty bookings when renter has none", async () => {
    const { client } = makeFakeClient({ data: [], error: null });
    const result = await loadRenterBookings(client, "renter-1");
    expect(result).toEqual({ ok: true, bookings: [] });
  });

  it("returns ok: false when querying bookings fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = makeFakeClient({
      data: null,
      error: { code: "500", message: "connection lost" },
    });

    const result = await loadRenterBookings(client, "renter-1");
    expect(result).toEqual({ ok: false, bookings: [] });
    spy.mockRestore();
  });
});

describe("filterRenterBookingsByTab", () => {
  const sampleBookings: RenterBookingItem[] = [
    {
      id: "b-reserved",
      listingId: "l-1",
      status: "reserved",
      statusLabel: "Reserved",
      bookedAt: "2026-12-08T00:00:00Z",
      listing: null,
    },
    {
      id: "b-active",
      listingId: "l-2",
      status: "active",
      statusLabel: "You live here",
      bookedAt: "2026-12-07T00:00:00Z",
      listing: null,
    },
    {
      id: "b-completed",
      listingId: "l-3",
      status: "completed",
      statusLabel: "Completed",
      bookedAt: "2026-12-06T00:00:00Z",
      listing: null,
    },
    {
      id: "b-cancelled",
      listingId: "l-4",
      status: "cancelled",
      statusLabel: "Cancelled",
      bookedAt: "2026-12-05T00:00:00Z",
      listing: null,
    },
  ];

  it("groups reserved and active under Active", () => {
    expect(
      filterRenterBookingsByTab(sampleBookings, "active").map((b) => b.id),
    ).toEqual(["b-reserved", "b-active"]);
  });

  it("filters Completed and Cancelled to their own tabs", () => {
    expect(
      filterRenterBookingsByTab(sampleBookings, "completed").map((b) => b.id),
    ).toEqual(["b-completed"]);
    expect(
      filterRenterBookingsByTab(sampleBookings, "cancelled").map((b) => b.id),
    ).toEqual(["b-cancelled"]);
  });
});
