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
  billsResult: FakeQueryResult = { data: [], error: null },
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
    if (table === "booking_bills") {
      return {
        select: () => ({
          eq: () => ({
            order: async () => billsResult,
          }),
        }),
      };
    }
    throw new Error(`Unexpected table: ${table}`);
  });

  return { from } as unknown as SupabaseClient<Database>;
}

describe("loadLandlordRenters", () => {
  it("splits reserved, active, and ended-with-unpaid-bills bookings and computes totals", async () => {
    const nowIso = new Date().toISOString();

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
          {
            id: "booking-3",
            listing_id: "listing-1",
            renter_id: "renter-3",
            status: "completed",
            created_at: "2026-11-01T08:00:00Z",
            profiles: {
              id: "renter-3",
              full_name: "Carla Cruz",
              email: "carla@abangers.test",
              contact_number: null,
            },
            listings: {
              id: "listing-1",
              title: "Santos Boarding House",
              monthly_rent: 5500,
              landlord_id: "landlord-1",
            },
          },
          {
            id: "booking-4",
            listing_id: "listing-2",
            renter_id: "renter-4",
            status: "cancelled",
            created_at: "2026-11-02T08:00:00Z",
            profiles: {
              id: "renter-4",
              full_name: "Marco Lim",
              email: null,
              contact_number: null,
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
      {
        data: [
          {
            id: "bill-1",
            booking_id: "booking-1",
            category: "rent",
            label: "Monthly Rent",
            amount: 5500,
            due_date: "2026-12-05",
            note: null,
            status: "paid",
            paid_at: nowIso,
            payment_method: "gcash",
            payment_reference: "REF-1",
            created_at: "2026-12-01T08:00:00Z",
            updated_at: "2026-12-02T08:00:00Z",
          },
          {
            id: "bill-2",
            booking_id: "booking-3",
            category: "electricity",
            label: "Final Electricity",
            amount: 620,
            due_date: "2026-12-01",
            note: "Final reading",
            status: "unpaid",
            paid_at: null,
            payment_method: null,
            payment_reference: null,
            created_at: "2026-12-01T08:00:00Z",
            updated_at: "2026-12-01T08:00:00Z",
          },
          {
            id: "bill-3",
            booking_id: "booking-4",
            category: "deposit",
            label: "Deposit",
            amount: 1000,
            due_date: "2026-11-10",
            note: null,
            status: "void",
            paid_at: null,
            payment_method: null,
            payment_reference: null,
            created_at: "2026-11-02T08:00:00Z",
            updated_at: "2026-11-02T08:00:00Z",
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
    expect(result.tenants[0].bills).toHaveLength(1);

    // Only completed booking-3 has an unpaid bill; cancelled booking-4 only has a void bill.
    expect(result.endedWithUnpaidBills.map((b) => b.id)).toEqual(["booking-3"]);
    expect(result.billSummary.paidThisMonth).toBe(5500);
    expect(result.billSummary.outstanding).toBe(620);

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
    expect(result.endedWithUnpaidBills).toEqual([]);
    expect(result.interestedRenters).toEqual([]);
    expect(result.error?.code).toBe("42501");
    spy.mockRestore();
  });

  it("returns ok: false when visit_requests or booking_bills query fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const visitErrClient = makeFakeClient(
      { data: [], error: null },
      { data: null, error: { code: "500", message: "db error" } },
    );

    const visitErrResult = await loadLandlordRenters(
      visitErrClient,
      "landlord-1",
    );
    expect(visitErrResult.ok).toBe(false);
    expect(visitErrResult.error?.code).toBe("500");

    const billsErrClient = makeFakeClient(
      { data: [], error: null },
      { data: [], error: null },
      { data: null, error: { code: "42501", message: "bills denied" } },
    );

    const billsErrResult = await loadLandlordRenters(
      billsErrClient,
      "landlord-1",
    );
    expect(billsErrResult.ok).toBe(false);
    expect(billsErrResult.error?.code).toBe("42501");
    spy.mockRestore();
  });
});
