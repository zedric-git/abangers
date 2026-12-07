import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import {
  completeVisitRequest,
  confirmVisitRequest,
  declineVisitRequest,
  markVisitNoShow,
} from "./answer-visit-request";

const VALID_VISIT_ID = "c1b2c3d4-0000-4000-8000-000000000002";

function makeFakeClient(result: {
  data: { id: string } | null;
  error: { code?: string; message: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ maybeSingle });
  const eqStatus = vi.fn().mockReturnValue({ select });
  const eqId = vi.fn().mockReturnValue({ eq: eqStatus });
  const update = vi.fn().mockReturnValue({ eq: eqId });
  const from = vi.fn().mockReturnValue({ update });

  return {
    client: { from } as unknown as SupabaseClient<Database>,
    spies: { from, update, eqId, eqStatus, select, maybeSingle },
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("confirmVisitRequest", () => {
  it("confirms a pending visit and filters by pending status", async () => {
    const { client, spies } = makeFakeClient({
      data: { id: VALID_VISIT_ID },
      error: null,
    });
    const res = await confirmVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({ status: "confirmed" });
    expect(spies.eqId).toHaveBeenCalledWith("id", VALID_VISIT_ID);
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "pending");
  });

  it("returns already_answered when no row matched", async () => {
    const { client } = makeFakeClient({ data: null, error: null });
    const res = await confirmVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_answered");
  });

  it("maps 42501 to already_started", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "42501", message: "insufficient_privilege" },
    });
    const res = await confirmVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_started");
  });

  it("maps other database errors to save_failed", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "08006", message: "connection failure" },
    });
    const res = await confirmVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("save_failed");
  });
});

describe("markVisitNoShow", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("updates a confirmed visit to no_show", async () => {
    const { client, spies } = makeFakeClient({
      data: { id: VALID_VISIT_ID },
      error: null,
    });

    const res = await markVisitNoShow(client, { visitId: VALID_VISIT_ID });
    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({ status: "no_show" });
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "confirmed");
  });

  it("maps 42501 to not_started", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "42501", message: "insufficient_privilege" },
    });

    const res = await markVisitNoShow(client, { visitId: VALID_VISIT_ID });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_started");
  });
});

describe("declineVisitRequest", () => {
  it("declines a pending visit and normalizes empty reason to null", async () => {
    const { client, spies } = makeFakeClient({
      data: { id: VALID_VISIT_ID },
      error: null,
    });
    const res = await declineVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      reason: "   ",
    });

    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({
      status: "declined",
      decline_reason: null,
    });
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "pending");
  });

  it("saves a trimmed decline reason when provided", async () => {
    const { client, spies } = makeFakeClient({
      data: { id: VALID_VISIT_ID },
      error: null,
    });
    const res = await declineVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      reason: "  Fully booked  ",
    });

    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({
      status: "declined",
      decline_reason: "Fully booked",
    });
  });

  it("returns already_answered when no row matched", async () => {
    const { client } = makeFakeClient({ data: null, error: null });
    const res = await declineVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      reason: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_answered");
  });

  it("maps 42501 to not_allowed", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "42501", message: "insufficient_privilege" },
    });
    const res = await declineVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      reason: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_allowed");
  });

  it("maps other database errors to save_failed", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "08006", message: "connection failure" },
    });
    const res = await declineVisitRequest(client, {
      visitId: VALID_VISIT_ID,
      reason: null,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("save_failed");
  });
});

describe("completeVisitRequest", () => {
  it("rejects an invalid visitId before querying", async () => {
    const { client, spies } = makeFakeClient({ data: null, error: null });
    const res = await completeVisitRequest(client, { visitId: "not-a-uuid" });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid_input");
    expect(spies.from).not.toHaveBeenCalled();
  });

  it("marks a confirmed visit completed and filters by confirmed status", async () => {
    const { client, spies } = makeFakeClient({
      data: { id: VALID_VISIT_ID },
      error: null,
    });
    const res = await completeVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res).toEqual({ ok: true });
    expect(spies.from).toHaveBeenCalledWith("visit_requests");
    expect(spies.update).toHaveBeenCalledWith({ status: "completed" });
    expect(spies.eqId).toHaveBeenCalledWith("id", VALID_VISIT_ID);
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "confirmed");
  });

  it("returns already_answered when no row matched", async () => {
    const { client } = makeFakeClient({ data: null, error: null });
    const res = await completeVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("already_answered");
  });

  it("maps 42501 to not_started", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "42501", message: "insufficient_privilege" },
    });
    const res = await completeVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_started");
  });

  it("maps other database errors to save_failed", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "08006", message: "connection failure" },
    });
    const res = await completeVisitRequest(client, { visitId: VALID_VISIT_ID });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("save_failed");
  });
});

describe("markVisitNoShow", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("updates a confirmed visit to no_show", async () => {
    const { client, spies } = makeFakeClient({
      data: { id: VALID_VISIT_ID },
      error: null,
    });

    const res = await markVisitNoShow(client, { visitId: VALID_VISIT_ID });
    expect(res).toEqual({ ok: true });
    expect(spies.update).toHaveBeenCalledWith({ status: "no_show" });
    expect(spies.eqStatus).toHaveBeenCalledWith("status", "confirmed");
  });

  it("maps 42501 to not_started", async () => {
    const { client } = makeFakeClient({
      data: null,
      error: { code: "42501", message: "insufficient_privilege" },
    });

    const res = await markVisitNoShow(client, { visitId: VALID_VISIT_ID });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_started");
  });
});
