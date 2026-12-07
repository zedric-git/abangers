import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import {
  getLandlordAvailability,
  saveLandlordAvailability,
} from "./visit-availability";

function makeLoadClient(result: {
  data: {
    available_days: number[];
    start_time: string;
    end_time: string;
  } | null;
  error: { message: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const from = vi.fn().mockReturnValue({ select });
  return {
    client: { from } as unknown as SupabaseClient<Database>,
    spies: { from, select, eq, maybeSingle },
  };
}

function makeSaveClient(result: {
  data: {
    available_days: number[];
    start_time: string;
    end_time: string;
  } | null;
  error: { code?: string; message: string } | null;
}) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ maybeSingle });
  const upsert = vi.fn().mockReturnValue({ select });
  const from = vi.fn().mockReturnValue({ upsert });
  return {
    client: { from } as unknown as SupabaseClient<Database>,
    spies: { from, upsert, select, maybeSingle },
  };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getLandlordAvailability", () => {
  it("returns null availability when no row exists yet", async () => {
    const { client, spies } = makeLoadClient({ data: null, error: null });
    const res = await getLandlordAvailability(client, "lld-3");
    expect(spies.from).toHaveBeenCalledWith("landlord_visit_availability");
    expect(spies.eq).toHaveBeenCalledWith("landlord_id", "lld-3");
    expect(res).toEqual({ ok: true, availability: null });
  });

  it("returns saved availability", async () => {
    const row = {
      available_days: [1, 2, 3, 4, 5],
      start_time: "09:00:00",
      end_time: "17:00:00",
    };
    const { client } = makeLoadClient({ data: row, error: null });
    const res = await getLandlordAvailability(client, "lld-1");
    expect(res).toEqual({ ok: true, availability: row });
  });

  it("returns ok: false when query fails", async () => {
    const { client } = makeLoadClient({
      data: null,
      error: { message: "network error" },
    });
    const res = await getLandlordAvailability(client, "lld-1");
    expect(res).toEqual({
      ok: false,
      availability: null,
      error: "network error",
    });
  });
});

describe("saveLandlordAvailability", () => {
  it("rejects invalid input before calling Supabase", async () => {
    const { client, spies } = makeSaveClient({ data: null, error: null });
    const res = await saveLandlordAvailability(client, "lld-1", {
      available_days: [],
      start_time: "09:00",
      end_time: "17:00",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("validation");
    }
    expect(spies.from).not.toHaveBeenCalled();
  });

  it("upserts valid availability and returns the saved row", async () => {
    const saved = {
      available_days: [1, 3, 5],
      start_time: "09:00:00",
      end_time: "17:00:00",
    };
    const { client, spies } = makeSaveClient({ data: saved, error: null });
    const res = await saveLandlordAvailability(client, "lld-1", {
      available_days: [5, 1, 3],
      start_time: "09:00:00",
      end_time: "17:00:00",
    });
    expect(spies.upsert).toHaveBeenCalledWith(
      {
        landlord_id: "lld-1",
        available_days: [1, 3, 5],
        start_time: "09:00:00",
        end_time: "17:00:00",
      },
      { onConflict: "landlord_id" },
    );
    expect(res).toEqual({ ok: true, availability: saved });
  });

  it("maps 42501 RLS error to not_allowed", async () => {
    const { client } = makeSaveClient({
      data: null,
      error: { code: "42501", message: "rls violation" },
    });
    const res = await saveLandlordAvailability(client, "rnt-1", {
      available_days: [1],
      start_time: "09:00",
      end_time: "17:00",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("not_allowed");
    }
  });
});
