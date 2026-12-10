import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  addBookingBill,
  editBookingBill,
  markBookingBillPaid,
  undoBookingBillPaid,
  voidBookingBill,
} from "./booking-bills";

const BOOKING_ID = "d1b2c3d4-0000-4000-8000-000000000001";
const BILL_ID = "31b2c3d4-0000-4000-8000-000000000001";

function makeClient({
  userId = "landlord-1",
  insertError = null,
  updateResult = { data: { id: BILL_ID }, error: null },
}: {
  userId?: string | null;
  insertError?: { code?: string; message?: string } | null;
  updateResult?: {
    data: { id: string } | null;
    error: { code?: string; message?: string } | null;
  };
} = {}) {
  const eqCalls: Array<[string, unknown]> = [];

  const client = {
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: userId ? { id: userId } : null },
        error: null,
      })),
    },
    from: vi.fn(() => ({
      insert: vi.fn(async () => ({ error: insertError })),
      update: vi.fn(() => {
        const chain = {
          eq: (col: string, val: unknown) => {
            eqCalls.push([col, val]);
            return chain;
          },
          select: () => ({
            maybeSingle: async () => updateResult,
          }),
        };
        return chain;
      }),
    })),
  };

  return { client: client as unknown as SupabaseClient<Database>, eqCalls };
}

describe("booking-bills mutations", () => {
  it("adds a valid bill and maps 42501 / signed-out errors", async () => {
    const { client } = makeClient();
    const okRes = await addBookingBill(client, {
      bookingId: BOOKING_ID,
      category: "electricity",
      label: "Electricity",
      amount: 850,
      dueDate: "2026-12-20",
      note: null,
    });
    expect(okRes).toEqual({ ok: true });

    const signedOut = makeClient({ userId: null });
    const outRes = await addBookingBill(signedOut.client, {
      bookingId: BOOKING_ID,
      category: "rent",
      label: "Rent",
      amount: 4500,
      dueDate: "2026-12-20",
      note: null,
    });
    expect(outRes).toMatchObject({ ok: false, reason: "not_signed_in" });

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const denied = makeClient({
      insertError: { code: "42501", message: "rls violation" },
    });
    const deniedRes = await addBookingBill(denied.client, {
      bookingId: BOOKING_ID,
      category: "rent",
      label: "Rent",
      amount: 4500,
      dueDate: "2026-12-20",
      note: null,
    });
    expect(deniedRes).toMatchObject({ ok: false, reason: "not_allowed" });
    spy.mockRestore();
  });

  it("filters edit, markPaid, undo, and void by expected status and detects concurrent changes", async () => {
    const edit = makeClient();
    expect(
      await editBookingBill(edit.client, {
        billId: BILL_ID,
        category: "water",
        label: "Water",
        amount: 250,
        dueDate: "2026-12-22",
        note: null,
      }),
    ).toEqual({ ok: true });
    expect(edit.eqCalls).toEqual([
      ["id", BILL_ID],
      ["status", "unpaid"],
    ]);

    const pay = makeClient();
    expect(await markBillPaidOrHelper(pay.client)).toEqual({ ok: true });
    expect(pay.eqCalls).toEqual([
      ["id", BILL_ID],
      ["status", "unpaid"],
    ]);

    const undo = makeClient();
    expect(await undoBookingBillPaid(undo.client, { billId: BILL_ID })).toEqual(
      { ok: true },
    );
    expect(undo.eqCalls).toEqual([
      ["id", BILL_ID],
      ["status", "paid"],
    ]);

    const voided = makeClient();
    expect(await voidBookingBill(voided.client, { billId: BILL_ID })).toEqual({
      ok: true,
    });
    expect(voided.eqCalls).toEqual([
      ["id", BILL_ID],
      ["status", "unpaid"],
    ]);

    // 0 rows returned -> already_changed ("This bill changed in the meantime...")
    const stale = makeClient({ updateResult: { data: null, error: null } });
    const staleRes = await markBookingBillPaid(stale.client, {
      billId: BILL_ID,
      paymentMethod: "cash",
      paymentReference: null,
    });
    expect(staleRes).toMatchObject({ ok: false, reason: "already_changed" });
  });
});

async function markBillPaidOrHelper(client: SupabaseClient<Database>) {
  return markBookingBillPaid(client, {
    billId: BILL_ID,
    paymentMethod: "gcash",
    paymentReference: "REF-123",
  });
}
