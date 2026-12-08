import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { loadLandlordRenters } from "./load-landlord-renters";

interface FakeQueryResult {
  data: unknown[] | null;
  error: { code?: string; message?: string } | null;
}

function makeFakeClient(
  bookingsResult: FakeQueryResult,
  visitsResult: FakeQueryResult,
): SupabaseClient<Database> {
  const from = vi.fn((table: string) => {
    if (table === "bookings") {
      return {
        select: () => ({
          in: () => ({
            eq: () => ({
              order: async () => bookingsResult,
            }),
          }),
        }),
      };
    }
    if (table === "visit_requests") {
      return {
        select: () => ({
          in: () => ({
            eq: () => ({
              order: () => ({
                order: async () => visitsResult,
              }),
            }),
          }),
        }),
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  });

  return { from } as unknown as SupabaseClient<Database>;
}

describe("loadLandlordRenters", () => {
  it("splits reserved and active bookings and maps active visit requests", async () => {
    const client = makeFakeClient(
      {
        data: [
          {
            id: "booking-1",
            listing_id: "listing-1",
            renter_id: "renter-1",
            status: "active",
            created_at: "2026-12-01T08:00:00Z",
            profiles: {
              id: "renter-1",
              full_name: "Ana Reyes",
              email: "renter1@abangers.test",
              contact_number: "09185550404",
            },
            listings: {
              id: "listing-1",
              title: "Santos Boarding House",
              monthly_rent: 5500,
              landlord_id: "landlord-1",
            },
          },
          {
            id: "booking-2",
            listing_id: "listing-2",
            renter_id: "renter-2",
            status: "reserved",
            created_at: "2026-12-02T08:00:00Z",
            profiles: {
              id: "renter-2",
              full_name: "Paolo Garcia",
              email: "renter2@abangers.test",
              contact_number: "09295550505",
            },
            listings: {
              id: "listing-2",
              title: "Lahug Bedspace",
              monthly_rent: 4500,
              landlord_id: "landlord-1",
            },
          },
        ],
        error: null,
      },
      {
        data: [
          {
            id: "visit-1",
            listing_id: "listing-2",
            renter_id: "renter-2",
            status: "pending",
            visit_date: "2026-12-10",
            start_time: "10:00",
            end_time: "11:00",
            attendees: 2,
            message: "Can I see the study area?",
            created_at: "2026-12-02T09:00:00Z",
            profiles: {
              id: "renter-2",
              full_name: "Paolo Garcia",
              email: "renter2@abangers.test",
              contact_number: "09295550505",
            },
            listings: {
              id: "listing-2",
              title: "Lahug Bedspace",
              monthly_rent: 4500,
              landlord_id: "landlord-1",
            },
          },
        ],
        error: null,
      },
    );

    const result = await loadLandlordRenters(client, "landlord-1");

    expect(result.ok).toBe(true);
    expect(result.reservedRenters).toHaveLength(1);
    expect(result.reservedRenters[0]).toMatchObject({
      id: "booking-2",
      status: "reserved",
      renter: { fullName: "Paolo Garcia" },
    });
    expect(result.tenants).toHaveLength(1);
    expect(result.tenants[0]).toMatchObject({
      id: "booking-1",
      status: "active",
      renter: {
        fullName: "Ana Reyes",
        email: "renter1@abangers.test",
        contactNumber: "09185550404",
      },
      listing: {
        id: "listing-1",
        title: "Santos Boarding House",
        monthlyRent: 5500,
      },
    });
    expect(result.interestedRenters).toHaveLength(1);
    expect(result.interestedRenters[0]).toMatchObject({
      id: "visit-1",
      status: "pending",
      visitDate: "2026-12-10",
      startTime: "10:00",
      endTime: "11:00",
      attendees: 2,
      renter: {
        fullName: "Paolo Garcia",
      },
    });
  });

  it("returns ok: false with the error when bookings query fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = makeFakeClient(
      { data: null, error: { code: "42501", message: "permission denied" } },
      { data: [], error: null },
    );

    const result = await loadLandlordRenters(client, "landlord-1");
    expect(result.ok).toBe(false);
    expect(result.reservedRenters).toEqual([]);
    expect(result.tenants).toEqual([]);
    expect(result.interestedRenters).toEqual([]);
    expect(result.error?.code).toBe("42501");
    spy.mockRestore();
  });

  it("returns ok: false when visit_requests query fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = makeFakeClient(
      { data: [], error: null },
      { data: null, error: { code: "500", message: "db error" } },
    );

    const result = await loadLandlordRenters(client, "landlord-1");
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe("500");
    spy.mockRestore();
  });
});
