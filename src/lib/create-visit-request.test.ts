import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import {
  createVisitRequest,
  getActiveVisitRequestForListing,
} from "./create-visit-request";
import * as visitStatus from "./visit-status";

const LISTING_ID = "11111111-1111-4111-8111-111111111111";
const LANDLORD_ID = "22222222-2222-4222-8222-222222222222";
const RENTER_ID = "33333333-3333-4333-8333-333333333333";

// Monday 2026-12-07 at 10:00 AM Manila (02:00 UTC)
const BASE_INPUT = {
  listing_id: LISTING_ID,
  visit_date: "2026-12-07",
  start_time: "10:00",
  end_time: "11:00",
  attendees: 2,
  message: "  Looking forward to visiting!  ",
};

// Clock set to 2026-12-06 09:00 AM Manila (well before the slot)
const NOW_BEFORE = new Date("2026-12-06T09:00:00+08:00");
// Clock set to 2026-12-07 10:00 AM Manila (exact slot start)
const NOW_STARTED = new Date("2026-12-07T10:00:00+08:00");

interface FakeClientOptions {
  user?: { id: string } | null;
  userError?: { message: string } | null;
  profile?: { role: string } | null;
  listing?: {
    id: string;
    landlord_id: string;
    availability_status: string;
  } | null;
  availability?: {
    available_days: number[];
    start_time: string;
    end_time: string;
  } | null;
  insertResult?: {
    data: { id: string } | null;
    error: { code?: string; message: string; details?: string } | null;
  };
}

