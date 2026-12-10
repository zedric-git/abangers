import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import { cancelVisitRequest, loadRenterVisits } from "./renter-visits";

const VALID_VISIT_ID = "c1b2c3d4-0000-4000-8000-000000000006";

function makeLoadClient(result: {
  data: unknown[] | null;
  error: { message: string } | null;
}) {
  const orderStart = vi.fn().mockResolvedValue(result);
  const orderDate = vi.fn().mockReturnValue({ order: orderStart });
  const eqRenter = vi.fn().mockReturnValue({ order: orderDate });
  const select = vi.fn().mockReturnValue({ eq: eqRenter });
  const from = vi.fn().mockReturnValue({ select });
  return {
    client: { from } as unknown as SupabaseClient<Database>,
    spies: { from, select, eqRenter },
  };
}

function makeCancelClient(result: {
  data: { id: string } | null;
  error: { code?: string; message: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ maybeSingle });
  const eqStatus = vi.fn().mockReturnValue({ select });
  const inStatus = vi.fn().mockReturnValue({ select });
  const eqId = vi.fn().mockReturnValue({ eq: eqStatus, in: inStatus });
  const update = vi.fn().mockReturnValue({ eq: eqId });
  const from = vi.fn().mockReturnValue({ update });

  return {
    client: { from } as unknown as SupabaseClient<Database>,
    spies: { from, update, eqId, eqStatus, inStatus, select, maybeSingle },
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadRenterVisits", () => {
  it("maps rows with listing and landlord details", async () => {
    const { client, spies } = makeLoadClient({
      data: [
        {
          id: VALID_VISIT_ID,
          listing_id: "lst-4",
          landlord_id: "lld-2",
          visit_date: "2026-12-01",
          start_time: "14:00:00",
          end_time: "15:00:00",
          attendees: 2,
          message: "Coming with a classmate",
          status: "declined",
          decline_reason: "Fully booked that week",
          created_at: "2026-11-28T00:00:00Z",
          listing: {
            id: "lst-4",
            title: "Dela Cruz Dorm",
            address: "Sanciangko St, Cebu City",
            monthly_rent: 2800,
          },
          landlord: {
            id: "lld-2",
            full_name: "Jun Dela Cruz",
            contact_number: "09285550202",
          },
        },
      ],
      error: null,
    });

    const res = await loadRenterVisits(client, "rnt-1");
    expect(spies.from).toHaveBeenCalledWith("visit_requests");
    expect(spies.eqRenter).toHaveBeenCalledWith("renter_id", "rnt-1");
    expect(res).toEqual({
      ok: true,
      visits: [
        {
          id: VALID_VISIT_ID,
          listingId: "lst-4",
          listingAvailable: true,
          listingTitle: "Dela Cruz Dorm",
          listingAddress: "Sanciangko St, Cebu City",
          monthlyRent: 2800,
          landlordId: "lld-2",
          landlordName: "Jun Dela Cruz",
          landlordPhone: "09285550202",
          visitDate: "2026-12-01",
          startTime: "14:00:00",
          endTime: "15:00:00",
          attendees: 2,
          message: "Coming with a classmate",
          status: "declined",
          declineReason: "Fully booked that week",
          createdAt: "2026-11-28T00:00:00Z",
        },
      ],
    });
  });

  it("marks visits for archived or missing listings as unavailable without a rent (#275)", async () => {
    const { client } = makeLoadClient({
      data: [
        {
          id: VALID_VISIT_ID,
          listing_id: "lst-archived",
          landlord_id: "lld-1",
          visit_date: "2026-12-05",
          start_time: "10:00:00",
          end_time: "11:00:00",
          attendees: 1,
          message: null,
          status: "confirmed",
          decline_reason: null,
          created_at: "2026-11-29T00:00:00Z",
          listing: null,
          landlord: {
            id: "lld-1",
            full_name: "Maria Santos",
            contact_number: "09175550101",
          },
        },
      ],
      error: null,
    });

    const res = await loadRenterVisits(client, "rnt-1");
    expect(res).toEqual({
      ok: true,
      visits: [
        {
          id: VALID_VISIT_ID,
          listingId: "lst-archived",
          listingAvailable: false,
          listingTitle: "Listing no longer available",
          listingAddress: "",
          monthlyRent: null,
          landlordId: "lld-1",
          landlordName: "Maria Santos",
          landlordPhone: "09175550101",
          visitDate: "2026-12-05",
          startTime: "10:00:00",
          endTime: "11:00:00",
          attendees: 1,
          message: null,
          status: "confirmed",
          declineReason: null,
          createdAt: "2026-11-29T00:00:00Z",
        },
      ],
    });
  });

  it("returns ok: false when the query fails", async () => {
    const { client } = makeLoadClient({
      data: null,
      error: { message: "connection error" },
    });

    const res = await loadRenterVisits(client, "rnt-1");
    expect(res).toEqual({ ok: false, visits: [] });
  });
});

describe("cancelVisitRequest", () => {
  it("rejects an invalid visitId before querying", async () => {
    const { client, spies } = makeCancelClient({ data: null, error: null });
    const res = await cancelVisitRequest(client, {
      visitId: "bad-id",
      expectedStatus: "pending",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid_input");
    expect(spies.from).not.toHaveBeenCalled();
  });

  it("cancels using expectedStatus", async () => {
    const { client, spies } = makeCancelClient({
      data: { id: VALID_VISIT_ID },
      error: null,
    });
    const res = await cancelVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      expectedStatus: "confirmed",
    });

    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({ status: "cancelled" });
    expect(spies.eqId).toHaveBeenCalledWith("id", VALID_VISIT_ID);
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "confirmed");
  });

  it("returns already_changed when no row matched", async () => {
    const { client } = makeCancelClient({ data: null, error: null });
    const res = await cancelVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      expectedStatus: "pending",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_changed");
  });

  it("maps 42501 to not_allowed", async () => {
    const { client } = makeCancelClient({
      data: null,
      error: { code: "42501", message: "insufficient_privilege" },
    });
    const res = await cancelVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      expectedStatus: "confirmed",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_allowed");
  });

  it("maps other errors to save_failed", async () => {
    const { client } = makeCancelClient({
      data: null,
      error: { code: "08006", message: "timeout" },
    });
    const res = await cancelVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      expectedStatus: "pending",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("save_failed");
  });
});
