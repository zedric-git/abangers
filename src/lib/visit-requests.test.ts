import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import { loadLandlordVisitRequests } from "./visit-requests";

function makeFakeClient(result: {
  data: unknown[] | null;
  error: { message: string } | null;
}) {
  const orderStart = vi.fn().mockResolvedValue(result);
  const orderDate = vi.fn().mockReturnValue({ order: orderStart });
  const eqLandlord = vi.fn().mockReturnValue({ order: orderDate });
  const select = vi.fn().mockReturnValue({ eq: eqLandlord });
  const from = vi.fn().mockReturnValue({ select });
  return {
    client: { from } as unknown as SupabaseClient<Database>,
    spies: { from, select, eqLandlord, orderDate, orderStart },
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadLandlordVisitRequests", () => {
  it("maps rows with listing and renter details", async () => {
    const { client, spies } = makeFakeClient({
      data: [
        {
          id: "req-1",
          listing_id: "lst-1",
          renter_id: "rnt-1",
          visit_date: "2026-12-01",
          start_time: "10:00:00",
          end_time: "11:00:00",
          attendees: 2,
          message: "Bringing a friend",
          status: "declined",
          decline_reason: "Fully booked that day",
          created_at: "2026-11-28T00:00:00Z",
          listing: {
            id: "lst-1",
            title: "Santos Boarding House",
            address: "Talamban, Cebu City",
            monthly_rent: 3500,
          },
          renter: {
            id: "rnt-1",
            full_name: "Ana Reyes",
            email: "ana@test.com",
            contact_number: "09185550404",
            occupation_status: "Student",
          },
        },
      ],
      error: null,
    });

    const res = await loadLandlordVisitRequests(client, "lld-1");
    expect(spies.from).toHaveBeenCalledWith("visit_requests");
    expect(spies.eqLandlord).toHaveBeenCalledWith("landlord_id", "lld-1");
    expect(res).toEqual({
      ok: true,
      requests: [
        {
          id: "req-1",
          listingId: "lst-1",
          listingTitle: "Santos Boarding House",
          listingAddress: "Talamban, Cebu City",
          monthlyRent: 3500,
          renterId: "rnt-1",
          renterName: "Ana Reyes",
          renterEmail: "ana@test.com",
          renterPhone: "09185550404",
          renterOccupation: "Student",
          visitDate: "2026-12-01",
          startTime: "10:00:00",
          endTime: "11:00:00",
          attendees: 2,
          message: "Bringing a friend",
          status: "declined",
          declineReason: "Fully booked that day",
          createdAt: "2026-11-28T00:00:00Z",
        },
      ],
    });
  });

  it("returns ok: false when the query fails", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { message: "connection error" },
    });

    const res = await loadLandlordVisitRequests(client, "lld-1");
    expect(res).toEqual({ ok: false, requests: [] });
  });
});