function makeFakeClient(opts: FakeClientOptions = {}) {
  const {
    user = { id: RENTER_ID },
    userError = null,
    profile = { role: "renter" },
    listing = {
      id: LISTING_ID,
      landlord_id: LANDLORD_ID,
      availability_status: "available",
    },
    availability = {
      available_days: [1, 2, 3, 4, 5],
      start_time: "09:00:00",
      end_time: "17:00:00",
    },
    insertResult = { data: { id: "visit-123" }, error: null },
  } = opts;

  const insertSpy = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue(insertResult),
    }),
  });

  const from = vi.fn((table: string) => {
    if (table === "profiles") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: profile,
              error: null,
            }),
          }),
        }),
      };
    }
    if (table === "listings") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: listing,
              error: null,
            }),
          }),
        }),
      };
    }
    if (table === "landlord_visit_availability") {
      return {
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: availability,
              error: null,
            }),
          }),
        }),
      };
    }
    if (table === "visit_requests") {
      return { insert: insertSpy };
    }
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

  return { client, insertSpy };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createVisitRequest", () => {
  it("rejects invalid schema input before touching Supabase", async () => {
    const { client, insertSpy } = makeFakeClient();
    const res = await createVisitRequest(
      client,
      { ...BASE_INPUT, attendees: 0 },
      NOW_BEFORE,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("validation");
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("returns not_signed_in when user is missing", async () => {
    const { client } = makeFakeClient({ user: null });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res).toEqual({
      ok: false,
      reason: "not_signed_in",
      message: "Please sign in to request a visit.",
    });
  });

  it("returns not_renter when caller is not a renter", async () => {
    const { client } = makeFakeClient({ profile: { role: "landlord" } });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_renter");
  });

  it("returns not_found when listing is missing or not published", async () => {
    const { client } = makeFakeClient({ listing: null });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_found");
  });

  it("returns listing_full when listing is fully_occupied", async () => {
    const { client } = makeFakeClient({
      listing: {
        id: LISTING_ID,
        landlord_id: LANDLORD_ID,
        availability_status: "fully_occupied",
      },
    });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("listing_full");
  });

  it("returns outside_hours when landlord has no availability", async () => {
    const { client } = makeFakeClient({ availability: null });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("outside_hours");
  });

  it("returns outside_hours when date/slot is outside landlord hours", async () => {
    const { client } = makeFakeClient();
    const res = await createVisitRequest(
      client,
      { ...BASE_INPUT, start_time: "10:15", end_time: "11:15" },
      NOW_BEFORE,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("outside_hours");
  });

  it("returns started when slot has already started on the Philippine clock", async () => {
    const { client, insertSpy } = makeFakeClient();
    const res = await createVisitRequest(client, BASE_INPUT, NOW_STARTED);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("started");
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it("maps 23505 slot index to slot_taken", async () => {
    const { client } = makeFakeClient({
      insertResult: {
        data: null,
        error: {
          code: "23505",
          message:
            'duplicate key value violates unique constraint "visit_requests_one_active_request_per_slot"',
        },
      },
    });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("slot_taken");
  });

  it("maps 23505 listing index to already_requested", async () => {
    const { client } = makeFakeClient({
      insertResult: {
        data: null,
        error: {
          code: "23505",
          message:
            'duplicate key value violates unique constraint "visit_requests_one_active_request_per_listing"',
        },
      },
    });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_requested");
  });

  it("maps 42501 to started when clock has passed, otherwise listing_full", async () => {
    // 1. Listing became full right before insert (clock is still before slot)
    const { client: fullClient } = makeFakeClient({
      insertResult: {
        data: null,
        error: { code: "42501", message: "new row violates RLS" },
      },
    });
    const fullRes = await createVisitRequest(
      fullClient,
      BASE_INPUT,
      NOW_BEFORE,
    );
    expect(fullRes.ok).toBe(false);
    if (!fullRes.ok) expect(fullRes.reason).toBe("listing_full");

    // 2. Clock crossed slot start between pre-check and DB insert
    const spy = vi
      .spyOn(visitStatus, "hasVisitStarted")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    const startedRes = await createVisitRequest(
      fullClient,
      BASE_INPUT,
      NOW_BEFORE,
    );
    expect(startedRes.ok).toBe(false);
    if (!startedRes.ok) expect(startedRes.reason).toBe("started");
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("maps 23514 CHECK constraint error to failed", async () => {
    const { client } = makeFakeClient({
      insertResult: {
        data: null,
        error: { code: "23514", message: "check constraint failed" },
      },
    });
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("failed");
  });

  it("inserts with landlord_id and renter_id and returns visitId on success", async () => {
    const { client, insertSpy } = makeFakeClient();
    const res = await createVisitRequest(client, BASE_INPUT, NOW_BEFORE);
    expect(res).toEqual({ ok: true, visitId: "visit-123" });
    expect(insertSpy).toHaveBeenCalledWith({
      listing_id: LISTING_ID,
      landlord_id: LANDLORD_ID,
      renter_id: RENTER_ID,
      visit_date: "2026-12-07",
      start_time: "10:00",
      end_time: "11:00",
      attendees: 2,
      message: "Looking forward to visiting!",
    });
  });
});

interface ActiveVisitRow {
  id: string;
  visit_date: string;
  start_time: string;
  end_time: string;
  status: string;
}

function makeActiveRequestClient(result: {
  data: ActiveVisitRow[] | null;
  error: { message: string } | null;
}) {
  const orderSecond = vi.fn().mockResolvedValue(result);
  const orderFirst = vi.fn().mockReturnValue({ order: orderSecond });
  const inFn = vi.fn().mockReturnValue({ order: orderFirst });
  const eqListing = vi.fn().mockReturnValue({ in: inFn });
  const eqRenter = vi.fn().mockReturnValue({ eq: eqListing });
  const selectFn = vi.fn().mockReturnValue({ eq: eqRenter });

  return {
    from: vi.fn((table: string) => {
      if (table === "visit_requests") return { select: selectFn };
      throw new Error(`Unexpected table: ${table}`);
    }),
  } as unknown as SupabaseClient<Database>;
}

describe("getActiveVisitRequestForListing", () => {
  const NOW = new Date("2026-12-07T12:00:00+08:00");

  it("returns the unstarted row when a started row is also present", async () => {
    const startedRow: ActiveVisitRow = {
      id: "visit-started",
      visit_date: "2026-12-07",
      start_time: "10:00:00",
      end_time: "11:00:00",
      status: "pending",
    };
    const upcomingRow: ActiveVisitRow = {
      id: "visit-upcoming",
      visit_date: "2026-12-08",
      start_time: "14:00:00",
      end_time: "15:00:00",
      status: "confirmed",
    };
    const client = makeActiveRequestClient({
      data: [startedRow, upcomingRow],
      error: null,
    });

    const res = await getActiveVisitRequestForListing(
      client,
      RENTER_ID,
      LISTING_ID,
      NOW,
    );

    expect(res).toEqual(upcomingRow);
  });

  it("returns null when only started rows are returned", async () => {
    const client = makeActiveRequestClient({
      data: [
        {
          id: "visit-started",
          visit_date: "2026-12-07",
          start_time: "10:00:00",
          end_time: "11:00:00",
          status: "pending",
        },
      ],
      error: null,
    });

    const res = await getActiveVisitRequestForListing(
      client,
      RENTER_ID,
      LISTING_ID,
      NOW,
    );

    expect(res).toBeNull();
  });

  it("returns null when reading active visit requests fails", async () => {
    const client = makeActiveRequestClient({
      data: null,
      error: { message: "connection lost" },
    });

    const res = await getActiveVisitRequestForListing(
      client,
      RENTER_ID,
      LISTING_ID,
      NOW,
    );

    expect(res).toBeNull();
  });
});
