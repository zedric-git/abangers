import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  cancelBookingReservation,
  confirmMoveIn,
  endBookingStay,
} from "./update-booking-status";

const VALID_BOOKING_ID = "d1b2c3d4-0000-4000-8000-000000000001";

interface FakeOptions {
  user?: { id: string } | null;
  userError?: { message: string } | null;
  updateResult?: {
    data: { id: string } | null;
    error: { code?: string; message: string } | null;
  };
}

function makeFakeClient(opts: FakeOptions = {}) {
  const {
    user = { id: "user-1" },
    userError = null,
    updateResult = { data: { id: VALID_BOOKING_ID }, error: null },
  } = opts;

  const maybeSingle = vi.fn().mockResolvedValue(updateResult);
  const select = vi.fn().mockReturnValue({ maybeSingle });
  const eqStatus = vi.fn().mockReturnValue({ select });
  const eqId = vi.fn().mockReturnValue({ eq: eqStatus });
  const update = vi.fn().mockReturnValue({ eq: eqId });
  const from = vi.fn((table: string) => {
    if (table === "bookings") return { update };
    throw new Error(`Unexpected table: ${table}`);
  });

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user },
        error: userError,
      }),
    },
    from,
  } as unknown as SupabaseClient<Database>;

  return { client, spies: { from, update, eqId, eqStatus, select } };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("updateBookingStatus helpers", () => {
  it("returns invalid_input before touching Supabase", async () => {
    const { client, spies } = makeFakeClient();
    const res = await confirmMoveIn(client, { bookingId: "not-a-uuid" });

    expect(res).toEqual({
      ok: false,
      reason: "invalid_input",
      message: "Invalid booking ID.",
    });
    expect(spies.from).not.toHaveBeenCalled();
  });

  it("returns not_signed_in when user is missing", async () => {
    const { client, spies } = makeFakeClient({ user: null });
    const res = await confirmMoveIn(client, { bookingId: VALID_BOOKING_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_signed_in");
    expect(spies.from).not.toHaveBeenCalled();
  });

  it("returns already_changed when no row matches expected status", async () => {
    const { client } = makeFakeClient({
      updateResult: { data: null, error: null },
    });
    const res = await cancelBookingReservation(client, {
      bookingId: VALID_BOOKING_ID,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_changed");
  });

  it("maps 42501 to not_allowed", async () => {
    const { client } = makeFakeClient({
      updateResult: {
        data: null,
        error: { code: "42501", message: "insufficient_privilege" },
      },
    });
    const res = await endBookingStay(client, { bookingId: VALID_BOOKING_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_allowed");
  });

  it("maps unexpected DB errors to save_failed", async () => {
    const { client } = makeFakeClient({
      updateResult: {
        data: null,
        error: { code: "08006", message: "connection lost" },
      },
    });
    const res = await confirmMoveIn(client, { bookingId: VALID_BOOKING_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("save_failed");
  });

  it("confirmMoveIn transitions reserved -> active", async () => {
    const { client, spies } = makeFakeClient();
    const res = await confirmMoveIn(client, { bookingId: VALID_BOOKING_ID });

    expect(res).toEqual({ ok: true });
    expect(spies.from).toHaveBeenCalledWith("bookings");
    expect(spies.update).toHaveBeenCalledWith({ status: "active" });
    expect(spies.eqId).toHaveBeenCalledWith("id", VALID_BOOKING_ID);
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "reserved");
  });

  it("cancelBookingReservation transitions reserved -> cancelled", async () => {
    const { client, spies } = makeFakeClient();
    const res = await cancelBookingReservation(client, {
      bookingId: VALID_BOOKING_ID,
    });

    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({ status: "cancelled" });
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "reserved");
  });

  it("endBookingStay transitions active -> completed", async () => {
    const { client, spies } = makeFakeClient();
    const res = await endBookingStay(client, { bookingId: VALID_BOOKING_ID });

    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({ status: "completed" });
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "active");
  });
});
